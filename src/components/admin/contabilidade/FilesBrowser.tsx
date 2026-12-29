"use client";

import { Menu, MenuButton, MenuItems } from '@headlessui/react';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Clock3, Folder, FolderInput, FolderOutput, Inbox, Link2, ReceiptText, LoaderCircle, MoreHorizontal, Pencil, Trash2 } from 'lucide-react';

import { AREAS } from '../../../lib/ledger/areas';
import { DOCUMENT_KIND_LABELS } from '../../../lib/ledger/document-rules';
import { descendantIds } from '../../../lib/ledger/files-rules';
import { formatDay, formatEur, formatPeriod } from '../../../lib/ledger/format';
import SelectField from '../SelectField';
import DocumentPreview from './DocumentPreview';
import AddDialog from './files/AddDialog';
import FileItem from './files/FileItem';
import { ConfirmDialog, KindDialog, LinkDialog, MenuAction, MoveDialog, NameDialog } from './files/FileDialogs';
import GroupBar from './files/GroupBar';
import NavItem from './files/NavItem';
import NewFolder from './files/NewFolder';
import TrashView from './files/TrashView';
import { AREA_ICONS } from './files/areas-ui';
import { byMonth, countOf, errorText, json, pathFrom, toPreview, type FileRow, type FilesApi, type FolderRow, type Tree } from './files/shared';
import { useGroupActions } from './files/useGroupActions';
import { usePicked } from './files/usePicked';
import { useToast } from './Toasts';
import type { LedgerMovement } from './types';
import { adminFetch } from './useLedger';
import { Button, Card, EmptyState, effectiveCategory, movementTitle } from './ui';
import { categoryLabel } from '../../../lib/ledger/categories';

/** Where the admin is looking. Home is the latest files of the year. */
type Shortcut = 'home' | 'missing' | 'unlinked' | 'unfiled' | 'trash';
type Place = { kind: 'home' } | { kind: 'missing' } | { kind: 'unlinked' } | { kind: 'unfiled' } | { kind: 'trash' } | { kind: 'folder'; id: string };

const SHORTCUTS: Shortcut[] = ['home', 'missing', 'unlinked', 'unfiled', 'trash'];
const isShortcut = (value: string): value is Shortcut => (SHORTCUTS as string[]).includes(value);
const toPlace = (value: string | null): Place => (!value ? { kind: 'home' } : isShortcut(value) ? { kind: value } : { kind: 'folder', id: value });
const fromPlace = (place: Place) => (place.kind === 'folder' ? place.id : place.kind === 'home' ? null : place.kind);

const LOADING = 'flex items-center gap-2 py-6 text-zinc-500';

/**
 * The accounting documents: at the left a year and its 8 fixed areas, at the
 * right the files of the one picked, by month. Every file has one state.
 */
export default function FilesBrowser({ missing, period, periods, onPeriod, query, onQuery, place: address, onPlace, adding = false, onAdded, switcher, onOpenMovement, onCapture, onChanged, viewOnly = false, api = adminFetch, example = false }: {
  /** Expenses of the loaded month still without a document. */
  missing: LedgerMovement[];
  period: string | null;
  periods: string[];
  onPeriod: (period: string) => void;
  /** The folder or shortcut in the address of the page. Without `onPlace` it is only remembered here. */
  place?: string | null;
  onPlace?: (place: string | null) => void;
  /** What is being searched, typed at the top of the page. */
  query: string;
  onQuery: (query: string) => void;
  /** "Juntar documentos" was pressed at the top of the page. */
  adding?: boolean;
  onAdded?: () => void;
  /** Folders or months. */
  switcher?: ReactNode;
  onOpenMovement: (movementId: string, period: string) => void;
  /** Photographs the missing invoices one by one. */
  onCapture?: () => void;
  /** Files were added, deleted or linked: what is missing may have changed. */
  onChanged?: () => void;
  /** The accountant: opens and downloads, changes nothing. */
  viewOnly?: boolean;
  api?: FilesApi;
  /** Invented files: there is nothing to open. */
  example?: boolean;
}) {
  const [tree, setTree] = useState<Tree | null>(null);
  const [treeError, setTreeError] = useState<string | null>(null);
  const [pickedYear, setPickedYear] = useState<number | null>(null);
  const [kept, setKept] = useState<string | null>(null);
  const [loaded, setLoaded] = useState<{ url: string; files: FileRow[] } | null>(null);
  const [filesError, setFilesError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const [dragging, setDragging] = useState(false);
  /** The window to add documents: where, and what was dropped. */
  const [addingTo, setAddingTo] = useState<{ folderId: string | null; files: File[] | null } | null>(null);
  const [previewIndex, setPreviewIndex] = useState<number | null>(null);
  const [linking, setLinking] = useState<FileRow | null>(null);
  const [moving, setMoving] = useState<{ files?: FileRow[]; folder?: FolderRow } | null>(null);
  const [naming, setNaming] = useState<{ mode: 'rename'; folder: FolderRow } | { mode: 'file'; file: FileRow } | null>(null);
  const [kindFor, setKindFor] = useState<FileRow | null>(null);
  const [deleting, setDeleting] = useState<{ files?: FileRow[]; folder?: FolderRow } | null>(null);
  const toast = useToast();

  const refresh = useCallback(() => setReload(value => value + 1), []);
  const changed = useCallback(() => { refresh(); onChanged?.(); }, [refresh, onChanged]);
  const group = useGroupActions(api, changed);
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
  const setPlace = (next: Place) => (onPlace || setKept)(fromPlace(next));
  const wanted = (onPlace ? address : kept) || null;
  const place = useMemo<Place>(() => {
    const next = toPlace(wanted);
    // An address kept from a folder that no longer exists.
    return next.kind === 'folder' && tree && !byId.has(next.id) ? { kind: 'home' } : next;
  }, [wanted, tree, byId]);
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

  const trail = useMemo(() => {
    const result: FolderRow[] = [];
    let cursor = place.kind === 'folder' ? byId.get(place.id) : undefined;
    while (cursor && result.length < 25) { result.unshift(cursor); cursor = cursor.parentId ? byId.get(cursor.parentId) : undefined; }
    return result;
  }, [place, byId]);
  const years = useMemo(() => folders.filter(folder => folder.year && !folder.area).sort((a, b) => a.year! - b.year!), [folders]);
  const monthYear = Number((period || '').slice(0, 4));
  const yearFolder = years.find(folder => folder.id === trail[0]?.id) || years.find(folder => folder.year === pickedYear) || years.find(folder => folder.year === monthYear) || years[years.length - 1] || null;
  const year = yearFolder?.year ?? null;
  // Before the years exist in the database, home shows the folders as they are.
  const loose = useMemo(() => {
    const top = childrenOf(null).filter(folder => !folder.year);
    return !years.length && top.length === 1 ? childrenOf(top[0].id) : top;
  }, [childrenOf, years.length]);
  const areas = yearFolder ? childrenOf(yearFolder.id) : loose;

  const current = trail[trail.length - 1] || null;
  const locked = !!(current || yearFolder)?.locked;
  const canEdit = !viewOnly && !locked;

  const inTrash = place.kind === 'trash';
  const search = query.trim();
  // In the trash, what is typed filters the trash.
  const searching = search.length >= 2 && !inTrash;
  const base = '/api/admin/contabilidade/ficheiros?view=';
  const filesUrl = searching ? `${base}search&q=${encodeURIComponent(search)}`
    : place.kind === 'folder' ? `${base}area&folderId=${place.id}`
      : inTrash || place.kind === 'missing' ? null : place.kind !== 'home' ? `${base}${place.kind}`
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
  // A closed year is only to look at, also in a search that mixes years.
  const editable = useMemo(() => (viewOnly ? [] : ordered.filter(file => !isLocked(file, byId))), [viewOnly, ordered, byId]);
  const editableIds = useMemo(() => editable.map(file => file.id), [editable]);
  const picked = usePicked(filesUrl, editableIds);
  const pickedFiles = editable.filter(file => picked.ids.has(file.id));

  const go = (next: Place) => {
    setPlace(next);
    onQuery('');
    setPreviewIndex(null);
    const folder = next.kind === 'folder' ? byId.get(next.id) : null;
    let top = folder;
    while (top?.parentId) top = byId.get(top.parentId);
    if (top?.year) setPickedYear(top.year);
  };

  // -------------------------------------------------------------------------
  // Actions
  // -------------------------------------------------------------------------

  /** Opens the window to add, on this folder when it can take files. */
  const openAdd = useCallback((folder: FolderRow | null, files: File[] | null) => setAddingTo({ folderId: folder && !folder.locked && !(folder.year && !folder.area) ? folder.id : null, files }), []);

  useEffect(() => {
    if (!adding || !ready) return;
    if (locked) toast({ tone: 'info', title: `${year} está fechado`, description: 'Escolhe outro ano ou reabre um mês, com o motivo.' });
    else openAdd(current, null);
    onAdded?.();
  }, [adding, ready, locked, year, current, openAdd, onAdded, toast]);

  const act = async (work: () => Promise<unknown>, success: string, fallback: string) => {
    try {
      await work();
      toast({ title: success });
      changed();
      return true;
    } catch (error) {
      toast({ tone: 'error', title: fallback, description: errorText(error, 'Tenta de novo.') });
      return false;
    }
  };

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------

  if (treeError) return <EmptyState title="Não foi possível ler as pastas" action={<Button onClick={refresh}>Tentar de novo</Button>}>{treeError}</EmptyState>;
  if (!tree) return <p className={LOADING}><LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> A ler as pastas</p>;
  if (!tree.ready) return <EmptyState title="As pastas ainda não estão ativas">Até lá, os documentos continuam por mês.</EmptyState>;

  const missingHere = missing.filter(movement => movement.period === period);
  const inMissing = place.kind === 'missing' && !searching;
  const month = period ? formatPeriod(period).split(' ')[0].toLowerCase() : 'este mês';
  const title = searching ? `Resultados para «${search}»`
    : home ? 'Últimos documentos'
      : inMissing ? 'Falta a fatura' : place.kind === 'unlinked' ? 'Sem pagamento' : inTrash ? 'Lixo' : place.kind === 'unfiled' ? 'Sem pasta' : current?.name || 'Pasta';

  /** The areas in order, with what is inside them. */
  const lines: { folder: FolderRow; depth: number }[] = [];
  const walk = (list: FolderRow[], depth: number) => list.forEach(folder => { lines.push({ folder, depth }); walk(childrenOf(folder.id), depth + 1); });
  walk(areas, 0);
  const others: { folder: FolderRow; depth: number }[] = [];
  if (years.length) { const main = lines.splice(0); walk(loose, 0); others.push(...lines.splice(0)); lines.push(...main); }
  // The list at the left opens only the branch being looked at; the phone's select has them all.
  const openIds = new Set(trail.map(folder => folder.id));
  const inSight = ({ folder, depth }: { folder: FolderRow; depth: number }) => depth === 0 || openIds.has(folder.parentId || '');
  const shortcut = (kind: Shortcut) => !searching && place.kind === kind;

  const folderLine = ({ folder, depth }: { folder: FolderRow; depth: number }) => {
    const Icon = folder.area ? AREA_ICONS[folder.area] : Folder;
    return (
      <NavItem
        key={folder.id} depth={depth} count={totals(folder.id).files} active={!searching && current?.id === folder.id} onClick={() => go({ kind: 'folder', id: folder.id })}
        icon={depth === 0 ? <Icon className="h-[18px] w-[18px]" strokeWidth={1.7} /> : undefined}
        onDropFiles={viewOnly || folder.locked ? undefined : dropped => { setDragging(false); openAdd(folder, [...dropped]); }}
      >
        {folder.name}
      </NavItem>
    );
  };
  const createFolder = async (name: string, parentId: string | null) => {
    try {
      const result = await api('/api/admin/contabilidade/pastas', json('POST', { name, parentId })) as { id: string };
      refresh();
      // Leaves time for the tick on the button before the new folder opens.
      window.setTimeout(() => go({ kind: 'folder', id: result.id }), 650);
      return null;
    } catch (error) {
      return errorText(error, 'Não foi possível criar a pasta.');
    }
  };
  const newFolder = !viewOnly && !yearFolder?.locked && (
    <NewFolder parents={[...lines, ...others].filter(({ folder }) => !folder.locked)} defaultParent={current && !current.locked ? current.id : null} allowTop={!years.length} onCreate={createFolder} />
  );
  const yearSelect = (id: string) => years.length > 1 && (
    <SelectField key={id} aria-label="Ano" value={String(year)} onChange={event => { setPickedYear(Number(event.target.value)); setPlace({ kind: 'home' }); onQuery(''); }} block className="font-semibold!">
      {years.map(folder => <option key={folder.id} value={String(folder.year)}>{folder.year}{folder.locked ? ', fechado' : ''}</option>)}
    </SelectField>
  );
  // Until the trash exists in the database there is nothing to show.
  const showTrash = !viewOnly && tree.trashed !== null;

  return (
    <div
      className="grid gap-x-12 gap-y-5 lg:grid-cols-[264px_minmax(0,1fr)]"
      onDragOver={event => { if (canEdit && event.dataTransfer.types.includes('Files')) { event.preventDefault(); setDragging(true); } }}
      onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false); }}
      onDrop={event => { if (!canEdit) return; event.preventDefault(); setDragging(false); if (event.dataTransfer.files.length) openAdd(current, [...event.dataTransfer.files]); }}
    >
      <nav className="hidden h-fit lg:block" aria-label="Pastas">
        {switcher && <div className="mb-3">{switcher}</div>}
        {years.length > 1 && <div className="mb-3">{yearSelect('nav')}</div>}
        <NavItem active={shortcut('home')} onClick={() => go({ kind: 'home' })} icon={<Clock3 className="h-[18px] w-[18px]" strokeWidth={1.7} />}>Últimos documentos</NavItem>
        <NavItem active={shortcut('missing')} count={missingHere.length} attention onClick={() => go({ kind: 'missing' })} icon={<ReceiptText className="h-[18px] w-[18px]" strokeWidth={1.7} />}>Falta a fatura</NavItem>
        <NavItem active={shortcut('unlinked')} count={tree.unlinked} attention onClick={() => go({ kind: 'unlinked' })} icon={<Link2 className="h-[18px] w-[18px]" strokeWidth={1.7} />}>Sem pagamento</NavItem>
        {!viewOnly && tree.unfiled > 0 && <NavItem active={shortcut('unfiled')} count={tree.unfiled} onClick={() => go({ kind: 'unfiled' })} icon={<Inbox className="h-[18px] w-[18px]" strokeWidth={1.7} />}>Sem pasta</NavItem>}
        <hr className="my-2 border-zinc-200/70" />
        {lines.filter(inSight).map(folderLine)}
        {others.length > 0 && <p className="px-3 pb-1 pt-4 text-sm text-zinc-500">Outras pastas</p>}
        {others.filter(inSight).map(folderLine)}
        {newFolder}
        {showTrash && <NavItem active={shortcut('trash')} count={tree.trashed || undefined} onClick={() => go({ kind: 'trash' })} icon={<Trash2 className="h-[18px] w-[18px]" strokeWidth={1.7} />}>Lixo</NavItem>}
      </nav>

      <div className="space-y-2 lg:hidden">
        {switcher}
        <div className="flex gap-2">
          {years.length > 1 && <div className="w-32 shrink-0">{yearSelect('phone')}</div>}
          <div className="min-w-0 flex-1">
            <SelectField
              aria-label="Pasta" block className="font-semibold!" value={place.kind === 'folder' ? place.id : place.kind}
              onChange={event => go(toPlace(event.target.value))}
            >
              <option value="home">Últimos documentos</option>
              <option value="missing">Falta a fatura ({missingHere.length})</option>
              <option value="unlinked">Sem pagamento ({tree.unlinked})</option>
              {!viewOnly && tree.unfiled > 0 && <option value="unfiled">Sem pasta ({tree.unfiled})</option>}
              {[...lines, ...others].map(({ folder, depth }) => <option key={folder.id} value={folder.id}>{'\u00a0\u00a0\u00a0'.repeat(depth)}{folder.name} ({totals(folder.id).files})</option>)}
              {showTrash && <option value="trash">Lixo ({tree.trashed})</option>}
            </SelectField>
          </div>
        </div>
        {newFolder}
      </div>

      <div className="min-w-0">
        <header className="flex min-h-11 items-center justify-between gap-3">
          <h2 className="min-w-0 break-words text-xl font-bold tracking-[-0.02em] text-zinc-900">
            {title}
            {!home && !!list?.length && <span className="ml-2 font-medium text-zinc-500">{list.length}</span>}
          </h2>
          <div className="flex shrink-0 items-center">
          {inMissing && periods.length > 1 && (
            <SelectField aria-label="Mês" value={period || ''} onChange={event => onPeriod(event.target.value)} className="font-semibold!">
              {periods.map(item => <option key={item} value={item}>{formatPeriod(item)}</option>)}
            </SelectField>
          )}
          {editable.length > 1 && <Button variant="ghost" className="px-3!" onClick={picked.picking ? picked.clear : picked.start}>{picked.picking ? 'Cancelar' : 'Selecionar'}</Button>}
          {current && canEdit && !searching && !current.year && (
            <Menu as="div" className="relative">
              <MenuButton className="flex h-11 w-11 items-center justify-center rounded-[10px] text-zinc-500 outline-none hover:bg-zinc-50 hover:text-zinc-900 focus-visible:ring-2 focus-visible:ring-brand" aria-label="Opções da pasta">
                <MoreHorizontal className="h-5 w-5" aria-hidden />
              </MenuButton>
              <MenuItems anchor="bottom end" className="lg-float z-40 mt-1 w-60 rounded-[12px] p-1.5 outline-none">
                <MenuAction icon={<Pencil className="h-4 w-4" />} onClick={() => setNaming({ mode: 'rename', folder: current })}>Mudar o nome</MenuAction>
                <MenuAction icon={<FolderInput className="h-4 w-4" />} onClick={() => setMoving({ folder: current })}>Mudar de área</MenuAction>
                <MenuAction icon={<Trash2 className="h-4 w-4" />} danger onClick={() => setDeleting({ folder: current })}>Apagar pasta</MenuAction>
              </MenuItems>
            </Menu>
          )}
          </div>
        </header>

        {locked && !searching && !inTrash && <p className="mt-1 text-zinc-500">{year} está fechado: podes ver e descarregar.{!viewOnly && ' Para alterar, reabre um mês e escreve o motivo.'}</p>}
        {inMissing && <p className="text-zinc-500">Despesas de {month} à espera do PDF ou de uma fotografia.</p>}
        {place.kind === 'unlinked' && !searching && <p className="text-zinc-500">Documentos guardados que ainda não estão ligados a um pagamento.</p>}
        {dragging && <p className="mt-4 rounded-[12px] border-2 border-dashed border-zinc-300 p-6 text-center text-zinc-600">Larga para guardar em <strong className="text-zinc-900">{current?.name || 'uma área à escolha'}</strong></p>}

        <div className="mt-4 flex flex-col gap-8">
          {inMissing ? (missingHere.length === 0 ? <EmptyState title={`Não falta nenhuma fatura em ${month}`} /> : (
            <div>
              {onCapture && missingHere.length > 1 && <Button className="mb-4" onClick={onCapture}>Fotografar uma a uma</Button>}
              <Card>
                <ul>
                  {missingHere.map(movement => (
                    <li key={movement.id} className="flex items-center gap-3.5 border-b border-zinc-200/70 py-2.5 last:border-0">
                      <button type="button" onClick={() => onOpenMovement(movement.id, movement.period)} className="flex min-h-11 min-w-0 flex-1 items-center gap-3.5 rounded-[10px] text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand">
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-semibold text-zinc-900">{movementTitle(movement)}</span>
                          <span className="block truncate text-sm text-zinc-500">{[formatDay(movement.bookingDate), movement.description, categoryLabel(effectiveCategory(movement))].filter(Boolean).join(', ')}</span>
                        </span>
                        <span className="shrink-0 font-semibold text-zinc-900">{formatEur(Math.abs(movement.amount))}</span>
                      </button>
                      {!viewOnly && <Button variant="outline" onClick={() => onOpenMovement(movement.id, movement.period)} aria-label={`Juntar a fatura de ${movementTitle(movement)}`}>Juntar</Button>}
                    </li>
                  ))}
                </ul>
              </Card>
            </div>
          )) : inTrash ? <div><TrashView api={api} reload={reload} query={search} actions={group} /></div>
            : !filesUrl ? <EmptyState title="Escolhe uma pasta" />
            : filesError ? <EmptyState title="Não foi possível ler os ficheiros" action={<Button onClick={refresh}>Tentar de novo</Button>}>{filesError}</EmptyState>
              : !list ? <p className={LOADING}><LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> A ler os ficheiros</p>
                : !list.length ? (
                  <EmptyState title={searching ? 'Nada corresponde ao que procuras' : place.kind === 'unlinked' ? 'Todos têm pagamento' : 'Ainda vazia'}>
                    {searching ? 'Procura pelo nome do ficheiro, do fornecedor ou pelo número da fatura.'
                      : place.kind === 'folder' && canEdit ? 'Arrasta ficheiros para aqui. Os que juntares a pagamentos desta área também aparecem.' : null}
                  </EmptyState>
                ) : groups.map(group => (
                  <section key={group.period || 'none'}>
                    {!home && <h3 className="mb-2 font-semibold text-zinc-900">{group.period ? formatPeriod(group.period) : 'Sem data no nome'} <span className="font-medium text-zinc-500">{group.files.length}</span></h3>}
                    <Card>
                      <ul>
                        {group.files.map(file => (
                          <FileItem
                            key={file.id}
                            file={file}
                            path={pathFrom(file, place.kind === 'folder' && !searching && file.folderPath[0] === trail[0]?.name ? trail.length : null)}
                            onPreview={() => (example ? toast({ tone: 'info', title: 'Exemplo', description: 'Este ficheiro é inventado, não há nada para abrir.' }) : setPreviewIndex(ordered.indexOf(file)))}
                            onOpenMovement={movement => onOpenMovement(movement.id, movement.period)}
                            actions={viewOnly || isLocked(file, byId) ? undefined : {
                              onLink: () => setLinking(file), onMove: () => setMoving({ files: [file] }), onRename: () => setNaming({ mode: 'file', file }),
                              onKind: () => setKindFor(file), onDelete: () => setDeleting({ files: [file] }),
                            }}
                            pick={viewOnly || isLocked(file, byId) ? undefined : { picked: picked.ids.has(file.id), picking: picked.picking, onPick: range => picked.toggle(file.id, range) }}
                          />
                        ))}
                      </ul>
                    </Card>
                  </section>
                ))}
        </div>
        {picked.picking && (
          <GroupBar count={pickedFiles.length} total={editable.length} onAll={picked.all} onClear={picked.clear}>
            <Button className="px-3! sm:px-4!" disabled={!pickedFiles.length} onClick={() => setMoving({ files: pickedFiles })}><FolderOutput className="h-4 w-4 max-sm:hidden" aria-hidden /> Mover</Button>
            <Button className="px-3! sm:px-4!" disabled={!pickedFiles.length} onClick={() => setDeleting({ files: pickedFiles })}><Trash2 className="h-4 w-4 max-sm:hidden" aria-hidden /> Apagar</Button>
          </GroupBar>
        )}
      </div>

      {/* --------------------------------------------------------- dialogs */}
      <AddDialog
        open={!!addingTo} dropped={addingTo?.files || null} folderId={addingTo?.folderId || null}
        folders={[...lines, ...others].filter(({ folder }) => !folder.locked)} areaByPayment={years.length > 0}
        missing={missingHere.length} api={api} onClose={() => setAddingTo(null)}
        onCapture={onCapture && (() => { setAddingTo(null); onCapture(); })}
        onAdded={({ ids, folderId, leftOut, notLinked }) => {
          setAddingTo(null);
          changed();
          // Where they went; without a folder each one is in the area of its payment.
          go(folderId ? { kind: 'folder', id: folderId } : { kind: 'home' });
          toast({
            title: ids.length === 1 ? 'Documento guardado' : `${ids.length} documentos guardados`,
            description: notLinked || (leftOut ? (leftOut === 1 ? 'Um ficou de fora.' : `${leftOut} ficaram de fora.`) : folderId ? `Em ${byId.get(folderId)?.name}.` : undefined),
            action: { label: 'Desfazer', onClick: () => void group.trash(ids) },
          });
        }}
      />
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
          if (moving.files) {
            const moved = await group.move(moving.files, folderId, name || 'Sem pasta');
            if (moved.length) { setMoving(null); picked.clear(); }
            return;
          }
          const ok = await act(() => api(`/api/admin/contabilidade/pastas/${moving.folder!.id}`, json('PATCH', { parentId: folderId })), `Pasta movida para ${name}`, 'Não foi possível mover a pasta');
          if (ok) setMoving(null);
        }}
      />

      <NameDialog
        state={naming}
        onClose={() => setNaming(null)}
        onSave={async name => {
          if (!naming) return;
          let ok = false;
          if (naming.mode === 'rename') {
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
        title={deleting?.files ? `Apagar ${deleting.files.length === 1 ? deleting.files[0].fileName : countOf(deleting.files.length)}?` : `Apagar a pasta ${deleting?.folder?.name}?`}
        text={deleting?.files ? trashText(deleting.files) : 'Só é possível apagar pastas vazias. Os ficheiros nunca são apagados com a pasta.'}
        confirm="Apagar"
        onClose={() => setDeleting(null)}
        onConfirm={async () => {
          if (!deleting) return;
          if (deleting.files) {
            const gone = await group.trash(deleting.files.map(file => file.id));
            if (gone.length) picked.clear();
            setDeleting(null);
            return;
          }
          const ok = await act(() => api(`/api/admin/contabilidade/pastas/${deleting.folder!.id}`, { method: 'DELETE' }), 'Pasta apagada', 'Não foi possível apagar a pasta');
          if (ok) {
            go(deleting.folder?.parentId ? { kind: 'folder', id: deleting.folder.parentId } : { kind: 'home' });
            setDeleting(null);
          }
        }}
      />
    </div>
  );
}

const areaOrder = (folder: FolderRow) => (folder.area ? AREAS.findIndex(area => area.code === folder.area) : AREAS.length);
const isLocked = (file: FileRow, byId: Map<string, FolderRow>) => !!file.folderId && !!byId.get(file.folderId)?.locked;

/** What happens to the payments, before saying yes. */
function trashText(files: FileRow[]): string {
  const payments = new Set(files.flatMap(file => file.links.flatMap(link => (link.movement ? [link.movement.id] : [])))).size;
  const kept = files.length === 1 ? 'Fica 30 dias no lixo e podes repô-lo.' : 'Ficam 30 dias no lixo e podes repô-los.';
  if (!payments) return kept;
  return `${kept} ${payments === 1 ? 'O pagamento ligado fica' : `Os ${payments} pagamentos ligados ficam`} sem ${files.length === 1 ? 'este documento' : 'estes documentos'}.`;
}
