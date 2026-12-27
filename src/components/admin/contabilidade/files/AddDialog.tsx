"use client";

import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, ChevronLeft, ChevronRight, FileText, Image as ImageIcon, LoaderCircle, Plus, X } from 'lucide-react';

import { formatDay, formatEur } from '../../../../lib/ledger/format';
import SelectField from '../../SelectField';
import { shrinkPhoto } from '../compress-image';
import { Button, IconButton, Tick, cx } from '../ui';
import { isRepeated, markSame, placeProblem, sha256Of, sizeProblem, willAdd, type AddItem } from './adding';
import { MovementPicker, Sheet } from './FileDialogs';
import { countOf, errorText, isImage, json, sizeLabel, type FilesApi, type FolderRow, type Twin } from './shared';

const AT_ONCE = 3;
const LINK = 'min-h-11 rounded-sm text-left font-semibold! underline-offset-[3px] outline-none hover:underline focus-visible:ring-2 focus-visible:ring-brand disabled:opacity-50';

export type Added = { ids: string[]; folderId: string | null; leftOut: number; notLinked: string | null };

/**
 * Many files in one go: choose them, see which are already here, say where they
 * go and what they pay for, and add. A file that fails never stops the others.
 */
export default function AddDialog({ open, dropped, folderId: startFolder, folders, areaByPayment, missing, api, onClose, onAdded, onCapture }: {
  open: boolean;
  /** Files dropped on the page or on a folder. */
  dropped: File[] | null;
  /** The folder on screen, already picked. */
  folderId: string | null;
  folders: { folder: FolderRow; depth: number }[];
  /** The years exist: a file with a payment finds its own area. */
  areaByPayment: boolean;
  /** Expenses of the month still without a document. */
  missing: number;
  api: FilesApi;
  onClose: () => void;
  onAdded: (added: Added) => void;
  onCapture?: () => void;
}) {
  const [items, setItems] = useState<AddItem[]>([]);
  const [folderId, setFolderId] = useState('');
  const [picking, setPicking] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [over, setOver] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const nextKey = useRef(1);
  /** What went in already, also when the rest has to be tried again. */
  const stored = useRef<{ ids: string[]; notLinked: string | null }>({ ids: [], notLinked: null });

  const patch = useCallback((key: string, change: Partial<AddItem>) => setItems(list => list.map(item => (item.key === key ? { ...item, ...change } : item))), []);

  /** Asks the server which are repeated. Returns false when it could not answer. */
  const askTwins = useCallback(async (wanted: { key: string; sha256: string; sizeBytes: number }[]) => {
    for (let index = 0; index < wanted.length; index += 20) {
      const part = wanted.slice(index, index + 20);
      const { repeated } = await api('/api/admin/contabilidade/ficheiros/repetidos', json('POST', { files: part.map(({ sha256, sizeBytes }) => ({ sha256, sizeBytes })) })) as { repeated: (Twin | null)[] };
      setItems(list => list.map(item => {
        const at = part.findIndex(entry => entry.key === item.key);
        return at < 0 ? item : { ...item, twin: repeated[at], checked: true, status: item.status === 'reading' ? 'ready' : item.status };
      }));
    }
  }, [api]);

  const add = useCallback(async (chosen: File[]) => {
    const fresh = chosen.map((file): AddItem => ({
      key: String(nextKey.current++), name: file.name, file, sha256: null, checked: false, problem: null, twin: null, sameAs: null,
      keep: false, movement: null, status: 'reading', error: null,
    }));
    setItems(list => [...list, ...fresh]);
    const wanted: { key: string; sha256: string; sizeBytes: number }[] = [];
    for (const item of fresh) {
      const file = await shrinkPhoto(item.file);
      const problem = sizeProblem(file.size);
      const sha256 = problem ? null : await sha256Of(file).catch(() => null);
      if (sha256) wanted.push({ key: item.key, sha256, sizeBytes: file.size });
      setItems(list => markSame(list.map(entry => (entry.key === item.key ? { ...entry, file, sha256, problem, status: sha256 ? 'reading' : 'ready' } : entry))));
    }
    // Without an answer the files still go: the server checks again before storing.
    await askTwins(wanted).catch(() => setItems(list => list.map(item => (wanted.some(entry => entry.key === item.key) ? { ...item, status: 'ready' } : item))));
  }, [askTwins]);

  // A new visit starts clean, with whatever was dropped.
  useEffect(() => {
    if (!open) return;
    setItems([]);
    setPicking(null);
    setFolderId(startFolder || '');
    stored.current = { ids: [], notLinked: null };
    if (dropped?.length) void add(dropped);
    // Only when the window opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const going = items.filter(willAdd);
  const reading = items.some(item => item.status === 'reading');
  const failed = going.filter(item => item.status === 'failed').length;
  const done = items.filter(item => item.status === 'done').length;
  const noPlace = placeProblem(items, folderId);
  const current = items.find(item => item.key === picking) || null;

  const close = () => {
    if (saving) return;
    // Some went in and the rest was given up on: the list still has to show them.
    if (stored.current.ids.length) finish(items.filter(item => item.status !== 'done').length);
    else onClose();
  };
  const finish = (leftOut: number) => onAdded({ ids: stored.current.ids, folderId: folderId || null, leftOut, notLinked: stored.current.notLinked });

  const store = async (item: AddItem): Promise<boolean> => {
    patch(item.key, { status: 'saving', error: null });
    try {
      const form = new FormData();
      form.append('file', item.file, item.file.name);
      form.append('kind', 'fatura');
      if (folderId) form.append('folderId', folderId);
      if (item.movement) form.append('movementId', item.movement.id);
      if (item.keep) form.append('repeated', 'keep');
      const saved = await api('/api/admin/contabilidade/ficheiros', { method: 'POST', body: form }) as { id: string; notLinked?: string };
      stored.current.ids.push(saved.id);
      if (saved.notLinked) stored.current.notLinked = `${item.name}: ${saved.notLinked}`;
      patch(item.key, { status: 'done' });
      return true;
    } catch (error) {
      patch(item.key, { status: 'failed', error: errorText(error, 'Não foi possível guardar.') });
      // Another look: the usual reason is that it is already here.
      if (!item.checked && item.sha256) await askTwins([{ key: item.key, sha256: item.sha256, sizeBytes: item.file.size }]).catch(() => undefined);
      return false;
    }
  };

  const save = async () => {
    setSaving(true);
    const queue = [...going];
    let bad = 0;
    await Promise.all(Array.from({ length: AT_ONCE }, async () => {
      for (let item = queue.shift(); item; item = queue.shift()) if (!(await store(item))) bad += 1;
    }));
    setSaving(false);
    if (!bad) window.setTimeout(() => finish(items.length - done - going.length), 500);
  };

  const drop = (event: React.DragEvent) => {
    event.preventDefault();
    event.stopPropagation();
    setOver(false);
    if (!saving && event.dataTransfer.files.length) void add([...event.dataTransfer.files]);
  };
  const empty = !items.length;

  if (current) {
    return (
      <Sheet open={open} onClose={() => setPicking(null)} wide title="Que pagamento é?" subtitle={current.name}
        footer={(
          <>
            {current.movement && <Button variant="ghost" onClick={() => { patch(current.key, { movement: null }); setPicking(null); }}>Sem pagamento</Button>}
            <Button onClick={() => setPicking(null)}><ChevronLeft className="h-4 w-4" aria-hidden /> Voltar</Button>
          </>
        )}>
        <MovementPicker api={api} linked={current.movement ? new Set([current.movement.id]) : undefined} onPick={movement => { patch(current.key, { movement }); setPicking(null); }} />
      </Sheet>
    );
  }

  return (
    <Sheet
      open={open} onClose={close} wide title="Juntar documentos"
      footer={!empty && (
        <>
          <p className="mr-auto text-zinc-500 max-sm:w-full" aria-live="polite">
            {saving ? `${done} de ${done + going.length} guardados` : reading ? 'A ver se algum já existe' : failed ? `${failed === 1 ? 'Um não ficou guardado' : `${failed} não ficaram guardados`}` : noPlace}
          </p>
          <Button variant="primary" className="max-sm:w-full" disabled={saving || reading || !going.length || !!noPlace} onClick={() => void save()}>
            {saving && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden />}
            {saving ? 'A guardar' : failed ? 'Tentar de novo' : going.length ? `Juntar ${countOf(going.length)}` : 'Nada para juntar'}
          </Button>
        </>
      )}
    >
      <input ref={picker} type="file" multiple accept="application/pdf,image/*" className="hidden" aria-hidden tabIndex={-1}
        onChange={event => { const chosen = [...(event.target.files || [])]; event.target.value = ''; if (chosen.length) void add(chosen); }} />

      {empty ? (
        <>
          <button
            type="button" onClick={() => picker.current?.click()} onDrop={drop}
            onDragOver={event => { event.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
            className={cx('flex min-h-44 w-full flex-col items-center justify-center rounded-[14px] border-2 border-dashed px-6 text-center outline-none transition-colors focus-visible:ring-2 focus-visible:ring-brand', over ? 'border-zinc-900 bg-zinc-50' : 'border-zinc-300 hover:border-zinc-500')}
          >
            <span className="text-lg font-semibold text-zinc-900">Escolher ficheiros</span>
            <span className="mt-1 text-zinc-500"><span className="max-sm:hidden">Ou larga-os aqui. </span>PDF ou fotografia, vários de uma vez.</span>
          </button>
          {onCapture && missing > 0 && (
            <button type="button" onClick={onCapture} className="mt-3 flex min-h-14 w-full items-center gap-3 rounded-[10px] px-4 py-2.5 text-left outline-none ring-1 ring-zinc-200 hover:ring-zinc-400 focus-visible:ring-2 focus-visible:ring-brand">
              <span className="min-w-0 flex-1">
                <span className="block font-semibold text-zinc-900">{missing === 1 ? 'Fotografar a que falta' : `Fotografar as ${missing} em falta`}</span>
                <span className="block text-sm text-zinc-500">Uma a uma. Cada foto fica logo no pagamento certo.</span>
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-zinc-500" aria-hidden />
            </button>
          )}
        </>
      ) : (
        <div onDrop={drop} onDragOver={event => { event.preventDefault(); setOver(true); }} onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(false); }} className={cx('rounded-[12px]', over && 'outline-2 outline-dashed outline-offset-4 outline-zinc-400')}>
          <label className="block">
            <span className="mb-1 block font-medium text-zinc-900">Guardar em</span>
            <SelectField value={folderId} disabled={saving} onChange={event => setFolderId(event.target.value)} block>
              <option value="">{areaByPayment ? 'Automático, na área do pagamento' : 'Sem pasta'}</option>
              {folders.map(({ folder, depth }) => <option key={folder.id} value={folder.id}>{'\u00a0\u00a0\u00a0'.repeat(depth)}{folder.name}</option>)}
            </SelectField>
          </label>
          <ul className="mt-4 border-t border-zinc-200/70">
            {items.map(item => (
              <Row key={item.key} item={item} busy={saving} onPay={() => setPicking(item.key)}
                onKeep={keep => patch(item.key, { keep, status: 'ready', error: null })}
                onRemove={() => setItems(list => markSame(list.filter(entry => entry.key !== item.key)))} />
            ))}
          </ul>
          <button type="button" disabled={saving} onClick={() => picker.current?.click()} className={cx(LINK, 'mt-1 inline-flex items-center gap-2 text-brand-700')}>
            <Plus className="h-[18px] w-[18px]" aria-hidden /> Escolher mais
          </button>
        </div>
      )}
    </Sheet>
  );
}

function Row({ item, busy, onPay, onKeep, onRemove }: { item: AddItem; busy: boolean; onPay: () => void; onKeep: (keep: boolean) => void; onRemove: () => void }) {
  const Icon = isImage({ mimeType: item.file.type }) ? ImageIcon : FileText;
  const out = !!item.problem || (isRepeated(item) && !item.keep);
  const settled = item.status === 'done';
  const where = item.twin ? (item.twin.trashed ? 'Está no lixo' : `Já existe em ${item.twin.path.replace(/^\d{4} \/ /, '')}`) : item.sameAs ? `Igual a ${item.sameAs}, nesta lista` : null;
  return (
    <li className="flex items-start gap-3 border-b border-zinc-200/70 py-2">
      <span className="flex h-11 w-5 shrink-0 items-center justify-center text-zinc-500" aria-hidden>
        {item.status === 'reading' || item.status === 'saving' ? <LoaderCircle className="h-[18px] w-[18px] animate-spin" />
          : settled ? <Tick className="h-5 w-5 text-zinc-900" />
            : item.status === 'failed' || item.problem ? <AlertCircle className="h-5 w-5 text-rose-700" strokeWidth={1.7} />
              : <Icon className={cx('h-5 w-5', out && 'opacity-50')} strokeWidth={1.7} />}
      </span>
      <div className="min-w-0 flex-1 py-0.5 sm:flex sm:items-center sm:gap-4">
        <div className="min-w-0 flex-1">
          <p className={cx('truncate font-semibold', out ? 'text-zinc-500' : 'text-zinc-900')} title={item.name}>{item.name}</p>
          <p className={cx('text-sm', item.problem || item.status === 'failed' ? 'text-rose-700' : 'text-zinc-500')}>
            {item.problem || (item.status === 'failed' && !where ? item.error : where) || sizeLabel(item.file.size)}
          </p>
        </div>
        {!settled && !item.problem && (where ? (
          <button type="button" disabled={busy} onClick={() => onKeep(!item.keep)} className={cx(LINK, 'shrink-0 text-brand-700')}>{item.keep ? 'Deixar de fora' : 'Juntar na mesma'}</button>
        ) : null)}
        {!settled && !out && (
          item.movement ? (
            <button type="button" disabled={busy} onClick={onPay} title="Mudar o pagamento" className={cx(LINK, 'max-w-full shrink-0 truncate text-zinc-900 sm:max-w-56')}>
              {item.movement.who}, {formatEur(Math.abs(item.movement.amount))}<span className="block text-sm font-normal text-zinc-500">{formatDay(item.movement.date)}</span>
            </button>
          ) : <button type="button" disabled={busy || item.status === 'reading'} onClick={onPay} className={cx(LINK, 'shrink-0 text-brand-700')}>Ligar a um pagamento</button>
        )}
      </div>
      {!settled && !busy && (
        <IconButton label={`Tirar ${item.name} da lista`} onClick={onRemove} className="-mr-3"><X className="h-4 w-4" aria-hidden /></IconButton>
      )}
    </li>
  );
}
