import { logAdminAudit } from '../../../../../lib/admin-audit';
import { listFiles, storeFile, type FileView } from '../../../../../lib/ledger/files';
import { UUID, handle, invalid, respond } from '../../../../../lib/ledger/files-http';
import { readerMaySee, requireLedgerReader } from '../../../../../lib/ledger/readers';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * Files of one view: ?view=folder|area|recent&folderId=… | unfiled | unlinked | search&q=… | movement&movementId=…
 * The accountant reads the same lists, without what is still to be filed.
 */
export async function GET(req: Request) {
  const access = await requireLedgerReader(req);
  if (!access.ok) return access.response;
  return respond(async () => {
    const params = new URL(req.url).searchParams;
    const name = params.get('view') || 'unlinked';
    let view: FileView;
    if (name === 'folder' || name === 'area' || name === 'recent') {
      const folderId = params.get('folderId') || '';
      if (!UUID.test(folderId)) return invalid('Pasta inválida.');
      view = { view: name, folderId };
    } else if (name === 'movement') {
      const movementId = params.get('movementId') || '';
      if (!UUID.test(movementId)) return invalid('Movimento inválido.');
      view = { view: 'movement', movementId };
    } else if (name === 'search') view = { view: 'search', q: (params.get('q') || '').slice(0, 100) };
    else if (name === 'unfiled') view = { view: 'unfiled' };
    else if (name === 'unlinked') view = { view: 'unlinked' };
    else return invalid();
    const files = await listFiles(view);
    return { files: access.role === 'reader' ? files.filter(readerMaySee) : files };
  });
}

/** Upload: multipart with file, kind, optional folderId and movementId; repeated=keep stores a second copy. */
export async function POST(req: Request) {
  return handle(req, async admin => {
    const saved = await storeFile(req, admin.email);
    await logAdminAudit({ adminEmail: admin.email, action: 'ledger.file.upload', details: { document_id: saved.id } });
    return { ok: true, ...saved };
  });
}
