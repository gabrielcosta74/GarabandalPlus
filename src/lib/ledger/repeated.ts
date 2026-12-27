import { createHash, randomUUID } from 'node:crypto';

import { folderPath } from './files-rules';
import { db, isMissingTableError, readAll } from './server';

/**
 * Is this exact file already here? The bytes decide (sha256), never the name:
 * the same invoice often arrives as «fatura.pdf» twice, and two different ones
 * often share a name.
 */

export const LEDGER_BUCKET = 'ledger-documents';

export type Repeated = {
  id: string; fileName: string;
  /** Folder names, «Casa / Luz». */
  path: string;
  trashed: boolean;
};

type Row = { id: string; file_name: string | null; folder_id: string | null; storage_path: string; storage_bucket: string | null; sha256: string | null };
const COLUMNS = 'id, file_name, folder_id, storage_path, storage_bucket, sha256';

/** The imported archive was stored without a sha256: a file of the same size is read once and remembered. */
async function hashOf(row: Row): Promise<string | null> {
  if (row.sha256) return row.sha256;
  const { data, error } = await db().storage.from(row.storage_bucket || LEDGER_BUCKET).download(row.storage_path);
  if (error || !data) return null;
  const sha256 = createHash('sha256').update(new Uint8Array(await data.arrayBuffer())).digest('hex');
  // Refused when its month is closed; then it is just read again next time.
  await db().from('expense_documents').update({ sha256 }).eq('id', row.id).is('sha256', null);
  return sha256;
}

async function folderNames(folderId: string | null): Promise<string> {
  if (!folderId) return 'Sem pasta';
  const rows = await readAll<{ id: string; parent_id: string | null; name: string }>((from, to) => db().from('ledger_folders')
    .select('id, parent_id, name').order('id').range(from, to));
  return folderPath(new Map(rows.map(row => [row.id, { parentId: row.parent_id, name: row.name }])), folderId).join(' / ') || 'Sem pasta';
}

export async function findRepeated({ sha256, sizeBytes }: { sha256: string; sizeBytes: number }): Promise<Repeated | null> {
  const [known, sameSize] = await Promise.all([
    db().from('expense_documents').select(COLUMNS).eq('sha256', sha256).limit(1),
    db().from('expense_documents').select(COLUMNS).is('sha256', null).eq('size_bytes', sizeBytes).limit(5),
  ]);
  if (known.error) throw new Error(known.error.message);
  if (sameSize.error) throw new Error(sameSize.error.message);
  let row = (known.data?.[0] as Row | undefined) || null;
  for (const candidate of row ? [] : (sameSize.data || []) as Row[]) {
    if (await hashOf(candidate) === sha256) { row = candidate; break; }
  }
  if (row) return { id: row.id, fileName: row.file_name || 'documento', path: await folderNames(row.folder_id), trashed: false };

  const { data, error } = await db().from('ledger_trashed_documents').select('id, file_name')
    .eq('sha256', sha256).order('trashed_at', { ascending: false }).limit(1);
  if (error && !isMissingTableError(error)) throw new Error(error.message);
  const trashed = data?.[0];
  return trashed ? { id: trashed.id as string, fileName: (trashed.file_name as string | null) || 'documento', path: 'Lixo', trashed: true } : null;
}

/** Paths come from the bytes, so a second copy (or one whose twin is in the trash) needs its own. */
export function freePath(path: string, taken: boolean): string {
  return taken ? path.replace(/(\.[a-z0-9]+)$/i, `-${randomUUID().slice(0, 8)}$1`) : path;
}
