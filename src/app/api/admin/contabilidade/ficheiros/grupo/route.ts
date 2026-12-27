import { logAdminAudit } from '../../../../../../lib/admin-audit';
import { UUID, handle, invalid } from '../../../../../../lib/ledger/files-http';
import { groupIds, moveFiles, purgeFiles, restoreFiles, trashFiles } from '../../../../../../lib/ledger/trash';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 120;

/**
 * One or many files at once. Answers { done, failed }: a file that can't be
 * changed (closed month) never stops the others.
 *
 *   { action: 'move', moves: [{ id, folderId | null }] }   each to its own folder
 *   { action: 'trash' | 'restore' | 'purge', ids }
 */
export async function POST(req: Request) {
  return handle(req, async admin => {
    const body = await req.json().catch(() => ({})) as { action?: unknown; ids?: unknown; moves?: unknown };
    if (body.action === 'move') {
      const moves = (Array.isArray(body.moves) ? body.moves : []) as Array<{ id?: unknown; folderId?: unknown } | null>;
      if (moves.some(move => move?.folderId !== null && !(typeof move?.folderId === 'string' && UUID.test(move.folderId)))) return invalid('Pasta inválida.');
      groupIds(moves.map(move => move!.id));
      const result = await moveFiles(moves as Array<{ id: string; folderId: string | null }>);
      await logAdminAudit({ adminEmail: admin.email, action: 'ledger.files.move', details: { moves: moves.filter(move => result.done.includes(move!.id as string)) } });
      return result;
    }
    const work = body.action === 'trash' ? (ids: string[]) => trashFiles(ids, admin.email)
      : body.action === 'restore' ? restoreFiles
        : body.action === 'purge' ? purgeFiles : null;
    if (!work) return invalid();
    const result = await work(groupIds(body.ids));
    if (result.done.length) await logAdminAudit({ adminEmail: admin.email, action: `ledger.files.${body.action as string}`, details: { document_ids: result.done } });
    return result;
  });
}
