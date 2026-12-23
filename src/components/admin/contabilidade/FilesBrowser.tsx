"use client";

import { Menu, MenuButton, MenuItems } from '@headlessui/react';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  Camera, Check, ChevronLeft, ChevronRight, CircleAlert, Folder, FolderInput, FolderPlus, Inbox, LoaderCircle, Lock,
  MoreHorizontal, Pencil, Search, Trash2, X,
} from 'lucide-react';

import { AREAS } from '../../../lib/ledger/areas';
import { DOCUMENT_KIND_LABELS, MAX_DOCUMENT_BYTES } from '../../../lib/ledger/document-rules';
import { descendantIds } from '../../../lib/ledger/files-rules';
import { formatDay, formatEur, formatPeriod } from '../../../lib/ledger/format';
import { shrinkPhoto } from './compress-image';
import DocumentPreview from './DocumentPreview';
import FileItem from './files/FileItem';
import { AreaDialog, ConfirmDialog, KindDialog, LinkDialog, MenuAction, MoveDialog, NameDialog } from './files/FileDialogs';
import { AREA_ICONS } from './files/areas-ui';
import { byMonth, errorText, files as filesLabel, pathFrom, toPreview, type FileRow, type FilesApi, type FolderRow, type Tree } from './files/shared';
import { useToast } from './Toasts';
import type { LedgerMovement } from './types';
import { adminFetch } from './useLedger';
import { BADGE, Button, Card, EmptyState, cx } from './ui';

/** Where the admin is looking. Home is a year with its 8 areas. */
type Place = { kind: 'home' } | { kind: 'unlinked' } | { kind: 'unfiled' } | { kind: 'folder'; id: string };

const LOADING = 'flex items-center gap-2 p-6 text-[14px] text-zinc-500';

/**
 * The accounting documents: a year, its 8 fixed areas, and inside each one the
 * files by month. What is missing comes first; every file has one state.
 */
export default function FilesBrowser({ missing, period, onOpenMovement, onCapture, viewOnly = false, api = adminFetch, example = false }: {
  /** Expenses of the loaded month still without a document. */
  missing: LedgerMovement[];
  period: string | null;
  onOpenMovement: (movementId: string, period: string) => void;
  /** Photographs the missing invoices one by one. */
  onCapture?: () => void;
  /** The accountant: opens and downloads, changes nothing. */
  viewOnly?: boolean;
  api?: FilesApi;
  /** Invented files: there is nothing to open. */
  example?: boolean;
}) {
  const [tree, setTree] = useState<Tree | null>(null);
  const [treeError, setTreeError] = useState<string | null>(null);
  const [pickedYear, setPickedYear] = useState<number | null>(null);
  const [place, setPlace] = useState<Place>({ kind: 'home' });
  const [query, setQuery] = useState('');
  const [loaded, setLoaded] = useState<{ url: string; files: FileRow[] } | null>(null);
  const [filesError, setFilesError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const [uploading, setUploading] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [choosingArea, setChoosingArea] = useState(false);
  const [previewIndex, setPreviewIndex] = useState<number | null>(null);
  const [linking, setLinking] = useState<FileRow | null>(null);
  const [moving, setMoving] = useState<{ file?: FileRow; folder?: FolderRow } | null>(null);
  const [naming, setNaming] = useState<{ mode: 'create'; parentId: string | null } | { mode: 'rename'; folder: FolderRow } | { mode: 'file'; file: FileRow } | null>(null);
  const [kindFor, setKindFor] = useState<FileRow | null>(null);
  const [deleting, setDeleting] = useState<{ file?: FileRow; folder?: FolderRow } | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const uploadTo = useRef<FolderRow | null>(null);
  const toast = useToast();

  const refresh = useCallback(() => setReload(value => value + 1), []);
  // A document attached in the movement panel shortens the list of what is missing.
  const missingCount = missing.length;

  useEffect(() => {
    let active = true;
    api('/api/admin/contabilidade/pastas')
      .then(result => { if (active) { setTree(result as Tree); setTreeError(null); } })
      .catch(error => { if (active) setTreeError(errorText(error, 'Não foi possível ler as pastas.')); });
    return () => { active = false; };
  }, [reload, api, missingCount]);

  const folders = useMemo(() => tree?.folders || [], [tree]);
  const byId = useMemo(() => new Map(folders.map(folder => [folder.id, folder])), [folders]);
  const childrenOf = useCallback((parentId: string | null) => folders
    .filter(folder => folder.parentId === parentId)
    .sort((a, b) => areaOrder(a) - areaOrder(b) || a.name.localeCompare(b.name, 'pt', { numeric: true })), [folders]);
  /** Everything inside a folder, at any depth. */
  const totals = useCallback((id: string) => {
    const ids = descendantIds(folders, id);
    return folders.filter(folder => ids.has(folder.id)).reduce((sum, folder) => ({
      files: sum.files + folder.fileCount, link: sum.link + folder.unlinkedCount, archive: sum.archive + folder.archiveCount,
    }), { files: 0, link: 0, archive: 0 });
  }, [folders]);

  const years = useMemo(() => folders.filter(folder => folder.year && !folder.area).sort((a, b) => a.year! - b.year!), [folders]);
  const monthYear = Number((period || '').slice(0, 4));
  const yearFolder = years.find(folder => folder.year === pickedYear) || years.find(folder => folder.year === monthYear) || years[years.length - 1] || null;
  const year = yearFolder?.year ?? null;
  // Before the years exist in the database, home shows the folders as they are.
  const loose = useMemo(() => {
    const top = childrenOf(null).filter(folder => !folder.year);
    return !years.length && top.length === 1 ? childrenOf(top[0].id) : top;
  }, [childrenOf, years.length]);
  const areas = yearFolder ? childrenOf(yearFolder.id) : loose;

  const trail = useMemo(() => {
    const result: FolderRow[] = [];
    let cursor = place.kind === 'folder' ? byId.get(place.id) : undefined;
    while (cursor && result.length < 25) { result.unshift(cursor); cursor = cursor.parentId ? byId.get(cursor.parentId) : undefined; }
    return result;
  }, [place, byId]);
  const current = trail[trail.length - 1] || null;
  const locked = !!(current || yearFolder)?.locked;
  const canEdit = !viewOnly && !locked;

  const search = query.trim();
  const searching = search.length >= 2;
  const base = '/api/admin/contabilidade/ficheiros?view=';
  const filesUrl = searching ? `${base}search&q=${encodeURIComponent(search)}`
    : place.kind === 'folder' ? `${base}area&folderId=${place.id}`
      : place.kind !== 'home' ? `${base}${place.kind}`
        : yearFolder ? `${base}recent&folderId=${yearFolder.id}` : null;
  const ready = !!tree?.ready;

  useEffect(() => {
    if (!ready || !filesUrl) return;
    let active = true;
    const timer = window.setTimeout(() => {
      api(filesUrl)
        .then(result => { if (active) { setLoaded({ url: filesUrl, files: (result as { files: FileRow[] }).files }); setFilesError(null); } })
        .catch(error => { if (active) setFilesError(errorText(error, 'Não foi possível ler os ficheiros.')); });
    }, searching ? 250 : 0);
    return () => { active = false; window.clearTimeout(timer); };
  }, [filesUrl, ready, reload, searching, api, missingCount]);

  const home = place.kind === 'home' && !searching;
  // Never the files of the previous folder under the new title.
  const list = loaded && loaded.url === filesUrl ? loaded.files : null;
  const groups = useMemo(() => (home ? [{ period: null, files: list || [] }] : byMonth(list || [], year)), [home, list, year]);
  const ordered = useMemo(() => groups.flatMap(group => group.files), [groups]);

  const go = (next: Place) => {
    setPlace(next);
    setQuery('');
    setPreviewIndex(null);
    const folder = next.kind === 'folder' ? byId.get(next.id) : null;
    let top = folder;
    while (top?.parentId) top = byId.get(top.parentId);
    if (top?.year) setPickedYear(top.year);
  };

  // -------------------------------------------------------------------------
  // Actions
  // -------------------------------------------------------------------------

  const pickFilesFor = (folder: FolderRow) => { uploadTo.current = folder; setChoosingArea(false); picker.current?.click(); };
  const addDocument = () => (current && !searching ? pickFilesFor(current) : setChoosingArea(true));

  const upload = async (chosen: FileList | File[], target: FolderRow | null) => {
    if (!target) { setChoosingArea(true); return; }
    let saved = 0;
    try {
      for (const original of Array.from(chosen)) {
        setUploading(original.name);
        const file = await shrinkPhoto(original);
        if (file.size > MAX_DOCUMENT_BYTES) throw new Error(`${original.name} é demasiado grande (máximo 9 MB).`);
        const form = new FormData();
        form.append('file', file);
        form.append('kind', 'fatura');
        form.append('folderId', target.id);
        await api('/api/admin/contabilidade/ficheiros', { method: 'POST', body: form });
        saved += 1;
      }
    } catch (error) {
      toast({ tone: 'error', title: 'Não foi possível guardar', description: errorText(error, 'Tente de novo.') });
    } finally {
      setUploading(null);
      if (picker.current) picker.current.value = '';
      if (saved) {
        toast({ title: saved === 1 ? `Guardado em ${target.name}` : `${saved} ficheiros guardados em ${target.name}`, description: 'Agora ligue cada um ao pagamento que justifica.' });
        go({ kind: 'folder', id: target.id });
        refresh();
      }
    }
  };

  const act = async (work: () => Promise<unknown>, success: string, fallback: string) => {
    try {
      await work();
      toast({ title: success });
      refresh();
      return true;
    } catch (error) {
      toast({ tone: 'error', title: fallback, description: errorText(error, 'Tente de novo.') });
      return false;
    }
  };
  const json = (method: string, body: unknown) => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------

  if (treeError) return <Card><EmptyState title="Não foi possível ler as pastas" action={<Button onClick={refresh}>Tentar de novo</Button>}>{treeError}</EmptyState></Card>;
  if (!tree) return <Card className={LOADING}><LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> A ler as pastas…</Card>;
  if (!tree.ready) return <Card><EmptyState title="As pastas ainda não estão ativas">Até lá, os documentos continuam em «Por mês».</EmptyState></Card>;

  const missingHere = missing.filter(movement => movement.period === period);
  const showMissing = home && missingHere.length > 0 && (!year || year === monthYear);
  const parent = trail.length > 1 ? trail[trail.length - 2] : null;
  const back = parent && !(parent.year && !parent.area) ? { label: parent.name, place: { kind: 'folder' as const, id: parent.id } } : { label: year ? String(year) : 'Pastas', place: { kind: 'home' as const } };
  const title = searching ? `Resultados para «${search}»`
    : place.kind === 'unlinked' ? 'Falta ligar ao pagamento' : place.kind === 'unfiled' ? 'Sem pasta' : current?.name || 'Pasta';
  const subfolders = current && !searching ? childrenOf(current.id) : [];
  const addButton = canEdit && (home ? areas.length > 0 : place.kind === 'folder' && !searching);

  return (
    <div
      className="flex min-w-0 flex-col gap-5"
      onDragOver={event => { if (canEdit && event.dataTransfer.types.includes('Files')) { event.preventDefault(); setDragging(true); } }}
      onDragLeave={event => { if (event.currentTarget === event.target) setDragging(false); }}
      onDrop={event => { if (!canEdit) return; event.preventDefault(); setDragging(false); if (event.dataTransfer.files.length) void upload(event.dataTransfer.files, current); }}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        {home && years.length > 0 && (
          <div className="lg-pill flex max-w-full self-start overflow-x-auto rounded-full p-1" role="group" aria-label="Ano">
            {years.map(folder => (
              <button key={folder.id} type="button" aria-pressed={folder.id === yearFolder?.id} onClick={() => setPickedYear(folder.year)}
                className={cx('inline-flex h-11 min-w-20 shrink-0 items-center justify-center gap-1.5 rounded-full px-5 text-[15px] font-semibold tabular-nums outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-zinc-900/15 md:h-9',
                  folder.id === yearFolder?.id ? 'lg-thumb text-zinc-950' : 'text-zinc-500 hover:text-zinc-900')}>
                {folder.year}{folder.locked && <Lock className="h-3.5 w-3.5" aria-label="fechado" />}
              </button>
            ))}
          </div>
        )}
        {!home && (
          <button type="button" onClick={() => go(searching ? place : back.place)} className="-ml-2 inline-flex h-11 max-w-full items-center gap-1 self-start rounded-full pl-2 pr-4 text-[14.5px] font-medium text-zinc-600 outline-none hover:bg-zinc-900/[0.05] hover:text-zinc-900 focus-visible:ring-[3px] focus-visible:ring-zinc-900/15 md:h-9">
            <ChevronLeft className="h-4 w-4 shrink-0" aria-hidden /> <span className="truncate">{searching ? 'Voltar' : back.label}</span>
          </button>
        )}
        <div className="flex items-center gap-2 sm:ml-auto">
          <label className="relative min-w-0 flex-1 sm:w-64 sm:flex-none">
            <span className="sr-only">Procurar documentos</span>
            <Search className="pointer-events-none absolute left-3.5 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-zinc-500" aria-hidden />
            <input
              value={query}
              onChange={event => setQuery(event.target.value)}
              placeholder="Procurar documento"
              className="lg-pill h-11 w-full rounded-full pl-10 pr-11 text-[16px] text-zinc-900 outline-none placeholder:text-zinc-500 focus-visible:ring-[3px] focus-visible:ring-zinc-900/15 md:h-9 md:text-[14px]"
            />
            {query && (
              <button type="button" onClick={() => setQuery('')} aria-label="Limpar pesquisa" className="absolute right-0 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full text-zinc-500 hover:text-zinc-800 md:h-9 md:w-9">
                <X className="h-4 w-4" aria-hidden />
              </button>
            )}
          </label>
          {addButton && (
            <Button variant="primary" className="max-sm:hidden" disabled={!!uploading} onClick={addDocument}>
              <Camera className="h-4 w-4" aria-hidden /> Juntar documento
            </Button>
          )}
          <input ref={picker} type="file" multiple accept="application/pdf,image/*" className="hidden" onChange={event => { if (event.target.files?.length) void upload(event.target.files, uploadTo.current); }} />
        </div>
      </div>

      {locked && !searching && (
        <p className="flex items-start gap-2.5 rounded-2xl bg-zinc-900/[0.05] px-4 py-3 text-[14px] text-zinc-700">
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-zinc-500" aria-hidden />
          {year} está fechado: pode ver e descarregar.{!viewOnly && ' Para alterar, reabra um mês em Fecho e escreva o motivo.'}
        </p>
      )}

      {/* What is missing comes before the folders. */}
      {home && !locked && (
        <div className="flex flex-col gap-2.5 md:flex-row">
          {showMissing && (
            <Need tone="orange" title={`${missingHere.length} ${missingHere.length === 1 ? 'despesa' : 'despesas'} sem documento em ${formatPeriod(period!).split(' ')[0].toLowerCase()}`}
              text={onCapture ? 'Tratar uma a uma' : 'Ver a primeira'} onClick={onCapture || (() => onOpenMovement(missingHere[0].id, missingHere[0].period))} />
          )}
          {tree.unlinked > 0 && (
            <Need tone="orange" title={`${tree.unlinked} ${tree.unlinked === 1 ? 'documento' : 'documentos'} por ligar ao pagamento`} text={viewOnly ? 'Ver quais' : 'Ligar um a um'} onClick={() => go({ kind: 'unlinked' })} />
          )}
          {!missingHere.length && tree.unlinked === 0 && period && (!year || year === monthYear) && (
            <Need tone="green" title={`${formatPeriod(period).split(' ')[0]} está em dia`} text="Nenhuma despesa sem documento e nada por ligar." />
          )}
        </div>
      )}

      {dragging && <p className="rounded-[22px] border-2 border-dashed border-zinc-900/20 bg-zinc-900/[0.03] p-6 text-center text-[14px] text-zinc-600">Largue para guardar em <strong>{current?.name || 'uma área à escolha'}</strong></p>}
      {uploading && <p className="flex items-center gap-2 px-1 text-[13.5px] text-zinc-600" aria-live="polite"><LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> A guardar {uploading}…</p>}

      {home ? (
        <>
          <FolderGrid folders={areas} totals={totals} onOpen={id => go({ kind: 'folder', id })} />
          {years.length > 0 && loose.length > 0 && (
            <section><Heading>Outras pastas</Heading><FolderGrid folders={loose} totals={totals} onOpen={id => go({ kind: 'folder', id })} /></section>
          )}
          {!viewOnly && tree.unfiled > 0 && (
            <button type="button" onClick={() => go({ kind: 'unfiled' })} className="flex min-h-11 items-center gap-2.5 self-start rounded-full px-3 text-[14px] text-zinc-600 outline-none hover:bg-zinc-900/[0.05] hover:text-zinc-900 focus-visible:ring-[3px] focus-visible:ring-zinc-900/15">
              <Inbox className="h-4 w-4" aria-hidden /> {filesLabel(tree.unfiled)} sem pasta <ChevronRight className="h-4 w-4" aria-hidden />
            </button>
          )}
        </>
      ) : (
        <header className="flex items-start justify-between gap-3 px-1">
          <div className="min-w-0">
            <h2 className="break-words text-[20px] font-semibold tracking-[-0.02em] text-zinc-900">{title}</h2>
            <p className="mt-0.5 text-[13.5px] text-zinc-500">
              {[year && place.kind === 'folder' && !searching ? String(year) : '', list ? (list.length ? filesLabel(list.length) : '') : 'A ler…'].filter(Boolean).join(' · ')}
            </p>
          </div>
          {current && canEdit && !searching && (
            <Menu as="div" className="relative">
              <MenuButton className="flex h-11 w-11 items-center justify-center rounded-full text-zinc-500 outline-none hover:bg-zinc-900/[0.06] hover:text-zinc-900 focus-visible:ring-[3px] focus-visible:ring-zinc-900/15 md:h-9 md:w-9" aria-label="Opções da pasta">
                <MoreHorizontal className="h-5 w-5" aria-hidden />
              </MenuButton>
              <MenuItems anchor="bottom end" className="lg-float z-40 mt-1 w-60 rounded-2xl p-1.5 text-[14px] outline-none">
                <MenuAction icon={<FolderPlus className="h-4 w-4" />} onClick={() => setNaming({ mode: 'create', parentId: current.id })}>Criar pasta aqui dentro</MenuAction>
                {!current.year && (
                  <>
                    <MenuAction icon={<Pencil className="h-4 w-4" />} onClick={() => setNaming({ mode: 'rename', folder: current })}>Mudar o nome</MenuAction>
                    <MenuAction icon={<FolderInput className="h-4 w-4" />} onClick={() => setMoving({ folder: current })}>Mudar de área</MenuAction>
                    <MenuAction icon={<Trash2 className="h-4 w-4" />} danger onClick={() => setDeleting({ folder: current })}>Apagar pasta</MenuAction>
                  </>
                )}
              </MenuItems>
            </Menu>
          )}
        </header>
      )}

      {subfolders.length > 0 && (
        <div className="-mt-1 flex flex-wrap gap-2" aria-label="Pastas aqui dentro">
          {subfolders.map(folder => (
            <button key={folder.id} type="button" onClick={() => go({ kind: 'folder', id: folder.id })} className="lg-pill inline-flex h-11 max-w-full items-center gap-2 rounded-full px-4 text-[14px] font-medium text-zinc-800 outline-none transition-colors hover:text-zinc-950 focus-visible:ring-[3px] focus-visible:ring-zinc-900/15 md:h-9">
              <Folder className="h-4 w-4 shrink-0 text-zinc-500" aria-hidden />
              <span className="truncate">{folder.name}</span>
              <span className="tabular-nums text-zinc-500">{totals(folder.id).files}</span>
            </button>
          ))}
        </div>
      )}

      {filesUrl && (
        filesError ? <Card><EmptyState title="Não foi possível ler os ficheiros" action={<Button onClick={refresh}>Tentar de novo</Button>}>{filesError}</EmptyState></Card>
          : !list ? <Card className={LOADING}><LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> A ler os ficheiros…</Card>
            : !list.length ? (home ? null : (
              <Card>
                <EmptyState title={searching ? 'Nada encontrado' : place.kind === 'unlinked' ? 'Está tudo ligado' : 'Ainda vazia'}>
                  {searching ? 'Procure pelo nome do ficheiro, do fornecedor ou pelo número da fatura.'
                    : place.kind === 'folder' && canEdit ? 'Os documentos anexados aos pagamentos desta área aparecem aqui sozinhos.' : null}
                </EmptyState>
              </Card>
            )) : groups.map(group => (
              <section key={group.period || 'none'}>
                <Heading count={home ? undefined : group.files.length}>{home ? 'Últimos documentos' : group.period ? formatPeriod(group.period) : 'Sem data no nome'}</Heading>
                <Card className="overflow-hidden">
                  <ul>
                    {group.files.map(file => (
                      <FileItem
                        key={file.id}
                        file={file}
                        path={pathFrom(file, place.kind === 'folder' && !searching && file.folderPath[0] === trail[0]?.name ? trail.length : null)}
                        onPreview={() => (example ? toast({ tone: 'info', title: 'Exemplo', description: 'Este ficheiro é inventado, não há nada para abrir.' }) : setPreviewIndex(ordered.indexOf(file)))}
                        onOpenMovement={movement => onOpenMovement(movement.id, movement.period)}
                        actions={viewOnly || isLocked(file, byId) ? undefined : {
                          onLink: () => setLinking(file), onMove: () => setMoving({ file }), onRename: () => setNaming({ mode: 'file', file }),
                          onKind: () => setKindFor(file), onDelete: () => setDeleting({ file }),
                        }}
                      />
                    ))}
                  </ul>
                </Card>
              </section>
            ))
      )}

      {/* On the phone the main action stays under the thumb, above the tabs. */}
      {addButton && (
        <div className="lg-dock-action fixed inset-x-4 z-30 sm:hidden">
          <Button variant="primary" className="h-12 w-full text-[15.5px] shadow-lg shadow-zinc-900/20" disabled={!!uploading} onClick={addDocument}>
            <Camera className="h-[18px] w-[18px]" aria-hidden /> Juntar documento
          </Button>
        </div>
      )}

      {/* --------------------------------------------------------- dialogs */}
      <AreaDialog open={choosingArea} year={year} areas={areas} missing={showMissing ? missingHere.length : 0} onClose={() => setChoosingArea(false)} onPick={pickFilesFor}
        onCapture={onCapture && (() => { setChoosingArea(false); onCapture(); })} />
      <DocumentPreview
        docs={ordered.map(toPreview)}
        index={previewIndex}
        onIndex={setPreviewIndex}
        onClose={() => setPreviewIndex(null)}
        onOpenMovement={doc => { setPreviewIndex(null); if (doc.movement) onOpenMovement(doc.movement.id, doc.movement.period); }}
      />

      <LinkDialog
        api={api}
        file={linking}
        onClose={() => setLinking(null)}
        onLink={async movement => {
          if (!linking) return;
          const ok = await act(
            () => api(`/api/admin/contabilidade/ficheiros/${linking.id}/ligacoes`, json('POST', { type: 'bank_transaction', targetId: movement.id })),
            `Ligado ao pagamento de ${formatDay(movement.date)} (${formatEur(movement.amount)})`, 'Não foi possível ligar',
          );
          if (ok) setLinking(null);
        }}
        onUnlink={async link => {
          if (!linking) return;
          const ok = await act(
            () => api(`/api/admin/contabilidade/ficheiros/${linking.id}/ligacoes`, json('DELETE', { type: link.type, targetId: link.targetId })),
            'Ligação removida', 'Não foi possível desligar',
          );
          if (ok) setLinking(prev => prev && { ...prev, links: prev.links.filter(item => !(item.type === link.type && item.targetId === link.targetId)) });
        }}
      />

      <MoveDialog
        target={moving}
        folders={folders}
        childrenOf={childrenOf}
        onClose={() => setMoving(null)}
        onPick={async folderId => {
          if (!moving) return;
          const name = folderId ? byId.get(folderId)?.name : 'Sem pasta';
          const ok = moving.file
            ? await act(() => api(`/api/admin/contabilidade/ficheiros/${moving.file!.id}`, json('PATCH', { folderId })), `Movido para ${name}`, 'Não foi possível mover')
            : await act(() => api(`/api/admin/contabilidade/pastas/${moving.folder!.id}`, json('PATCH', { parentId: folderId })), `Pasta movida para ${name}`, 'Não foi possível mover a pasta');
          if (ok) setMoving(null);
        }}
      />

      <NameDialog
        state={naming}
        parentName={naming?.mode === 'create' && naming.parentId ? byId.get(naming.parentId)?.name || null : null}
        onClose={() => setNaming(null)}
        onSave={async name => {
          if (!naming) return;
          let ok = false;
          if (naming.mode === 'create') {
            try {
              const result = await api('/api/admin/contabilidade/pastas', json('POST', { name, parentId: naming.parentId })) as { id: string };
              toast({ title: `Pasta ${name} criada` });
              refresh();
              go({ kind: 'folder', id: result.id });
              ok = true;
            } catch (error) {
              toast({ tone: 'error', title: 'Não foi possível criar a pasta', description: errorText(error, 'Tente de novo.') });
            }
          } else if (naming.mode === 'rename') {
            ok = await act(() => api(`/api/admin/contabilidade/pastas/${naming.folder.id}`, json('PATCH', { name })), 'Nome mudado', 'Não foi possível mudar o nome');
          } else {
            ok = await act(() => api(`/api/admin/contabilidade/ficheiros/${naming.file.id}`, json('PATCH', { fileName: name })), 'Nome mudado', 'Não foi possível mudar o nome');
          }
          if (ok) setNaming(null);
        }}
      />

      <KindDialog
        file={kindFor}
        onClose={() => setKindFor(null)}
        onPick={async kind => {
          if (!kindFor) return;
          const ok = await act(() => api(`/api/admin/contabilidade/ficheiros/${kindFor.id}`, json('PATCH', { kind })), `Agora é ${DOCUMENT_KIND_LABELS[kind].toLowerCase()}`, 'Não foi possível mudar o tipo');
          if (ok) setKindFor(null);
        }}
      />

      <ConfirmDialog
        open={!!deleting}
        title={deleting?.file ? `Apagar ${deleting.file.fileName}?` : `Apagar a pasta ${deleting?.folder?.name}?`}
        text={deleting?.file
          ? deleting.file.links.length
            ? 'O ficheiro deixa de existir e sai dos movimentos a que está ligado. Não é possível desfazer.'
            : 'O ficheiro deixa de existir. Não é possível desfazer.'
          : 'Só é possível apagar pastas vazias. Os ficheiros nunca são apagados com a pasta.'}
        confirm="Apagar"
        onClose={() => setDeleting(null)}
        onConfirm={async () => {
          if (!deleting) return;
          const ok = deleting.file
            ? await act(() => api(`/api/admin/contabilidade/ficheiros/${deleting.file!.id}`, { method: 'DELETE' }), 'Ficheiro apagado', 'Não foi possível apagar')
            : await act(() => api(`/api/admin/contabilidade/pastas/${deleting.folder!.id}`, { method: 'DELETE' }), 'Pasta apagada', 'Não foi possível apagar a pasta');
          if (ok) {
            if (deleting.folder) go(deleting.folder.parentId ? { kind: 'folder', id: deleting.folder.parentId } : { kind: 'home' });
            setDeleting(null);
          }
        }}
      />
    </div>
  );
}

const areaOrder = (folder: FolderRow) => (folder.area ? AREAS.findIndex(area => area.code === folder.area) : AREAS.length);
const isLocked = (file: FileRow, byId: Map<string, FolderRow>) => !!file.folderId && !!byId.get(file.folderId)?.locked;

function Heading({ children, count }: { children: ReactNode; count?: number }) {
  return <h3 className="mb-2 flex items-center gap-2 px-1 text-[14.5px] font-semibold tracking-[-0.01em] text-zinc-900">{children}{count !== undefined && <span className="font-medium tabular-nums text-zinc-500">{count}</span>}</h3>;
}

function Need({ tone, title, text, onClick }: { tone: 'orange' | 'green'; title: string; text: string; onClick?: () => void }) {
  const orange = tone === 'orange';
  const body = (
    <>
      <span className={cx('flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white', orange ? 'bg-orange-600' : 'bg-emerald-600')} aria-hidden>
        {orange ? <CircleAlert className="h-5 w-5" /> : <Check className="h-5 w-5" strokeWidth={2.75} />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-semibold tracking-[-0.01em]">{title}</span>
        <span className="block text-[13.5px] opacity-85">{text}</span>
      </span>
      {onClick && <ChevronRight className="h-5 w-5 shrink-0" aria-hidden />}
    </>
  );
  const look = cx('flex min-h-16 w-full items-center gap-3.5 rounded-[20px] px-4 py-3 text-left', orange ? 'bg-orange-100/80 text-orange-950' : 'bg-emerald-100/70 text-emerald-950');
  return onClick
    ? <button type="button" onClick={onClick} className={cx(look, 'outline-none transition-[background-color,transform] hover:bg-orange-100 active:scale-[0.99] focus-visible:ring-[3px] focus-visible:ring-orange-500/40')}>{body}</button>
    : <div className={look}>{body}</div>;
}

/** A list on the phone, a grid on the computer: same pieces, same order every year. */
function FolderGrid({ folders, totals, onOpen }: { folders: FolderRow[]; totals: (id: string) => { files: number; link: number; archive: number }; onOpen: (id: string) => void }) {
  return (
    <ul className="grid max-sm:overflow-hidden max-sm:rounded-[22px] max-sm:border max-sm:border-zinc-900/[0.07] max-sm:bg-white/85 max-sm:shadow-sm sm:grid-cols-2 sm:gap-3 lg:grid-cols-4">
      {folders.map(folder => {
        const Icon = folder.area ? AREA_ICONS[folder.area] : Folder;
        const count = totals(folder.id);
        return (
          <li key={folder.id} className="border-b border-zinc-900/[0.06] last:border-0 sm:border-0">
            <button type="button" onClick={() => onOpen(folder.id)}
              className="flex min-h-[60px] w-full items-center gap-3.5 px-4 py-2.5 text-left outline-none transition-colors hover:bg-zinc-900/[0.025] focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-zinc-900/15 sm:h-full sm:flex-col sm:items-start sm:gap-3 sm:rounded-[22px] sm:border sm:border-zinc-900/[0.07] sm:bg-white/80 sm:p-4 sm:shadow-sm sm:hover:bg-white">
              <span className="lg-icon flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-zinc-700"><Icon className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden /></span>
              <span className="min-w-0 flex-1 sm:w-full">
                <span className="block text-[15px] font-medium leading-snug tracking-[-0.01em] text-zinc-900">{folder.name}</span>
                <span className="block text-[13px] text-zinc-500">{filesLabel(count.files)}</span>
              </span>
              {count.link > 0 && <span className={cx(BADGE, 'shrink-0 bg-orange-500/10 text-orange-800')}>{count.link} por ligar</span>}
              <ChevronRight className="h-4 w-4 shrink-0 text-zinc-400 sm:hidden" aria-hidden />
            </button>
          </li>
        );
      })}
    </ul>
  );
}
