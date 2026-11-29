import { NextResponse } from 'next/server';
import { supabaseServer } from '../../../../lib/supabase';
import { verifyAdmin } from '../../../../lib/admin-auth';

export const dynamic = 'force-dynamic';

/**
 * Pedidos de conta de padre ou diácono (app: docs/PLANO_PADRES.md).
 * GET lista por estado, com a foto do documento num link assinado de 5 minutos.
 * POST decide (verified / rejected / revoked) pela RPC `review_clergy_application`
 * e apaga a foto do bucket: depois de decidir já não faz falta.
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

/**
 * Quem respondeu "padre" ou "diácono" ao criar conta (`user_metadata.vocation`)
 * e ainda não enviou o pedido de verificação.
 */
async function declaredClergy() {
  const applied = new Set(((await supabaseServer!.from('clergy_profiles').select('user_id')).data || [])
    .map((row) => row.user_id as string));
  const people: { user_id: string; vocation: string; email: string | null; name: string | null; created_at: string }[] = [];
  for (let page = 1; page <= 50; page += 1) {
    const { data, error } = await supabaseServer!.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    for (const user of data.users) {
      const meta = user.user_metadata || {};
      if ((meta.vocation === 'priest' || meta.vocation === 'deacon') && !applied.has(user.id)) {
        people.push({
          user_id: user.id,
          vocation: meta.vocation,
          email: user.email || null,
          name: typeof meta.full_name === 'string' ? meta.full_name : typeof meta.name === 'string' ? meta.name : null,
          created_at: user.created_at,
        });
      }
    }
    if (data.users.length < 1000) break;
  }
  return people.sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export async function GET(req: Request) {
  const access = await authorized(req);
  if (access.error) return access.error;
  try {
    const status = new URL(req.url).searchParams.get('status') || 'pending';
    if (status === 'declared') {
      const [{ count: pending }, declared] = await Promise.all([
        supabaseServer!.from('clergy_profiles').select('user_id', { count: 'exact', head: true }).eq('status', 'pending'),
        declaredClergy(),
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
    const body = await req.json().catch(() => null) as { userId?: unknown; decision?: unknown; note?: unknown } | null;
    const userId = typeof body?.userId === 'string' ? body.userId : '';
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
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('[clergy] POST failed', error);
    return NextResponse.json({ error: 'Não foi possível registar a decisão.' }, { status: 500 });
  }
}
