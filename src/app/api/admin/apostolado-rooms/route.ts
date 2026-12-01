import { NextResponse } from 'next/server';
import { supabaseServer } from '../../../../lib/supabase';
import { verifyAdmin } from '../../../../lib/admin-auth';

export const dynamic = 'force-dynamic';

/**
 * Salas do Apostolado (app: docs/PLANO_SALAS_APOSTOLADO.md). A conta automática
 * "Apostolado de Garabandal" cria todos os dias o terço (18:00 Brasília / 21:00 Lisboa)
 * e a novena da época (18:30 / 21:30), pela função `apostolado_rooms_ensure`
 * (pg_cron, 00:05 UTC). O nome do terço vem da intenção de cada dia da semana, da
 * época e das festas (`apostolado_terco_title`). Aqui: ver os próximos dias, mudar as
 * intenções e as festas, cancelar ou mudar o nome de uma sala, criar eventos e ligar o bot.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const BOT_EMAIL = 'apostolado-bot@apostoladodegarabandal.com';
const ZONES = { br: 'America/Sao_Paulo', pt: 'Europe/Lisbon' } as const;
type Audience = keyof typeof ZONES;

async function authorized(req: Request) {
  if (!supabaseServer) return { error: NextResponse.json({ error: 'Database Config Error' }, { status: 500 }) };
  const result = await verifyAdmin(req);
  if (!result.authorized) return {
    error: NextResponse.json({ error: result.error || 'Unauthorized' }, {
      status: result.error === 'Forbidden: Not an Admin' ? 403 : 401,
    }),
  };
  return { user: result.user };
}

/** A hora local de um público num dia ("2026-12-24", "21:00") em UTC. */
function zonedToUtc(date: string, time: string, zone: string) {
  const guess = new Date(`${date}T${time}:00Z`);
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
  }).formatToParts(guess);
  const value = (type: string) => Number(parts.find((part) => part.type === type)?.value);
  const asLocal = Date.UTC(value('year'), value('month') - 1, value('day'), value('hour'), value('minute'));
  return new Date(guess.getTime() - (asLocal - guess.getTime()));
}

export async function GET(req: Request) {
  const access = await authorized(req);
  if (access.error) return access.error;
  try {
    const db = supabaseServer!;
    const { data: bot } = await db.from('official_accounts').select('user_id, display_name, created_at').eq('slug', 'apostolado').maybeSingle();
    const from = new Date(Date.now() - 10 * 86_400_000).toISOString();
    const to = new Date(Date.now() + 10 * 86_400_000).toISOString();
    const { data: rooms, error } = await db
      .from('prayer_gatherings')
      .select('id, kind, title, practice, novena_id, starts_at, days, series, audience, cancelled_at, invite_code')
      .eq('visibility', 'public')
      .gte('starts_at', from)
      .lte('starts_at', to)
      .order('starts_at', { ascending: true });
    if (error) throw error;
    // As sessões já passadas há mais de um dia não interessam; as novenas ficam enquanto duram.
    const now = Date.now();
    const visible = (rooms || []).filter((room) => {
      const start = Date.parse(room.starts_at);
      const end = start + ((room.kind === 'challenge' ? room.days ?? 1 : 1) - 1) * 86_400_000 + 3 * 3_600_000;
      return end > now - 86_400_000;
    });
    const ids = visible.map((room) => room.id);
    const going: Record<string, number> = {};
    const prayed: Record<string, number> = {};
    if (ids.length > 0) {
      const { data: participants } = await db.from('gathering_participants').select('gathering_id').in('gathering_id', ids).eq('status', 'going');
      for (const row of participants || []) going[row.gathering_id] = (going[row.gathering_id] || 0) + 1;
      const { data: finished } = await db.from('gathering_presence').select('gathering_id').in('gathering_id', ids).eq('state', 'terminou');
      for (const row of finished || []) prayed[row.gathering_id] = (prayed[row.gathering_id] || 0) + 1;
    }
    const year = new Date().getUTCFullYear();
    const plan: Record<Audience, { slug: string; start_date: string }[]> = { br: [], pt: [] };
    for (const audience of ['br', 'pt'] as Audience[]) {
      const current = await db.rpc('apostolado_novena_plan', { p_audience: audience, p_year: year });
      const next = await db.rpc('apostolado_novena_plan', { p_audience: audience, p_year: year + 1 });
      plan[audience] = [...(current.data || []), ...(next.data || [])]
        .filter((item: { start_date: string }) => Date.parse(item.start_date) > now - 9 * 86_400_000)
        .slice(0, 8);
    }
    const { data: novenas } = await db.from('novenas').select('id, slug, title').order('title');
    const titles = Object.fromEntries((novenas || []).map((item) => [item.slug, item.title]));
    const { data: subs } = await db.from('apostolado_subscriptions').select('series, audience');
    const subscribers = { terco: { br: 0, pt: 0 }, novena: { br: 0, pt: 0 } } as Record<'terco' | 'novena', Record<Audience, number>>;
    for (const row of subs || []) {
      const series = row.series as 'terco' | 'novena';
      const audience = row.audience as Audience;
      if (subscribers[series]) subscribers[series][audience] += 1;
    }
    const { data: intentions } = await db.from('apostolado_weekday_intentions').select('weekday, intention').order('weekday');
    const { data: feasts } = await db.from('apostolado_feasts').select('id, month, day, audience, title').order('month').order('day');
    const { data: prayers } = await db.from('prayers').select('id, title').eq('published', true).order('title');
    return NextResponse.json({
      bot: bot || null,
      feasts: feasts || [],
      intentions: intentions || [],
      novenas: (novenas || []).map((item) => ({ id: item.id, title: item.title })),
      prayers: prayers || [],
      plan: { br: plan.br.map((item) => ({ ...item, title: titles[item.slug] || item.slug })), pt: plan.pt.map((item) => ({ ...item, title: titles[item.slug] || item.slug })) },
      rooms: visible.map((room) => ({ ...room, going: going[room.id] || 0, prayed: prayed[room.id] || 0 })),
      subscribers,
    });
  } catch (error: unknown) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Erro inesperado.' }, { status: 500 });
  }
}

type Body =
  | { action: 'create_bot' }
  | { action: 'link_bot'; userId: string }
  | { action: 'ensure' }
  | { action: 'cancel' | 'restore'; id: string }
  | { action: 'rename'; id: string; title: string }
  | { action: 'add'; date: string; time: string; audience: Audience | 'both'; title: string; practice?: Practice; prayerId?: string; novenaId?: string }
  | { action: 'save_intention'; weekday: number; intention: string }
  | { action: 'retitle' }
  | { action: 'add_feast'; month: number; day: number; audience: Audience | 'both'; title: string }
  | { action: 'remove_feast'; id: string };

type Practice = 'rosary' | 'custom' | 'gospel' | 'novena';

export async function POST(req: Request) {
  const access = await authorized(req);
  if (access.error) return access.error;
  const db = supabaseServer!;
  let body: Body;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Pedido inválido.' }, { status: 400 });
  }
  try {
    switch (body.action) {
      case 'create_bot': {
        const existing = await db.from('official_accounts').select('user_id').eq('slug', 'apostolado').maybeSingle();
        if (existing.data) return NextResponse.json({ error: 'O bot já está ligado.' }, { status: 409 });
        // Sem palavra-passe: a conta não entra na app, só organiza as salas.
        const { data, error } = await db.auth.admin.createUser({
          email: BOT_EMAIL,
          email_confirm: true,
          user_metadata: { bot: true, full_name: 'Apostolado de Garabandal' },
        });
        if (error || !data.user) throw error || new Error('Não foi possível criar a conta.');
        const setup = await db.rpc('apostolado_setup', { p_user: data.user.id });
        if (setup.error) throw setup.error;
        return NextResponse.json({ created: setup.data, userId: data.user.id });
      }
      case 'link_bot': {
        if (!UUID.test(body.userId || '')) return NextResponse.json({ error: 'ID inválido.' }, { status: 400 });
        const setup = await db.rpc('apostolado_setup', { p_user: body.userId });
        if (setup.error) throw setup.error;
        return NextResponse.json({ created: setup.data });
      }
      case 'ensure': {
        const { data, error } = await db.rpc('apostolado_rooms_ensure', { p_days: 8 });
        if (error) throw error;
        return NextResponse.json({ created: data });
      }
      case 'cancel':
      case 'restore': {
        if (!UUID.test(body.id || '')) return NextResponse.json({ error: 'ID inválido.' }, { status: 400 });
        const { error } = await db.from('prayer_gatherings')
          .update({ cancelled_at: body.action === 'cancel' ? new Date().toISOString() : null })
          .eq('id', body.id).eq('visibility', 'public');
        if (error) throw error;
        return NextResponse.json({ ok: true });
      }
      case 'rename': {
        const title = (body.title || '').trim();
        if (!UUID.test(body.id || '') || title.length < 3 || title.length > 80) {
          return NextResponse.json({ error: 'O nome tem de ter entre 3 e 80 letras.' }, { status: 400 });
        }
        const { error } = await db.from('prayer_gatherings').update({ title }).eq('id', body.id).eq('visibility', 'public');
        if (error) throw error;
        return NextResponse.json({ ok: true });
      }
      case 'save_intention': {
        const intention = (body.intention || '').trim();
        if (!Number.isInteger(body.weekday) || body.weekday < 0 || body.weekday > 6 || intention.length < 3 || intention.length > 60) {
          return NextResponse.json({ error: 'A intenção tem de ter entre 3 e 60 letras.' }, { status: 400 });
        }
        const { error } = await db.from('apostolado_weekday_intentions')
          .upsert({ intention, updated_at: new Date().toISOString(), weekday: body.weekday }, { onConflict: 'weekday' });
        if (error) throw error;
        return NextResponse.json({ ok: true });
      }
      case 'retitle': {
        const { data, error } = await db.rpc('apostolado_retitle_upcoming');
        if (error) throw error;
        return NextResponse.json({ updated: data });
      }
      case 'add_feast': {
        const title = (body.title || '').trim();
        if (!Number.isInteger(body.month) || body.month < 1 || body.month > 12 || !Number.isInteger(body.day) || body.day < 1 || body.day > 31
          || title.length < 3 || title.length > 80) {
          return NextResponse.json({ error: 'Preencha o dia, o mês e um nome (3 a 80 letras).' }, { status: 400 });
        }
        const { error } = await db.from('apostolado_feasts').insert({
          audience: body.audience === 'both' ? null : body.audience, day: body.day, month: body.month, title,
        });
        if (error) throw error.code === '23505' ? new Error('Já há uma festa nesse dia.') : error;
        return NextResponse.json({ ok: true });
      }
      case 'remove_feast': {
        if (!UUID.test(body.id || '')) return NextResponse.json({ error: 'ID inválido.' }, { status: 400 });
        const { error } = await db.from('apostolado_feasts').delete().eq('id', body.id);
        if (error) throw error;
        return NextResponse.json({ ok: true });
      }
      case 'add': {
        const title = (body.title || '').trim();
        const practice: Practice = body.practice && ['rosary', 'custom', 'gospel', 'novena'].includes(body.practice) ? body.practice : 'rosary';
        if (!/^\d{4}-\d{2}-\d{2}$/.test(body.date || '') || !/^\d{2}:\d{2}$/.test(body.time || '') || title.length < 3 || title.length > 80) {
          return NextResponse.json({ error: 'Preencha o dia, a hora e um nome (3 a 80 letras).' }, { status: 400 });
        }
        if (practice === 'custom' && !body.prayerId) return NextResponse.json({ error: 'Escolha a oração.' }, { status: 400 });
        if (practice === 'novena' && !body.novenaId) return NextResponse.json({ error: 'Escolha a novena.' }, { status: 400 });
        const bot = await db.from('official_accounts').select('user_id').eq('slug', 'apostolado').maybeSingle();
        if (!bot.data) return NextResponse.json({ error: 'Ligue primeiro o bot.' }, { status: 409 });
        const audiences: Audience[] = body.audience === 'both' ? ['br', 'pt'] : [body.audience];
        for (const audience of audiences) {
          const startsAt = zonedToUtc(body.date, body.time, ZONES[audience]);
          if (startsAt.getTime() < Date.now()) return NextResponse.json({ error: 'Essa hora já passou.' }, { status: 400 });
          const { error } = await db.from('prayer_gatherings').insert({
            audience,
            creator_id: bot.data.user_id,
            invite_code: crypto.randomUUID().replace(/-/g, '').slice(0, 8).toUpperCase(),
            days: practice === 'novena' ? 9 : null,
            kind: practice === 'novena' ? 'challenge' : 'session',
            novena_id: practice === 'novena' ? body.novenaId : null,
            practice,
            prayer_id: practice === 'custom' ? body.prayerId : null,
            room: true,
            series: 'evento',
            starts_at: startsAt.toISOString(),
            title,
            visibility: 'public',
          });
          if (error) throw error.code === '23505' ? new Error('Já há uma sala a essa hora.') : error;
        }
        return NextResponse.json({ ok: true });
      }
      default:
        return NextResponse.json({ error: 'Ação desconhecida.' }, { status: 400 });
    }
  } catch (error: unknown) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Erro inesperado.' }, { status: 500 });
  }
}
