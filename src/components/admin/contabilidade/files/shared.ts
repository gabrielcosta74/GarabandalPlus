import type { FileState, AreaCode } from '../../../../lib/ledger/areas';
import type { DocumentKind } from '../../../../lib/ledger/document-rules';
import type { PreviewDoc } from '../DocumentPreview';

/** Shapes from /api/admin/contabilidade/pastas and /ficheiros. */
export type FolderRow = {
  id: string; parentId: string | null; name: string; year: number | null; area: AreaCode | null;
  fileCount: number; unlinkedCount: number; archiveCount: number; locked: boolean;
};
export type Tree = { ready: boolean; years: boolean; folders: FolderRow[]; unfiled: number; unlinked: number; total: number;
  /** Files in the trash; null when there is no trash to show. */ trashed: number | null;
};
export type Movement = { id: string; date: string; period: string; who: string; description: string; amount: number; category: string; status: string };
export type Link = { type: string; targetId: string; label: string; movement: Movement | null };
export type FileRow = {
  id: string; fileName: string; kind: DocumentKind; kindLabel: string; mimeType: string | null; sizeBytes: number | null;
  createdAt: string; source: 'email' | 'upload' | 'arquivo'; docNumber: string | null; folderId: string | null;
  folderPath: string[]; links: Link[]; period: string | null; state: FileState; missing: string | null;
};
export type Candidate = Movement & { documents: number; needsDocument: boolean };

/** From /ficheiros/lixo. */
export type TrashedRow = {
  id: string; fileName: string; kindLabel: string; mimeType: string | null; sizeBytes: number | null;
  folderPath: string[]; links: number; trashedAt: string; daysLeft: number;
};
/** From /ficheiros/repetidos: the file that has the same bytes. */
export type Twin = { id: string; fileName: string; path: string; trashed: boolean };
/** From /ficheiros/grupo. */
export type GroupResult = { done: string[]; failed: { id: string; fileName: string; message: string }[] };

/** Calls the server; the example page passes its own, with invented files. */
export type FilesApi = (path: string, init?: RequestInit) => Promise<unknown>;

export const LINK_LABELS: Record<string, string> = {
  factpt_document: 'FACT.pt', pilgrimage_payment: 'Inscrição', pilgrimage_cost: 'Custo de logística', agreement: 'Acordo',
};

export const sizeLabel = (bytes: number | null) => {
  if (!bytes) return '';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1024 / 1024).toLocaleString('pt-PT', { maximumFractionDigits: 1 })} MB`;
};
export const isImage = (file: { mimeType: string | null }) => (file.mimeType || '').startsWith('image/');
/** The payment a file shows first. */
export const mainMovement = (file: FileRow) => file.links.find(link => link.movement)?.movement || null;
export const toPreview = (file: FileRow): PreviewDoc => {
  const movement = mainMovement(file);
  return {
    id: file.id, kindLabel: file.kindLabel, fileName: file.fileName, mimeType: file.mimeType, source: file.source, docNumber: file.docNumber,
    movement: movement && { id: movement.id, date: movement.date, period: movement.period, who: movement.who, amount: movement.amount, category: movement.category },
  };
};
export const errorText = (error: unknown, fallback: string) => (error instanceof Error ? error.message : fallback);

/** The folders below the one on screen; outside a folder, all but the year. */
export function pathFrom(file: FileRow, depth: number | null): string {
  if (depth !== null) return file.folderPath.slice(depth).join(' / ');
  return file.folderPath.filter(name => !/^\d{4}$/.test(name)).join(' / ') || 'Sem pasta';
}

/** One list per month, newest first; what has no date goes last. */
export function byMonth(list: FileRow[], year: number | null): { period: string | null; files: FileRow[] }[] {
  const months = new Map<string | null, FileRow[]>();
  for (const file of list) {
    const paid = file.links.flatMap(link => (link.movement ? [link.movement.period] : []));
    // A file paid in two years sits under the month of the year being looked at.
    const period = paid.find(item => year && item.startsWith(`${year}-`)) || paid[0] || file.period;
    months.set(period, [...(months.get(period) || []), file]);
  }
  return [...months.entries()].map(([period, items]) => ({ period, files: items }))
    .sort((a, b) => (b.period || '').localeCompare(a.period || ''));
}

export const json = (method: string, body: unknown): RequestInit => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
/** «1 documento», «3 documentos». */
export const countOf = (count: number) => (count === 1 ? '1 documento' : `${count} documentos`);
