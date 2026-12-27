import { handle, invalid } from '../../../../../../lib/ledger/files-http';
import { findRepeated, type Repeated } from '../../../../../../lib/ledger/repeated';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 60;

const MAX_FILES = 50;

/** Before anything is sent: which of these files are already here? Same order as asked, null when new. */
export async function POST(req: Request) {
  return handle(req, async () => {
    const body = await req.json().catch(() => ({})) as { files?: unknown };
    const files = (Array.isArray(body.files) ? body.files : []) as Array<{ sha256?: unknown; sizeBytes?: unknown } | null>;
    if (!files.length || files.length > MAX_FILES
      || files.some(file => typeof file?.sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(file.sha256) || !Number.isSafeInteger(file.sizeBytes))) return invalid();
    const repeated: Array<Repeated | null> = [];
    for (const file of files) repeated.push(await findRepeated(file as { sha256: string; sizeBytes: number }));
    return { repeated };
  });
}
