"use client";

import { Dialog, DialogBackdrop, DialogPanel, DialogTitle, MenuItem } from '@headlessui/react';
import { useEffect, useState, type ReactNode } from 'react';
import { ChevronRight, Folder, Inbox, Link2, LoaderCircle, Search, X } from 'lucide-react';

import type { DocumentKind } from '../../../../lib/ledger/document-rules';
import { descendantIds } from '../../../../lib/ledger/files-rules';
import { formatDay, formatEur } from '../../../../lib/ledger/format';
import { KindPicker } from '../ExpenseDocumentsField';
import { Button, IconButton, cx } from '../ui';
import { AREA_ICONS } from './areas-ui';
import { LINK_LABELS, errorText, type Candidate, type FileRow, type FilesApi, type FolderRow, type Link } from './shared';

export function MenuAction({ icon, children, danger = false, onClick }: { icon: ReactNode; children: ReactNode; danger?: boolean; onClick: () => void }) {
  return (
    <MenuItem>
      <button type="button" onClick={onClick} className={cx('flex w-full items-center min-h-11 gap-2.5 rounded-[8px] px-3 py-2 text-left data-[focus]:bg-zinc-50', danger ? 'text-rose-700' : 'text-zinc-800')}>
        <span className="shrink-0 opacity-70" aria-hidden>{icon}</span>
        {children}
      </button>
    </MenuItem>
  );
}

export function Sheet({ open, onClose, title, subtitle, children, wide = false }: { open: boolean; onClose: () => void; title: string; subtitle?: ReactNode; children: ReactNode; wide?: boolean }) {
  return (
    <Dialog open={open} onClose={onClose} className="relative z-50">
      <DialogBackdrop transition className="fixed inset-0 bg-[rgb(15_27_51/0.3)] transition-opacity duration-200 data-[closed]:opacity-0" />
      <div className="fixed inset-0 flex items-end justify-center p-0 sm:items-center sm:p-4">
        <DialogPanel transition className={cx('lg-float flex max-h-[88vh] w-full flex-col overflow-hidden rounded-t-[16px] transition duration-200 data-[closed]:translate-y-4 data-[closed]:opacity-0 sm:rounded-[16px]', wide ? 'max-w-[640px]' : 'max-w-[440px]')}>
          <header className="flex items-start gap-3 px-6 pb-3 pt-5">
            <div className="min-w-0 flex-1">
              <DialogTitle className="break-words text-[22px] font-bold leading-tight tracking-[-0.025em] text-zinc-900">{title}</DialogTitle>
              {subtitle && <div className="mt-1 text-zinc-500">{subtitle}</div>}
            </div>
            <IconButton label="Fechar" onClick={onClose} className="-mr-1.5"><X className="h-[18px] w-[18px]" aria-hidden /></IconButton>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-6">{children}</div>
        </DialogPanel>
      </div>
    </Dialog>
  );
}

export function LinkDialog({ file, onClose, onLink, onUnlink, api }: {
  file: FileRow | null; onClose: () => void; onLink: (movement: Candidate) => Promise<void>; onUnlink: (link: Link) => Promise<void>; api: FilesApi;
}) {
  const [query, setQuery] = useState('');
  const [list, setList] = useState<Candidate[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const fileId = file?.id;

  useEffect(() => { setQuery(''); }, [fileId]);
  useEffect(() => {
    if (!fileId) return;
    let active = true;
    setList(null);
    const timer = window.setTimeout(() => {
      api(`/api/admin/contabilidade/ficheiros/movimentos?q=${encodeURIComponent(query.trim())}`)
        .then(result => { if (active) { setList((result as { movements: Candidate[] }).movements); setError(null); } })
        .catch(loadError => { if (active) setError(errorText(loadError, 'Não foi possível ler os movimentos.')); });
    }, 250);
    return () => { active = false; window.clearTimeout(timer); };
  }, [fileId, query, api]);

  const linkedIds = new Set((file?.links || []).filter(link => link.type === 'bank_transaction').map(link => link.targetId));
  const run = async (key: string, work: () => Promise<void>) => { setBusy(key); try { await work(); } finally { setBusy(null); } };

  return (
    <Sheet open={!!file} onClose={onClose} wide title="Ligar a um movimento do banco" subtitle={file?.fileName}>
      {!!file?.links.length && (
        <div className="mb-4">
          <p className="mb-1 font-medium text-zinc-900">Já está ligado a</p>
          <ul className="border-t border-zinc-200/70">
            {file.links.map(link => (
              <li key={`${link.type}:${link.targetId}`} className="flex items-center gap-2 border-b border-zinc-200/70 py-1.5 text-zinc-900">
                <Link2 className="h-3.5 w-3.5 shrink-0" aria-hidden />
                <span className="min-w-0 flex-1 truncate">
                  {link.movement ? `${formatDay(link.movement.date, true)}, ${link.movement.who}, ${formatEur(link.movement.amount)}` : `${LINK_LABELS[link.type] || link.type}, ${link.label}`}
                </span>
                <Button variant="ghost" disabled={!!busy} onClick={() => void run(`u:${link.targetId}`, () => onUnlink(link))}>
                  {busy === `u:${link.targetId}` ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden /> : 'Desligar'}
                </Button>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-sm text-zinc-500">Podes ligar o mesmo ficheiro a vários pagamentos (por exemplo, uma fatura paga em prestações).</p>
        </div>
      )}

      <label className="relative block">
        <span className="sr-only">Procurar movimento</span>
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" aria-hidden />
        <input
          autoFocus
          value={query}
          onChange={event => setQuery(event.target.value)}
          placeholder="Nome ou valor, por exemplo 23,50"
          className="h-11 w-full rounded-[10px] bg-zinc-50 text-zinc-900 outline-none placeholder:text-zinc-500 focus-visible:ring-2 focus-visible:ring-brand pl-10 pr-3"
        />
      </label>
      <p className="mb-2 mt-4 text-zinc-500">{query.trim() ? 'Movimentos encontrados' : 'Primeiro as despesas que ainda esperam documento'}</p>

      {error ? <p className="font-medium text-rose-700">{error}</p>
        : !list ? <p className="flex items-center gap-2 py-6 text-zinc-500"><LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> A procurar…</p>
          : !list.length ? <p className="py-6 text-center text-zinc-500">Nenhum movimento encontrado. Experimenta outro nome ou o valor exato.</p>
            : (
              <ul className="divide-y divide-zinc-200/70">
                {list.map(movement => {
                  const already = linkedIds.has(movement.id);
                  const waiting = movement.needsDocument && !movement.documents;
                  return (
                    <li key={movement.id}>
                      <button
                        type="button"
                        disabled={already || !!busy}
                        onClick={() => void run(movement.id, () => onLink(movement))}
                        className="flex w-full items-center gap-3 min-h-14 px-1 py-2.5 text-left outline-none transition-colors hover:bg-zinc-50 focus-visible:bg-zinc-50 disabled:cursor-default disabled:opacity-60"
                      >
                        <span className="w-14 shrink-0 text-zinc-500">{formatDay(movement.date)}</span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-semibold text-zinc-900">{movement.who}</span>
                          <span className="block truncate text-sm text-zinc-500">{movement.category}</span>
                        </span>
                        {already ? <span className="shrink-0 text-sm text-zinc-500">Já ligado</span>
                          : waiting ? <span className="shrink-0 text-sm text-rose-700">Espera documento</span>
                            : movement.documents ? <span className="shrink-0 text-sm text-zinc-500">Tem {movement.documents}</span> : null}
                        <span className="w-24 shrink-0 text-right font-semibold text-zinc-900">{formatEur(movement.amount)}</span>
                        {busy === movement.id && <LoaderCircle className="h-4 w-4 shrink-0 animate-spin text-zinc-400" aria-hidden />}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
    </Sheet>
  );
}

export function MoveDialog({ target, folders, childrenOf, onClose, onPick }: {
  target: { file?: FileRow; folder?: FolderRow } | null; folders: FolderRow[]; childrenOf: (id: string | null) => FolderRow[];
  onClose: () => void; onPick: (folderId: string | null) => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const blocked = target?.folder ? descendantIds(folders, target.folder.id) : new Set<string>();
  const currentId = target?.file ? target.file.folderId : target?.folder?.parentId ?? null;
  const rows: Array<{ folder: FolderRow; depth: number }> = [];
  const walk = (parentId: string | null, depth: number) => {
    for (const folder of childrenOf(parentId)) { rows.push({ folder, depth }); walk(folder.id, depth + 1); }
  };
  walk(null, 0);
  const hasYears = folders.some(folder => folder.year);
  // The year itself is only a heading, and a finished year takes nothing new.
  const closed = (folder: FolderRow) => folder.locked || (!!folder.year && !folder.area);
  const pick = async (id: string | null) => { setBusy(true); try { await onPick(id); } finally { setBusy(false); } };
  const name = target?.file?.fileName || target?.folder?.name || '';
  return (
    <Sheet open={!!target} onClose={onClose} title={`Mover ${name}`} subtitle="Escolhe a pasta de destino.">
      <ul className="space-y-0.5">
        {!(target?.folder && hasYears) && (
        <li>
          <button type="button" disabled={busy || currentId === null} onClick={() => void pick(null)} className="flex w-full items-center min-h-11 gap-2 rounded-[10px] px-3 py-2 text-left text-zinc-800 hover:bg-zinc-50 disabled:opacity-40">
            <Inbox className="h-4 w-4 text-zinc-400" aria-hidden /> {target?.folder ? 'No topo (sem pasta-mãe)' : 'Sem pasta'}
          </button>
        </li>
        )}
        {rows.map(({ folder, depth }) => (
          <li key={folder.id}>
            <button
              type="button"
              disabled={busy || closed(folder) || blocked.has(folder.id) || folder.id === currentId}
              onClick={() => void pick(folder.id)}
              className="flex w-full items-center min-h-11 gap-2 rounded-[10px] py-2 pr-3 text-left text-zinc-800 hover:bg-zinc-50 disabled:opacity-40"
              style={{ paddingLeft: `${0.75 + depth * 1}rem` }}
            >
              <Folder className="h-4 w-4 shrink-0 text-zinc-500" aria-hidden />
              <span className="min-w-0 flex-1 truncate">{folder.name}</span>
              {folder.id === currentId && <span className="text-[12px] text-zinc-400">está aqui</span>}
            </button>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}

export function NameDialog({ state, onClose, onSave }: {
  state: { mode: 'rename'; folder: FolderRow } | { mode: 'file'; file: FileRow } | null;
  onClose: () => void; onSave: (name: string) => Promise<void>;
}) {
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const key = state ? (state.mode === 'rename' ? `r:${state.folder.id}` : `f:${state.file.id}`) : '';
  useEffect(() => {
    if (!state) return;
    setValue(state.mode === 'rename' ? state.folder.name : state.mode === 'file' ? state.file.fileName : '');
    // Only when another dialog opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const title = state?.mode === 'rename' ? 'Mudar o nome da pasta' : 'Mudar o nome do ficheiro';
  const submit = async () => {
    if (!value.trim()) return;
    setBusy(true);
    try { await onSave(value.trim()); } finally { setBusy(false); }
  };
  return (
    <Sheet open={!!state} onClose={onClose} title={title}>
      <form onSubmit={event => { event.preventDefault(); void submit(); }} className="space-y-4">
        <input
          autoFocus
          value={value}
          maxLength={state?.mode === 'file' ? 200 : 120}
          onChange={event => setValue(event.target.value)}
          className="h-11 w-full rounded-[10px] bg-zinc-50 text-zinc-900 outline-none placeholder:text-zinc-500 focus-visible:ring-2 focus-visible:ring-brand px-3.5"
        />
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>Cancelar</Button>
          <Button variant="primary" type="submit" disabled={busy || !value.trim()}>
            {busy && <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden />}
            Guardar
          </Button>
        </div>
      </form>
    </Sheet>
  );
}

export function KindDialog({ file, onClose, onPick }: { file: FileRow | null; onClose: () => void; onPick: (kind: DocumentKind) => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  return (
    <Sheet open={!!file} onClose={onClose} title="Que documento é?" subtitle={file?.fileName}>
      {file && (
        <KindPicker value={file.kind} disabled={busy} onChange={kind => { setBusy(true); void onPick(kind).finally(() => setBusy(false)); }} />
      )}
    </Sheet>
  );
}

export function ConfirmDialog({ open, title, text, confirm, onClose, onConfirm }: { open: boolean; title: string; text: string; confirm: string; onClose: () => void; onConfirm: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <p className="text-zinc-600">{text}</p>
      <div className="mt-5 flex justify-end gap-2">
        <Button onClick={onClose}>Cancelar</Button>
        <Button variant="danger" disabled={busy} onClick={() => { setBusy(true); void onConfirm().finally(() => setBusy(false)); }}>
          {busy && <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden />} {confirm}
        </Button>
      </div>
    </Sheet>
  );
}

/** Where should a new document go? One tap, then the camera or the file. */
export function AreaDialog({ open, year, areas, current, missing, onClose, onPick, onCapture }: {
  open: boolean; year: number | null; areas: FolderRow[]; /** The folder on screen, offered first. */ current: FolderRow | null; missing: number; onClose: () => void; onPick: (folder: FolderRow) => void; onCapture?: () => void;
}) {
  return (
    <Sheet open={open} onClose={onClose} title="Juntar documentos" subtitle={`Em que área de ${year ?? 'documentos'}? Depois escolhes um ou vários ficheiros.`}>
      {onCapture && missing > 0 && (
        <button type="button" onClick={onCapture} className="mb-3 flex min-h-14 w-full items-center gap-3 rounded-[10px] px-4 py-2.5 text-left outline-none ring-1 ring-zinc-200 hover:ring-zinc-400 focus-visible:ring-2 focus-visible:ring-brand">
          <span className="min-w-0 flex-1">
            <span className="block font-semibold text-zinc-900">Fotografar as {missing} em falta</span>
            <span className="block text-sm text-zinc-500">Uma a uma. Cada foto fica logo no pagamento certo.</span>
          </span>
          <ChevronRight className="h-4 w-4 shrink-0 text-zinc-500" aria-hidden />
        </button>
      )}
      <ul>
        {(current && !areas.some(area => area.id === current.id) ? [current, ...areas] : areas).map(folder => {
          const Icon = folder.area ? AREA_ICONS[folder.area] : Folder;
          return (
            <li key={folder.id}>
              <button type="button" onClick={() => onPick(folder)} className="flex min-h-12 w-full items-center gap-3 rounded-[10px] px-2 text-left font-medium text-zinc-900 outline-none hover:bg-zinc-50 focus-visible:bg-zinc-50">
                <Icon className="h-5 w-5 shrink-0 text-zinc-600" strokeWidth={1.7} aria-hidden />
                <span className="min-w-0 flex-1 truncate">{folder.name}</span>
                {folder.id === current?.id && <span className="shrink-0 font-normal text-zinc-500">estás aqui</span>}
              </button>
            </li>
          );
        })}
      </ul>
    </Sheet>
  );
}
