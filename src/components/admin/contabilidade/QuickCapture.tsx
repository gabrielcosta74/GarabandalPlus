"use client";

import { Dialog, DialogBackdrop, DialogPanel, DialogTitle } from '@headlessui/react';
import { useMemo, useRef, useState } from 'react';
import { Camera, Check, ChevronRight, FileUp, LoaderCircle, X } from 'lucide-react';

import { type DocumentKind } from '../../../lib/ledger/document-rules';
import { formatDay, formatEur } from '../../../lib/ledger/format';
import { KindPicker, uploadExpenseFiles } from './ExpenseDocumentsField';
import { useToast } from './Toasts';
import type { LedgerMovement } from './types';
import { adminFetch } from './useLedger';
import { Button, movementTitle, Tick } from './ui';

/**
 * One expense at a time, phone in hand: photograph the paper invoice and the
 * next one comes up. Built for the pile of paper on the desk.
 */
export default function QuickCapture({
  open,
  movements,
  onClose,
  onChanged,
}: {
  open: boolean;
  movements: LedgerMovement[];
  onClose: () => void;
  onChanged: () => void;
}) {
  const queue = useMemo(() => movements, [movements]);
  const [done, setDone] = useState<Set<string>>(new Set());
  const [skipped, setSkipped] = useState<Set<string>>(new Set());
  const [kind, setKind] = useState<DocumentKind>('fatura');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const camera = useRef<HTMLInputElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const toast = useToast();

  const current = queue.find(movement => !done.has(movement.id) && !skipped.has(movement.id)) || null;
  const position = current ? queue.indexOf(current) + 1 : queue.length;

  const finish = (movement: LedgerMovement, title: string) => {
    setDone(previous => new Set(previous).add(movement.id));
    setKind('fatura');
    setError(null);
    onChanged();
    toast({ title, description: `${movementTitle(movement)} · ${formatEur(movement.amount)}` });
  };

  const upload = async (files: FileList) => {
    if (!current) return;
    setBusy(true);
    setError(null);
    const { saved, reused, failed } = await uploadExpenseFiles(current.id, files, kind);
    if (saved) {
      finish(current, reused.length === saved ? 'Já existia e ficou ligado' : 'Documento guardado');
      if (failed.length) toast({ tone: 'error', title: failed.length === 1 ? 'Um ficheiro não ficou guardado' : `${failed.length} ficheiros não ficaram guardados`, description: failed.join(' ') });
    } else setError(failed.join(' ') || 'Não foi possível guardar.');
    setBusy(false);
    if (camera.current) camera.current.value = '';
    if (picker.current) picker.current.value = '';
  };

  const paper = async () => {
    if (!current) return;
    setBusy(true);
    setError(null);
    try {
      await adminFetch(`/api/admin/contabilidade/movimentos/${current.id}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'paper_document', value: true }),
      });
      finish(current, 'Marcada como fatura em papel');
    } catch (paperError) {
      setError(paperError instanceof Error ? paperError.message : 'Não foi possível guardar.');
    } finally {
      setBusy(false);
    }
  };

  const close = () => {
    setSkipped(new Set());
    onClose();
  };

  return (
    <Dialog open={open} onClose={close} className="relative z-50">
      <DialogBackdrop transition className="fixed inset-0 bg-[rgb(15_27_51/0.3)] transition-opacity duration-300 data-[closed]:opacity-0" />
      <div className="fixed inset-0 flex items-end justify-center p-0 sm:items-center sm:p-4">
        <DialogPanel transition className="lg-float w-full max-w-md rounded-t-[16px] p-6 transition duration-300 ease-out data-[closed]:translate-y-8 data-[closed]:opacity-0 sm:rounded-[16px]">
          <div className="flex items-center justify-between">
            <DialogTitle className="text-[22px] font-bold leading-tight tracking-[-0.025em] text-zinc-900">Fotografar faturas</DialogTitle>
            <button type="button" onClick={close} className="-mr-2 flex h-11 w-11 items-center justify-center rounded-[10px] text-zinc-500 outline-none hover:bg-zinc-50 hover:text-zinc-900 focus-visible:ring-2 focus-visible:ring-brand" aria-label="Fechar">
              <X className="h-5 w-5" />
            </button>
          </div>

          {current ? (
            <>
              <p className="mt-1 text-sm text-zinc-500">{position} de {queue.length}, {done.size} {done.size === 1 ? 'guardada' : 'guardadas'}</p>
              <div className="mt-4 border-y border-zinc-200/70 py-4">
                <p className="text-2xl font-semibold text-zinc-900">{formatEur(current.amount)}</p>
                <p className="mt-1 font-medium text-zinc-900">{movementTitle(current)}</p>
                <p className="text-sm text-zinc-500">{formatDay(current.bookingDate, true)}, {current.description}</p>
                {current.notes && <p className="mt-2 text-sm text-zinc-600">{current.notes}</p>}
              </div>

              <div className="mt-4"><KindPicker value={kind} onChange={setKind} disabled={busy} /></div>

              <div className="mt-4 grid gap-2">
                <Button variant="primary" size="lg" disabled={busy} onClick={() => camera.current?.click()}>
                  {busy ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> : <Camera className="h-4 w-4" aria-hidden />}
                  Tirar fotografia
                </Button>
                <div className="grid grid-cols-2 gap-2">
                  <Button variant="secondary" disabled={busy} onClick={() => picker.current?.click()}>
                    <FileUp className="h-4 w-4" aria-hidden /> Ficheiro
                  </Button>
                  <Button variant="secondary" disabled={busy} onClick={() => void paper()}>
                    <Check className="h-4 w-4" aria-hidden /> Só em papel
                  </Button>
                </div>
                <Button variant="ghost" disabled={busy} onClick={() => { setSkipped(previous => new Set(previous).add(current.id)); setError(null); }}>
                  Saltar esta <ChevronRight className="h-4 w-4" aria-hidden />
                </Button>
              </div>
              {error && <p className="mt-3 font-medium text-rose-700">{error}</p>}
              <input ref={camera} type="file" accept="image/*" capture="environment" className="hidden" onChange={event => { if (event.target.files?.length) void upload(event.target.files); }} />
              <input ref={picker} type="file" multiple accept="application/pdf,image/*" className="hidden" onChange={event => { if (event.target.files?.length) void upload(event.target.files); }} />
            </>
          ) : (
            <div className="flex flex-col items-center py-8 text-center">
              <Tick className="h-7 w-7 text-zinc-900" />
              <p className="mt-4 font-semibold text-zinc-900">{skipped.size ? `Fim da lista, ${skipped.size} ${skipped.size === 1 ? 'saltada' : 'saltadas'}` : 'Todas as despesas deste mês têm documento'}</p>
              <p className="mt-1 text-sm text-zinc-500">{done.size} {done.size === 1 ? 'documento guardado' : 'documentos guardados'} agora.</p>
              <Button className="mt-5" onClick={close}>Fechar</Button>
            </div>
          )}
        </DialogPanel>
      </div>
    </Dialog>
  );
}
