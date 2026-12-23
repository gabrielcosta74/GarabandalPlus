import { logAdminAudit } from '../../../../../lib/admin-audit';
import { isAdminEmail } from '../../../../../lib/cms/authz';
import { db, isMissingTableError, requireAdmin } from '../../../../../lib/ledger/server';
import { normalizeEmail } from '../../../../../lib/normalize';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const failure = (error: { code?: string; message: string }) => Response.json({
  error: isMissingTableError(error) ? 'Falta aplicar a migração dos acessos na base de dados.' : error.message,
}, { status: isMissingTableError(error) ? 503 : 500 });

/** Admin only: who can read the Contabilidade. */
export async function GET(req: Request) {
  const admin = await requireAdmin(req);
  if (!admin.ok) return admin.response;
  const { data, error } = await db().from('ledger_readers')
    .select('email, name, created_at, last_seen_at').is('revoked_at', null).order('created_at', { ascending: true });
  if (error) return failure(error);
  return Response.json({
    readers: (data || []).map(row => ({ email: row.email, name: row.name, createdAt: row.created_at, lastSeenAt: row.last_seen_at })),
  }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(req: Request) {
  const admin = await requireAdmin(req);
  if (!admin.ok) return admin.response;
  const body = await req.json().catch(() => null) as { email?: unknown; name?: unknown } | null;
  const email = normalizeEmail(typeof body?.email === 'string' ? body.email : null);
  const name = typeof body?.name === 'string' ? body.name.trim().slice(0, 120) || null : null;
  if (!email || !EMAIL.test(email)) return Response.json({ error: 'Escreva um email válido.' }, { status: 400 });
  if (isAdminEmail(email)) return Response.json({ error: 'Este email já é administrador e vê tudo.' }, { status: 409 });

  const { error } = await db().from('ledger_readers').upsert({
    email, name, created_by: admin.email, created_at: new Date().toISOString(), revoked_at: null, revoked_by: null,
  }, { onConflict: 'email' });
  if (error) return failure(error);
  await logAdminAudit({ adminEmail: admin.email, action: 'ledger.grant_reader', details: { email } });
  return Response.json({ ok: true });
}

/** Takes effect on the next request: every read checks this table again. */
export async function DELETE(req: Request) {
  const admin = await requireAdmin(req);
  if (!admin.ok) return admin.response;
  const body = await req.json().catch(() => null) as { email?: unknown } | null;
  const email = normalizeEmail(typeof body?.email === 'string' ? body.email : null);
  if (!email) return Response.json({ error: 'Pedido inválido.' }, { status: 400 });
  const { error } = await db().from('ledger_readers')
    .update({ revoked_at: new Date().toISOString(), revoked_by: admin.email }).eq('email', email).is('revoked_at', null);
  if (error) return failure(error);
  await logAdminAudit({ adminEmail: admin.email, action: 'ledger.revoke_reader', details: { email } });
  return Response.json({ ok: true });
}
