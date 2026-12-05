import { NextResponse } from 'next/server';
import { supabaseServer } from '../../../../lib/supabase';
import { verifyAdmin } from '../../../../lib/admin-auth';
import {
  accountName,
  guessClergyKindFromName,
  invitedAt,
  inviteClergy,
  notifyClergyDecision,
} from '../../../../lib/clergy-notifications';

export const dynamic = 'force-dynamic';

/**
 * Pedidos de conta de padre ou diácono (app: docs/PLANO_PADRES.md).
 * GET lista por estado, com a foto do documento num link assinado de 5 minutos.
 * POST decide (verified / rejected / revoked) pela RPC `review_clergy_application`,
 * apaga a foto do bucket (depois de decidir já não faz falta) e avisa o padre por
 * push e email. POST { action: 'invite' } convida quem ainda não fez o pedido:
 * a regra do dono é que ninguém recebe convite sem a equipa o confirmar aqui.
 */

const STATUSES = ['pending', 'verified', 'rejected', 'revoked'] as const;
const DECISIONS = ['verified', 'rejected', 'revoked'] as const;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const BUCKET = 'clergy-documents';

type ClergyRow = {
  user_id: string;
  kind: 'priest' | 'deacon';
  title: string;
  public_name: string;
  diocese: string;
  assignment: string | null;
  ordination_year: number | null;
  contact: string;
  document_path: string | null;
  status: (typeof STATUSES)[number];
  review_note: string | null;
  submitted_at: string;
  reviewed_at: string | null;
  reviewed_by: string | null;
};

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

type Candidate = {
  user_id: string;
  /** Respondeu no "Você é…" (vocation) ou só o nome sugere (name). */
  source: 'vocation' | 'name';
  vocation: 'priest' | 'deacon';
  email: string | null;
  name: string | null;
  created_at: string;
  has_push: boolean;
  invited_at: string | null;
};

/**
 * Ainda sem pedido: quem respondeu "padre" ou "diácono" ao criar conta
 * (`user_metadata.vocation`) e quem tem "Pe.", "Frei", "Diác."… no início do nome.
 * O nome é só uma pista: a equipa confirma antes de convidar.
 */
async function candidates(): Promise<Candidate[]> {
  const applied = new Set(((await supabaseServer!.from('clergy_profiles').select('user_id')).data || [])
    .map((row) => row.user_id as string));
  const people: Omit<Candidate, 'has_push' | 'invited_at'>[] = [];
  for (let page = 1; page <= 50; page += 1) {
    const { data, error } = await supabaseServer!.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    for (const user of data.users) {
      if (applied.has(user.id)) continue;
      const meta = user.user_metadata || {};
      const name = accountName(user);
      const declared = meta.vocation === 'priest' || meta.vocation === 'deacon' ? meta.vocation as 'priest' | 'deacon' : null;
      const guessed = declared ? null : guessClergyKindFromName(name);
      if (!declared && !guessed) continue;
      people.push({
        user_id: user.id,
        source: declared ? 'vocation' : 'name',
        vocation: (declared || guessed)!,
        email: user.email || null,
        name,
        created_at: user.created_at,
      });
    }
    if (data.users.length < 1000) break;
  }
  const ids = people.map((person) => person.user_id);
  const [invites, devices] = await Promise.all([
    invitedAt(supabaseServer!, ids),
    ids.length
      ? supabaseServer!.from('member_devices').select('user_id').in('user_id', ids).eq('push_enabled', true).not('expo_push_token', 'is', null)
      : Promise.resolve({ data: [] as { user_id: string }[] }),
  ]);
  const withPush = new Set(((devices.data || []) as { user_id: string }[]).map((row) => row.user_id));
  return people
    .map((person) => ({ ...person, has_push: withPush.has(person.user_id), invited_at: invites.get(person.user_id) ?? null }))
    .sort((a, b) => (a.source === b.source ? b.created_at.localeCompare(a.created_at) : a.source === 'vocation' ? -1 : 1));
}

export async function GET(req: Request) {
  const access = await authorized(req);
  if (access.error) return access.error;
  try {
    const status = new URL(req.url).searchParams.get('status') || 'pending';
    if (status === 'declared') {
      const [{ count: pending }, declared] = await Promise.all([
        supabaseServer!.from('clergy_profiles').select('user_id', { count: 'exact', head: true }).eq('status', 'pending'),
        candidates(),
      ]);
      return NextResponse.json({ items: [], declared, pending: pending ?? 0 }, { headers: { 'Cache-Control': 'no-store' } });
    }
    let query = supabaseServer!
      .from('clergy_profiles')
      .select('user_id,kind,title,public_name,diocese,assignment,ordination_year,contact,document_path,status,review_note,submitted_at,reviewed_at,reviewed_by')
      .order('submitted_at', { ascending: status === 'pending' })
      .limit(200);
    if (status !== 'all') {
      if (!STATUSES.includes(status as ClergyRow['status'])) return NextResponse.json({ error: 'Estado inválido.' }, { status: 400 });
      query = query.eq('status', status);
    }
    const { data, error } = await query;
    if (error) throw error;
    const rows = (data || []) as ClergyRow[];

    const [{ count: pending }, items] = await Promise.all([
      supabaseServer!.from('clergy_profiles').select('user_id', { count: 'exact', head: true }).eq('status', 'pending'),
      Promise.all(rows.map(async (row) => {
        const [{ data: account }, signed] = await Promise.all([
          supabaseServer!.auth.admin.getUserById(row.user_id),
          row.document_path
            ? supabaseServer!.storage.from(BUCKET).createSignedUrl(row.document_path, 300)
            : Promise.resolve({ data: null }),
        ]);
        const meta = account?.user?.user_metadata || {};
        return {
          ...row,
          account_email: account?.user?.email || null,
          account_name: typeof meta.full_name === 'string' ? meta.full_name : typeof meta.name === 'string' ? meta.name : null,
          account_created_at: account?.user?.created_at || null,
          document_url: signed.data?.signedUrl || null,
        };
      })),
    ]);
    return NextResponse.json({ items, pending: pending ?? 0 }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('[clergy] GET failed', error);
    return NextResponse.json({ error: 'Não foi possível carregar os pedidos.' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const access = await authorized(req);
  if (access.error) return access.error;
  try {
    const body = await req.json().catch(() => null) as { action?: unknown; userId?: unknown; decision?: unknown; note?: unknown } | null;
    const userId = typeof body?.userId === 'string' ? body.userId : '';
    if (body?.action === 'invite') {
      if (!UUID.test(userId)) return NextResponse.json({ error: 'Conta inválida.' }, { status: 400 });
      const result = await inviteClergy(supabaseServer!, userId);
      if (result.status === 'already_applied') return NextResponse.json({ error: 'Esta conta já fez o pedido.' }, { status: 409 });
      if (result.status === 'not_found') return NextResponse.json({ error: 'Conta não encontrada.' }, { status: 404 });
      return NextResponse.json({ ok: true, email: result.email, push: result.push });
    }
    const decision = typeof body?.decision === 'string' ? body.decision : '';
    const note = typeof body?.note === 'string' ? body.note.trim().slice(0, 500) : '';
    if (!UUID.test(userId) || !DECISIONS.includes(decision as (typeof DECISIONS)[number])) {
      return NextResponse.json({ error: 'Decisão inválida.' }, { status: 400 });
    }
    // Recusar ou retirar sem dizer porquê deixa o padre sem saber o que corrigir.
    if (decision !== 'verified' && !note) {
      return NextResponse.json({ error: 'Escreva o motivo: o padre vê-o na app.' }, { status: 400 });
    }

    const { data, error } = await supabaseServer!.rpc('review_clergy_application', {
      p_user: userId,
      p_decision: decision,
      p_note: note || null,
      p_reviewer: access.user?.email || null,
    });
    if (error) throw error;

    const documentPath = (data as { document_path?: string | null } | null)?.document_path;
    if (documentPath) {
      const { error: removeError } = await supabaseServer!.storage.from(BUCKET).remove([documentPath]);
      if (removeError) console.error('[clergy] document removal failed', removeError);
    }
    // A decisão já está gravada: um aviso que falhe não a desfaz, e o cron tenta de novo.
    const notice = await notifyClergyDecision(supabaseServer!, userId).catch((noticeError) => {
      console.error('[clergy] decision notice failed', noticeError);
      return null;
    });
    return NextResponse.json({
      ok: true,
      email: notice && 'email' in notice ? notice.email : null,
      push: notice && 'push' in notice ? notice.push : null,
    });
  } catch (error) {
    console.error('[clergy] POST failed', error);
    return NextResponse.json({ error: 'Não foi possível registar a decisão.' }, { status: 500 });
  }
}
