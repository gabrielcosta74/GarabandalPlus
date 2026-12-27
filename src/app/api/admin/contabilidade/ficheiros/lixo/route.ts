import { UUID, handle, invalid } from '../../../../../../lib/ledger/files-http';
import { listTrash, trashedUrl } from '../../../../../../lib/ledger/trash';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** What was deleted in the last 30 days; ?open=<id> returns a 5-minute link to look at one. */
export async function GET(req: Request) {
  return handle(req, async () => {
    const open = new URL(req.url).searchParams.get('open');
    if (open === null) return { files: await listTrash() };
    if (!UUID.test(open)) return invalid('Ficheiro inválido.');
    return await trashedUrl(open) || Response.json({ error: 'Este ficheiro já não está no lixo.' }, { status: 404 });
  });
}
