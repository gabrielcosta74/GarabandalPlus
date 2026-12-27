import { DOCUMENT_KIND_LABELS, isDocumentKind } from './document-rules';
import { FileActionError, YEAR_CLOSED, assertInsideArea, assertReady, bucketOf, folderIndex, raise, signedUrl, type StoredFile } from './files';
import { MAX_GROUP, TRASH_DAYS, folderPath, trashDaysLeft } from './files-rules';
import { closedYears, yearOf } from './folder-years';
import { db, isMissingTableError, readAll } from './server';

/**
 * Several files at once: move, throw away, bring back. Each file stands on its
 * own, so one in a closed month never stops the others.
 *
 * Deleting keeps the row, its links and its bytes for 30 days (see
 * ledger_trash_document); nothing in the trash counts anywhere else.
 */

export type GroupResult = { done: string[]; failed: Array<{ id: string; fileName: string; message: string }> };

export type TrashedFile = {
  id: string; fileName: string; kindLabel: string; mimeType: string | null; sizeBytes: number | null;
  folderPath: string[]; links: number; trashedAt: string; trashedBy: string; daysLeft: number;
};

const NOT_READY = 'O lixo ainda não está ativo na base de dados. Nada foi apagado.';
const UUID = /^[0-9a-f-]{36}$/i;
const AT_ONCE = 5;

export function groupIds(value: unknown): string[] {
  const ids = Array.isArray(value) ? [...new Set(value)] : [];
  if (!ids.length || ids.some(id => typeof id !== 'string' || !UUID.test(id))) throw new FileActionError('Escolha os ficheiros.', 400);
  if (ids.length > MAX_GROUP) throw new FileActionError(`Escolha no máximo ${MAX_GROUP} ficheiros de cada vez.`, 400);
  return ids as string[];
}

const words = (error: unknown) => (error instanceof Error ? error.message : 'Não foi possível.');

/** A few at a time, and every one gets its turn. */
async function each(ids: string[], names: Map<string, string>, work: (id: string) => Promise<void>): Promise<GroupResult> {
  const result: GroupResult = { done: [], failed: [] };
  for (let index = 0; index < ids.length; index += AT_ONCE) {
    await Promise.all(ids.slice(index, index + AT_ONCE).map(async id => {
      try { await work(id); result.done.push(id); }
      catch (error) { result.failed.push({ id, fileName: names.get(id) || 'Ficheiro', message: words(error) }); }
    }));
  }
  return result;
}

type Place = { id: string; file_name: string | null; folder_id: string | null };
async function readPlaces(table: 'expense_documents' | 'ledger_trashed_documents', ids: string[]) {
  const { data, error } = await db().from(table).select('id, file_name, folder_id').in('id', ids);
  if (error) {
    if (isMissingTableError(error)) throw new FileActionError(NOT_READY, 503);
    raise(error);
  }
  const rows = new Map(((data || []) as Place[]).map(row => [row.id, row]));
  return { rows, names: new Map([...rows.values()].map(row => [row.id, row.file_name || 'documento'])) };
}

/** Each file to its own folder: a move, and also the way back when it is undone. */
export async function moveFiles(moves: Array<{ id: string; folderId: string | null }>): Promise<GroupResult> {
  await assertReady();
  const target = new Map(moves.map(move => [move.id, move.folderId]));
  const [{ rows, names }, folders, closed] = await Promise.all([readPlaces('expense_documents', [...target.keys()]), folderIndex(), closedYears()]);
  return each([...target.keys()], names, async id => {
    const row = rows.get(id);
    if (!row) throw new FileActionError('Ficheiro não encontrado.', 404);
    const folderId = target.get(id) ?? null;
    if ([row.folder_id, folderId].some(folder => closed.has(yearOf(folders, folder) ?? 0))) throw new FileActionError(YEAR_CLOSED);
    if (folderId) assertInsideArea(folders, folderId, 'ficheiro');
    if (row.folder_id === folderId) return;
    const { error } = await db().from('expense_documents').update({ folder_id: folderId }).eq('id', id);
    if (error) raise(error);
  });
}

export async function trashFiles(ids: string[], actor: string): Promise<GroupResult> {
  await assertReady();
  const [{ rows, names }, folders, closed] = await Promise.all([readPlaces('expense_documents', ids), folderIndex(), closedYears()]);
  return each(ids, names, async id => {
    const row = rows.get(id);
    if (!row) throw new FileActionError('Ficheiro não encontrado.', 404);
    if (closed.has(yearOf(folders, row.folder_id) ?? 0)) throw new FileActionError(YEAR_CLOSED);
    const { error } = await db().rpc('ledger_trash_document', { p_id: id, p_actor: actor });
    if (error) {
      if (isMissingTableError(error) && error.code !== 'P0002') throw new FileActionError(NOT_READY, 503);
      raise(error);
    }
  });
}

/** Back to the same folder and the same payments, as long as they still exist. */
export async function restoreFiles(ids: string[]): Promise<GroupResult> {
  const [{ rows, names }, folders, closed] = await Promise.all([readPlaces('ledger_trashed_documents', ids), folderIndex(), closedYears()]);
  return each(ids, names, async id => {
    const row = rows.get(id);
    if (!row) throw new FileActionError('Este ficheiro já não está no lixo.', 404);
    if (closed.has(yearOf(folders, row.folder_id) ?? 0)) throw new FileActionError(YEAR_CLOSED);
    const { error } = await db().rpc('ledger_restore_document', { p_id: id });
    if (error) raise(error);
  });
}

/** Gone for good, bytes included. If the bytes can't be removed, the file stays in the trash. */
export async function purgeFiles(ids: string[]): Promise<GroupResult> {
  const { names } = await readPlaces('ledger_trashed_documents', ids);
  return each(ids, names, async id => {
    // Taking the row first means nobody can restore a file that is being erased.
    const { data: row, error } = await db().from('ledger_trashed_documents').delete().eq('id', id).select('*').maybeSingle();
    if (error) raise(error);
    if (!row) throw new FileActionError('Este ficheiro já não está no lixo.', 404);
    const { error: bytesError } = await db().storage.from(bucketOf(row)).remove([row.storage_path as string]);
    if (bytesError) {
      const { error: backError } = await db().from('ledger_trashed_documents').insert(row);
      if (backError) console.error('Contabilidade: ficheiro fora do lixo mas ainda guardado', row.storage_path, backError.message);
      throw new Error('Não foi possível apagar o ficheiro guardado.');
    }
  });
}

/** What has been in the trash for 30 days. Runs with the daily bank read. */
export async function purgeExpired(now = new Date()): Promise<number> {
  const limit = new Date(now.getTime() - TRASH_DAYS * 86_400_000).toISOString();
  const { data, error } = await db().from('ledger_trashed_documents').select('id').lt('trashed_at', limit).order('trashed_at').limit(MAX_GROUP);
  if (error) {
    if (isMissingTableError(error)) return 0;
    throw new Error(error.message);
  }
  if (!data?.length) return 0;
  const { done, failed } = await purgeFiles(data.map(row => row.id as string));
  if (failed.length) console.error(`Contabilidade: ${failed.length} ficheiros ainda no lixo depois dos ${TRASH_DAYS} dias.`);
  return done.length;
}

/** null until the trash exists in the database. */
export async function trashCount(): Promise<number | null> {
  // Not a HEAD request: those answer «missing table» without saying so.
  const { count, error } = await db().from('ledger_trashed_documents').select('id', { count: 'exact' }).limit(1);
  if (!error) return count || 0;
  if (isMissingTableError(error)) return null;
  throw new Error(error.message);
}

type TrashRow = Place & { size_bytes: number | null; document: { doc_kind?: string | null; mime_type?: string | null } | null; links: unknown[] | null; trashed_at: string; trashed_by: string };

export async function listTrash(): Promise<TrashedFile[]> {
  const [rows, folders] = await Promise.all([
    readAll<TrashRow>((from, to) => db().from('ledger_trashed_documents')
      .select('id, file_name, folder_id, size_bytes, document, links, trashed_at, trashed_by').order('trashed_at', { ascending: false }).order('id').range(from, to)),
    folderIndex(),
  ]);
  return rows.map(row => {
    const kind = row.document?.doc_kind;
    return {
      id: row.id, fileName: row.file_name || 'documento', kindLabel: DOCUMENT_KIND_LABELS[isDocumentKind(kind) ? kind : 'fatura'],
      mimeType: row.document?.mime_type || null, sizeBytes: row.size_bytes, folderPath: folderPath(folders, row.folder_id),
      links: row.links?.length || 0, trashedAt: row.trashed_at, trashedBy: row.trashed_by, daysLeft: trashDaysLeft(row.trashed_at),
    };
  });
}

/** Opens a file that is in the trash, to be sure before bringing it back. */
export async function trashedUrl(id: string) {
  const { data, error } = await db().from('ledger_trashed_documents').select('storage_path, storage_bucket, file_name').eq('id', id).maybeSingle();
  if (error) raise(error);
  return data ? signedUrl({ ...data, mime_type: null } as StoredFile) : null;
}
