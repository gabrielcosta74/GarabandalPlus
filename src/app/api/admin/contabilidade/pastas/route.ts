import { logAdminAudit } from '../../../../../lib/admin-audit';
import { createFolder, filesReady, listFolders } from '../../../../../lib/ledger/files';
import { handle, respond } from '../../../../../lib/ledger/files-http';
import { requireLedgerReader } from '../../../../../lib/ledger/readers';
import { trashCount } from '../../../../../lib/ledger/trash';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** Every folder with its file counts, plus the "Sem pasta" and "Por ligar" totals. */
export async function GET(req: Request) {
  const access = await requireLedgerReader(req);
  if (!access.ok) return access.response;
  return respond(async () => {
    if (!(await filesReady())) return { ready: false, years: false, folders: [], unfiled: 0, unlinked: 0, total: 0, trashed: null };
    if (access.role === 'admin') {
      const [tree, trashed] = await Promise.all([listFolders(), trashCount()]);
      return { ready: true, ...tree, trashed };
    }
    const tree = await listFolders();
    // Papers still without a folder are the admin's to sort out first.
    return { ready: true, ...tree, unfiled: 0, unlinked: tree.folders.reduce((sum, folder) => sum + folder.unlinkedCount, 0), total: tree.total - tree.unfiled, trashed: null };
  });
}

export async function POST(req: Request) {
  return handle(req, async admin => {
    const body = await req.json().catch(() => ({})) as { name?: unknown; parentId?: unknown };
    const id = await createFolder(body, admin.email);
    await logAdminAudit({ adminEmail: admin.email, action: 'ledger.folder.create', details: { folder_id: id, name: body.name } });
    return { ok: true, id };
  });
}
