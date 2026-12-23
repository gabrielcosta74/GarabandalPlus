import { requireLedgerReader } from '../../../../../lib/ledger/readers';
import { db } from '../../../../../lib/ledger/server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** Who is asking: an admin or someone who may only read. */
export async function GET(req: Request) {
  const access = await requireLedgerReader(req);
  if (!access.ok) return access.response;
  if (access.role === 'reader') {
    await db().from('ledger_readers').update({ last_seen_at: new Date().toISOString() }).eq('email', access.email);
  }
  return Response.json({ role: access.role, email: access.email }, { headers: { 'Cache-Control': 'no-store' } });
}
