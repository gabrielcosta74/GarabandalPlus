import 'server-only';

import { verifyAdmin } from '../admin-auth';
import { db, isMissingTableError } from './server';

/**
 * Read-only access for the accountant. Admins pass too, so the same route can
 * serve both. Routes that write keep requireAdmin and refuse a reader.
 */
export type LedgerReader =
  | { ok: true; role: 'admin' | 'reader'; email: string; userId: string }
  | { ok: false; response: Response };

const refuse = (error: string, status: number): LedgerReader => ({ ok: false, response: Response.json({ error }, { status }) });

/** True only for an address an admin added and nobody removed. Any doubt is a no. */
export async function isActiveReader(email: string): Promise<boolean> {
  const { data, error } = await db().from('ledger_readers')
    .select('email').eq('email', email.trim().toLowerCase()).is('revoked_at', null).maybeSingle();
  if (error) {
    if (!isMissingTableError(error)) console.error('Contabilidade: falhou a leitura dos acessos', error.message);
    return false;
  }
  return !!data;
}

export async function requireLedgerReader(req: Request): Promise<LedgerReader> {
  const admin = await verifyAdmin(req);
  if (admin.authorized && admin.user?.email) {
    return { ok: true, role: 'admin', email: String(admin.user.email).toLowerCase(), userId: String(admin.user.id) };
  }

  const token = (req.headers.get('Authorization') || '').replace('Bearer ', '').trim();
  if (!token) return refuse('Entre para ver a contabilidade.', 401);
  try {
    const { data: { user }, error } = await db().auth.getUser(token);
    if (error || !user?.email) return refuse('A sessão expirou. Entre novamente.', 401);
    // The address must be proven: the access was given to whoever reads that inbox.
    if (!user.email_confirmed_at || !(await isActiveReader(user.email))) return refuse('Esta conta não tem acesso à contabilidade.', 403);
    return { ok: true, role: 'reader', email: user.email.toLowerCase(), userId: user.id };
  } catch (error) {
    console.error('Contabilidade: falhou a verificação do acesso', error);
    return refuse('Não foi possível verificar o acesso.', 500);
  }
}

/** A reader sees what is filed in a folder or justifies a movement; not what the admin has yet to sort. */
export const readerMaySee = (file: { folderId: string | null; links: { movement: unknown }[] }) => !!file.folderId || file.links.some(link => link.movement);

/** The same rule, for one document about to be opened. */
export async function readerMayOpen(docId: string): Promise<boolean> {
  const { data, error } = await db().from('expense_documents').select('folder_id, bank_transaction_id').eq('id', docId).maybeSingle();
  if (error) throw error;
  return !!(data?.folder_id || data?.bank_transaction_id);
}
