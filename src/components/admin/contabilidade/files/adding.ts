import { MAX_DOCUMENT_BYTES } from '../../../../lib/ledger/document-rules';
import type { Candidate, Twin } from './shared';

/** One file waiting to be added, from the moment it is picked until it is stored. */
export type AddItem = {
  key: string;
  name: string;
  /** Photos are made smaller first: this is what is sent. */
  file: File;
  sha256: string | null;
  /** null until the server says whether it is already here. */
  checked: boolean;
  /** Can't be added at all (too large, empty). */
  problem: string | null;
  /** The same bytes, already in the accounting or in the trash. */
  twin: Twin | null;
  /** The same bytes, higher up in this list. */
  sameAs: string | null;
  /** The admin saw the warning and wants it anyway. */
  keep: boolean;
  movement: Candidate | null;
  status: 'reading' | 'ready' | 'saving' | 'done' | 'failed';
  error: string | null;
};

const megabytes = (bytes: number) => `${(bytes / 1024 / 1024).toLocaleString('pt-PT', { maximumFractionDigits: 1 })} MB`;

export function sizeProblem(size: number): string | null {
  if (!size) return 'O ficheiro está vazio.';
  return size > MAX_DOCUMENT_BYTES ? `Tem ${megabytes(size)} e o máximo são 9 MB.` : null;
}

export async function sha256Of(file: Blob): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
  return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('');
}

/** Left out unless the admin says otherwise. */
export const isRepeated = (item: AddItem) => !!item.twin || !!item.sameAs;
/** Goes in when the button is pressed. */
export const willAdd = (item: AddItem) => !item.problem && item.status !== 'done' && (!isRepeated(item) || item.keep);

/** Two equal files in one go: the first counts, the others say which one they repeat. */
export function markSame(items: AddItem[]): AddItem[] {
  const first = new Map<string, AddItem>();
  return items.map(item => {
    if (!item.sha256 || item.problem) return item;
    const before = first.get(item.sha256);
    if (!before) first.set(item.sha256, item);
    const sameAs = before ? before.name : null;
    return item.sameAs === sameAs ? item : { ...item, sameAs };
  });
}

/** What the button waits for, in words; null when everything has a place. */
export function placeProblem(items: AddItem[], folderId: string): string | null {
  if (folderId) return null;
  const loose = items.filter(item => willAdd(item) && !item.movement).length;
  if (!loose) return null;
  return loose === 1 && items.filter(willAdd).length === 1
    ? 'Escolhe a pasta, ou liga-o ao seu pagamento.'
    : 'Escolhe a pasta, ou liga cada um ao seu pagamento.';
}
