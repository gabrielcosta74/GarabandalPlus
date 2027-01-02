"use client";

import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, ExternalLink, FileText, FolderOpen, LoaderCircle, Trash2, UploadCloud } from 'lucide-react';
import ExistingFilePicker from './ExistingFilePicker';

import { DOCUMENT_KINDS, DOCUMENT_KIND_LABELS, MAX_DOCUMENT_BYTES, type DocumentKind } from '../../../lib/ledger/document-rules';
import { shrinkPhoto } from './compress-image';
import { json, type GroupResult } from './files/shared';
import { adminFetch } from './useLedger';
import { useToast } from './Toasts';
import { cx } from './ui';

type StoredDocument = {
  id: string; fileName: string | null; sizeBytes: number | null; url: string | null; kind: DocumentKind | null;
  /** With the folders migration: where the file lives and what else it justifies. */
  folderPath?: string[]; otherMovements?: number;
};

const sizeLabel = (bytes: number | null) => (bytes ? `${Math.max(1, Math.round(bytes / 1024))} KB` : '');

export type UploadOutcome = { saved: number; /** Already in Documentos: linked instead of stored twice. */ reused: string[]; failed: string[] };

/** Sends files one by one; photos are shrunk first. One that fails never stops the next. Shared with the quick photo mode. */
export async function uploadExpenseFiles(movementId: string, files: FileList | File[], kind: DocumentKind): Promise<UploadOutcome> {
  const outcome: UploadOutcome = { saved: 0, reused: [], failed: [] };
  const all = Array.from(files);
  for (const original of all) {
    try {
      const file = await shrinkPhoto(original);
      if (file.size > MAX_DOCUMENT_BYTES) throw new Error('É demasiado grande (máximo 9 MB).');
      const form = new FormData();
      form.append('file', file);
      form.append('kind', kind);
      const result = await adminFetch(`/api/admin/contabilidade/movimentos/${movementId}/documentos`, { method: 'POST', body: form }) as { reused?: string };
      outcome.saved += 1;
      if (result.reused) outcome.reused.push(result.reused);
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'Não foi possível guardar.';
      outcome.failed.push(all.length > 1 ? `${original.name}: ${reason}` : reason);
    }
  }
  return outcome;
}

export function KindPicker({ value, onChange, disabled }: { value: DocumentKind; onChange: (kind: DocumentKind) => void; disabled?: boolean }) {
  return (
    <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Tipo de documento">
      {DOCUMENT_KINDS.map(kind => (
        <button
          key={kind}
          type="button"
          role="radio"
          aria-checked={value === kind}
          disabled={disabled}
          onClick={() => onChange(kind)}
          className={cx('min-h-10 rounded-[10px] px-3.5 font-medium! outline-none ring-1 transition-colors focus-visible:ring-2 focus-visible:ring-brand disabled:opacity-50',
            value === kind ? 'bg-white text-zinc-900 ring-2 ring-zinc-900' : 'bg-white text-zinc-600 ring-zinc-200 hover:ring-zinc-400')}
        >
          {DOCUMENT_KIND_LABELS[kind]}
        </button>
      ))}
    </div>
  );
}

/** The documents behind an expense: what the accountant will read. */
export default function ExpenseDocumentsField({
  movementId,
  disabled,
  onChanged,
  initialKind = 'fatura',
}: {
  movementId: string;
  /** What the paper usually is for this kind of expense. */
  initialKind?: DocumentKind;
  disabled: boolean;
  onChanged: () => void;
}) {
  const [documents, setDocuments] = useState<StoredDocument[] | null>(null);
  const [kind, setKind] = useState<DocumentKind>(initialKind);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [foldersReady, setFoldersReady] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const toast = useToast();

  const load = useCallback(async () => {
    const result = await adminFetch(`/api/admin/contabilidade/movimentos/${movementId}/documentos`);
    setDocuments(result.documents as StoredDocument[]);
    setFoldersReady(result.ready === true);
  }, [movementId]);

  useEffect(() => {
    setDocuments(null);
    setError(null);
    load().catch(loadError => setError(loadError instanceof Error ? loadError.message : 'Não foi possível ler os documentos.'));
  }, [load]);

  const upload = async (files: FileList | File[]) => {
    setBusy(true);
    setError(null);
    const { saved, reused, failed } = await uploadExpenseFiles(movementId, files, kind);
    if (failed.length) setError(failed.join(' '));
    if (saved > 0) {
      await load().catch(() => undefined);
      onChanged();
      toast(reused.length === saved
        ? { title: saved === 1 ? 'Já existia e ficou ligado' : 'Já existiam e ficaram ligados', description: 'Não foi guardada outra cópia.' }
        : { title: saved === 1 ? `${DOCUMENT_KIND_LABELS[kind]} guardado` : `${saved} ficheiros guardados`, description: reused.length ? `${reused.length === 1 ? 'Um já existia' : `${reused.length} já existiam`} e não ficou outra cópia.` : undefined });
    }
    setBusy(false);
    if (picker.current) picker.current.value = '';
    if (camera.current) camera.current.value = '';
  };

  const changeKind = async (document: StoredDocument, next: DocumentKind) => {
    setError(null);
    try {
      await adminFetch(`/api/admin/contabilidade/movimentos/${movementId}/documentos/${document.id}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind: next }),
      });
      await load();
    } catch (changeError) {
      setError(changeError instanceof Error ? changeError.message : 'Não foi possível mudar o tipo.');
    }
  };

  const remove = async (document: StoredDocument) => {
    setBusy(true);
    setError(null);
    try {
      const result = await adminFetch(`/api/admin/contabilidade/movimentos/${movementId}/documentos/${document.id}`, { method: 'DELETE' }) as { action?: string };
      await load();
      onChanged();
      const unlinked = result.action === 'unlinked';
      const undo = async () => {
        try {
          if (unlinked) await adminFetch(`/api/admin/contabilidade/ficheiros/${document.id}/ligacoes`, json('POST', { type: 'bank_transaction', targetId: movementId }));
          else {
            const { failed } = await adminFetch('/api/admin/contabilidade/ficheiros/grupo', json('POST', { action: 'restore', ids: [document.id] })) as GroupResult;
            if (failed.length) throw new Error(failed[0].message);
          }
          await load().catch(() => undefined);
          onChanged();
        } catch (undoError) {
          toast({ tone: 'error', title: 'Não foi possível desfazer', description: undoError instanceof Error ? undoError.message : undefined });
        }
      };
      toast({
        title: unlinked ? 'Tirado deste pagamento' : 'Documento no lixo',
        description: unlinked ? 'Continua guardado em Documentos.' : 'Fica lá 30 dias.',
        action: { label: 'Desfazer', onClick: () => void undo() },
      });
    } catch (removeError) {
      setError(removeError instanceof Error ? removeError.message : 'Não foi possível remover o documento.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-2">
      {documents?.map(document => (
        <div key={document.id} className="flex items-center gap-2 border-b border-zinc-200/70 py-2.5 text-zinc-900">
          <FileText className="h-4 w-4 shrink-0 text-zinc-500" aria-hidden />
          <span className="min-w-0 flex-1">
            <span className="block truncate" title={document.fileName || undefined}>{document.fileName || 'Documento'}</span>
            {(!!document.folderPath?.length || !!document.otherMovements) && (
              <span className="block truncate text-sm text-zinc-500">
                {[document.folderPath?.length ? `Pasta: ${document.folderPath.join(' / ')}` : '',
                  document.otherMovements ? `também noutro${document.otherMovements > 1 ? 's' : ''} ${document.otherMovements} movimento${document.otherMovements > 1 ? 's' : ''}` : ''].filter(Boolean).join(' · ')}
              </span>
            )}
          </span>
          <select
            value={document.kind || 'fatura'}
            disabled={disabled || busy}
            onChange={event => void changeKind(document, event.target.value as DocumentKind)}
            aria-label="Tipo de documento"
            className="h-9 shrink-0 rounded-[8px] bg-zinc-50 px-2 text-sm text-zinc-900 outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            {DOCUMENT_KINDS.map(option => <option key={option} value={option}>{DOCUMENT_KIND_LABELS[option]}</option>)}
          </select>
          <span className="hidden shrink-0 text-sm text-zinc-500 sm:inline">{sizeLabel(document.sizeBytes)}</span>
          {document.url && (
            <a href={document.url} target="_blank" rel="noreferrer" aria-label={`Abrir ${document.fileName || 'documento'}`} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] text-zinc-600 transition-colors duration-200 hover:bg-zinc-50 hover:text-zinc-900 outline-none focus-visible:ring-2 focus-visible:ring-brand">
              <ExternalLink className="h-4 w-4" aria-hidden />
            </a>
          )}
          <button type="button" disabled={disabled || busy} onClick={() => void remove(document)} aria-label={document.folderPath?.length || document.otherMovements ? `Tirar ${document.fileName || 'documento'} deste movimento` : `Remover ${document.fileName || 'documento'}`}
            title={document.folderPath?.length || document.otherMovements ? 'Tirar deste movimento (o ficheiro fica guardado)' : 'Remover'} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] text-zinc-600 transition-colors duration-200 hover:bg-zinc-50 hover:text-zinc-900 outline-none focus-visible:ring-2 focus-visible:ring-brand disabled:opacity-50">
            <Trash2 className="h-4 w-4" aria-hidden />
          </button>
        </div>
      ))}

      <KindPicker value={kind} onChange={setKind} disabled={disabled || busy} />

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          disabled={disabled || busy}
          onClick={() => camera.current?.click()}
          className="flex h-12 items-center justify-center gap-2 rounded-[10px] bg-zinc-900 px-3 font-semibold! text-white transition-colors duration-200 hover:bg-zinc-800 outline-none focus-visible:ring-2 focus-visible:ring-brand disabled:cursor-not-allowed disabled:opacity-60"
        >
          {busy ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> : <Camera className="h-4 w-4" aria-hidden />}
          Tirar fotografia
        </button>
        <button
          type="button"
          disabled={disabled || busy}
          onClick={() => picker.current?.click()}
          onDragOver={event => { event.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={event => {
            event.preventDefault();
            setDragging(false);
            if (!disabled && !busy && event.dataTransfer.files.length) void upload(event.dataTransfer.files);
          }}
          className={cx(
            'flex h-12 items-center justify-center gap-2 rounded-[10px] border border-dashed px-3 font-semibold! outline-none focus-visible:ring-2 focus-visible:ring-brand text-zinc-800 transition-colors duration-200 disabled:cursor-not-allowed disabled:opacity-60',
            dragging ? 'border-zinc-900 bg-zinc-50' : 'border-zinc-300 hover:border-zinc-400 hover:bg-zinc-50',
          )}
        >
          <UploadCloud className="h-4 w-4 text-zinc-500" aria-hidden />
          Escolher ficheiro
        </button>
      </div>
      {foldersReady && (
        <button
          type="button"
          disabled={disabled || busy}
          onClick={() => setChoosing(true)}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-[10px] bg-zinc-50 px-3 font-semibold! outline-none focus-visible:ring-2 focus-visible:ring-brand text-zinc-800 transition-colors duration-200 hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <FolderOpen className="h-4 w-4 text-zinc-500" aria-hidden />
          Escolher um ficheiro que já está nas pastas
        </button>
      )}
      <p className="text-xs text-zinc-500">PDF ou fotografia, até 9 MB. Também podes arrastar ficheiros para o botão.</p>
      <ExistingFilePicker
        open={choosing}
        movementId={movementId}
        onClose={() => setChoosing(false)}
        onLinked={async name => {
          setChoosing(false);
          await load().catch(() => undefined);
          onChanged();
          toast({ title: 'Ficheiro ligado', description: name });
        }}
      />
      <input ref={picker} type="file" multiple accept="application/pdf,image/*" className="hidden" onChange={event => { if (event.target.files?.length) void upload(event.target.files); }} />
      <input ref={camera} type="file" accept="image/*" capture="environment" className="hidden" onChange={event => { if (event.target.files?.length) void upload(event.target.files); }} />

      {error && <p className="font-medium text-rose-700">{error}</p>}
    </div>
  );
}
