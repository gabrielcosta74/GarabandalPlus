import { logAdminAudit } from '../../../../../lib/admin-audit';
import { requireLedgerReader } from '../../../../../lib/ledger/readers';
import { loadSalaries, renameSalaryPerson } from '../../../../../lib/ledger/salary-server';
import { requireAdmin } from '../../../../../lib/ledger/server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** Salaries by month, with social security, IRS and papers. The accountant sees it without what is still to sort. */
export async function GET(req: Request) {
  const access = await requireLedgerReader(req);
  if (!access.ok) return access.response;
  try {
    const salaries = await loadSalaries();
    return Response.json(access.role === 'admin' ? salaries : { ...salaries, misfiled: [], loose: [] }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    console.error('Contabilidade: falhou a leitura dos salários', error);
    return Response.json({ error: 'Não foi possível ler os salários.' }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  const admin = await requireAdmin(req);
  if (!admin.ok) return admin.response;
  const body = await req.json().catch(() => null) as { key?: unknown; name?: unknown } | null;
  const key = typeof body?.key === 'string' ? body.key.trim() : '';
  const name = typeof body?.name === 'string' ? body.name.replace(/\s+/g, ' ').trim() : '';
  if (!key || !name || name.length > 80) return Response.json({ error: 'Escreve um nome até 80 letras.' }, { status: 400 });
  try {
    if (!await renameSalaryPerson(key, name)) return Response.json({ error: 'Pessoa não encontrada.' }, { status: 404 });
    await logAdminAudit({ adminEmail: admin.email, action: 'ledger.salary_name', details: { key, name } });
    return Response.json({ ok: true });
  } catch (error) {
    console.error('Contabilidade: falhou a mudança do nome', error);
    return Response.json({ error: 'Não foi possível guardar o nome.' }, { status: 500 });
  }
}
