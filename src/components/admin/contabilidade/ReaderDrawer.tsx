"use client";

import { Dialog, DialogBackdrop, DialogPanel, DialogTitle } from '@headlessui/react';
import { useEffect, useState, type ReactNode } from 'react';
import { ExternalLink, FileText, LoaderCircle, X } from 'lucide-react';

import { KIND_LABELS, categoryLabel } from '../../../lib/ledger/categories';
import { formatDay, formatEur } from '../../../lib/ledger/format';
import type { LedgerMovement } from './types';
import { adminFetch } from './useLedger';
import { Amount, IconButton, IconTile, StatePill, effectiveCategory, movementTitle } from './ui';

type Doc = { id: string; fileName: string | null; url: string | null };
type Part = { id: string; name: string; detail: string; invoiceRef: string | null; amount: number };

/** The payments inside one bank line (a daily close, or a transfer that paid two things). */
function partsOf(movement: LedgerMovement): Part[] {
  if (movement.split) return movement.split.map(part => ({ id: part.targetId, name: part.label, detail: part.kind === 'donation' ? 'Doação' : 'Quota', invoiceRef: part.invoiceRef, amount: part.amount }));
  // "choose" lists candidates, not what the line really contains.
  if (!movement.close || movement.close.state === 'choose') return [];
  return movement.close.payments.map(payment => ({ id: payment.id, name: payment.name || 'Sem nome', detail: categoryLabel(payment.kind), invoiceRef: payment.invoiceRef, amount: payment.amount }));
}

/** One movement, to read: what the bank says, its category, invoices and documents. */
export default function ReaderDrawer({ movement, live, onClose }: { movement: LedgerMovement | null; live: boolean; onClose: () => void }) {
  // Keeps the content while the panel slides out.
  const [shown, setShown] = useState<LedgerMovement | null>(movement);
  useEffect(() => { if (movement) setShown(movement); }, [movement]);
  const [documents, setDocuments] = useState<Doc[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const id = movement?.id;
  const count = movement?.documentCount ?? 0;
  useEffect(() => {
    setDocuments(null);
    setError(null);
    if (!id || !live || !count) return;
    let active = true;
    adminFetch(`/api/admin/contabilidade/movimentos/${id}/documentos`)
      .then((result: { documents: Doc[] }) => { if (active) setDocuments(result.documents); })
      .catch(loadError => { if (active) setError(loadError instanceof Error ? loadError.message : 'Não foi possível ler os documentos.'); });
    return () => { active = false; };
  }, [id, live, count]);

  const view = movement ?? shown;
  const code = view ? effectiveCategory(view) : null;
  const parts = view ? partsOf(view) : [];

  return (
    <Dialog open={!!movement} onClose={onClose} className="relative z-50">
      <DialogBackdrop transition className="fixed inset-0 bg-zinc-950/25 transition-opacity duration-300 ease-out data-[closed]:opacity-0" />
      <div className="fixed inset-0 flex justify-end p-0 sm:p-3">
        <DialogPanel transition className="lg-float flex h-full w-full max-w-[460px] flex-col overflow-hidden transition duration-[380ms] ease-[cubic-bezier(0.32,0.72,0,1)] data-[closed]:translate-x-[105%] motion-reduce:data-[closed]:translate-x-0 motion-reduce:data-[closed]:opacity-0 sm:rounded-[24px]">
          {view && (
            <>
              <div className="flex items-center justify-between px-6 pt-5">
                <IconButton label="Fechar" className="-ml-2" onClick={onClose}><X className="h-5 w-5" aria-hidden /></IconButton>
                <StatePill movement={view} />
              </div>
              <div className="flex-1 overflow-y-auto px-6 pb-6 pt-4">
                <div className="flex items-center gap-3 text-sm text-zinc-500"><IconTile code={code} />{KIND_LABELS[view.kind]}</div>
                <p className="mt-4 leading-none"><Amount value={view.amount} className="text-[36px]" /></p>
                <DialogTitle className="mt-3 text-xl font-semibold text-zinc-900">{movementTitle(view)}</DialogTitle>
                <p className="mt-1 text-sm text-zinc-500">{formatDay(view.bookingDate, true)} · Montepio</p>

                <dl className="mt-6 divide-y divide-zinc-900/[0.07] border-y border-zinc-900/[0.07]">
                  <Line label="Categoria">{code ? `${categoryLabel(code)}${view.categoryCode ? '' : ' (por confirmar)'}` : 'Sem categoria'}</Line>
                  <Line label="Descrição do banco"><span className="break-all font-mono text-[13px]">{view.description}</span></Line>
                  {view.valueDate && <Line label="Data valor">{formatDay(view.valueDate, true)}</Line>}
                  {view.invoiceRefs.length > 0 && <Line label="Fatura-recibo">{view.invoiceRefs.join(', ')}</Line>}
                  {view.agreementLabel && <Line label="Proforma">{view.agreementLabel}</Line>}
                  {view.paperDocument && <Line label="Fatura">Em papel, no dossier</Line>}
                  {view.status === 'ignored' && <Line label="Ignorado">{view.ignoreReason || '—'}</Line>}
                  {view.notes && <Line label="Nota">{view.notes}</Line>}
                </dl>

                {parts.length > 0 && (
                  <section className="mt-6">
                    <h3 className="mb-2 text-sm font-semibold text-zinc-900">Pagamentos incluídos</h3>
                    <ul className="divide-y divide-zinc-900/[0.07] rounded-2xl bg-zinc-900/[0.035] px-4 text-sm">
                      {parts.map(part => (
                        <li key={part.id} className="flex items-center justify-between gap-3 py-3">
                          <span className="min-w-0">
                            <span className="block truncate font-medium text-zinc-900">{part.name || part.detail}</span>
                            <span className="block text-xs text-zinc-500">{part.detail} · {part.invoiceRef || <span className="text-orange-600">Sem fatura</span>}</span>
                          </span>
                          <span className="shrink-0 font-semibold tabular-nums text-zinc-900">{formatEur(part.amount)}</span>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}

                {view.documentCount > 0 && (
                  <section className="mt-6">
                    <h3 className="mb-2 text-sm font-semibold text-zinc-900">Documentos</h3>
                    {!live ? <p className="text-[13px] text-zinc-500">{view.documentCount} no exemplo</p>
                      : error ? <p className="text-[13px] text-rose-700">{error}</p>
                        : !documents ? <p className="flex items-center gap-2 text-[13px] text-zinc-500"><LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> A ler…</p>
                          : (
                            <ul className="divide-y divide-zinc-900/[0.07] rounded-2xl bg-zinc-900/[0.035] px-4 text-sm">
                              {documents.map(document => (
                                <li key={document.id} className="flex items-center gap-3 py-3">
                                  <FileText className="h-4 w-4 shrink-0 text-zinc-400" aria-hidden />
                                  <span className="min-w-0 flex-1 truncate text-zinc-900">{document.fileName || 'Documento'}</span>
                                  {document.url && (
                                    <a href={document.url} target="_blank" rel="noopener noreferrer" className="flex shrink-0 items-center gap-1 font-medium text-zinc-600 hover:text-zinc-900">
                                      Abrir <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                                    </a>
                                  )}
                                </li>
                              ))}
                            </ul>
                          )}
                  </section>
                )}
              </div>
            </>
          )}
        </DialogPanel>
      </div>
    </Dialog>
  );
}

function Line({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-6 py-3 text-sm">
      <dt className="shrink-0 text-zinc-500">{label}</dt>
      <dd className="min-w-0 text-right font-medium text-zinc-900">{children}</dd>
    </div>
  );
}
