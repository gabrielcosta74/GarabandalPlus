"use client";

import { Dialog, DialogBackdrop, DialogPanel, DialogTitle } from '@headlessui/react';
import Link from 'next/link';
import { useEffect, useState, type ReactNode } from 'react';
import { Check, ChevronDown, FileText, LoaderCircle, Split, Undo2, UploadCloud, X } from 'lucide-react';

import { KIND_LABELS, categoriesFor, categoryLabel, isBankDebit, requiresDocument, requiresInvoice } from '../../../lib/ledger/categories';
import { classifyMovement } from '../../../lib/ledger/classify';
import { formatDay, formatEur } from '../../../lib/ledger/format';
import { categoryForInvoice } from '../../../lib/ledger/factpt-mirror-rules';
import { validateInvoiceRef } from '../../../lib/ledger/invoice-safety';
import { SALARY, monthWord, salaryMonth } from '../../../lib/ledger/salary';
import { closeReady, selectionFits } from '../../../lib/ledger/terminal-close';
import { visualFor } from './theme';
import type { LedgerMovement } from './types';
import { adminFetch } from './useLedger';
import { useToast } from './Toasts';
import { SLIDE, VEIL } from './SidePanel';
import { Button, IconButton, MovementMark, StatePill, Tick, bankDebitGuess, cx, isOpen, movementTitle } from './ui';
import DonationInvoiceField, { useDonationGate } from './DonationInvoiceField';
import AgreementField from './AgreementField';
import CloseField from './CloseField';
import ExpenseDocumentsField from './ExpenseDocumentsField';
import SalaryField from './SalaryField';
import PilgrimageTransferField from './PilgrimageTransferField';
import SplitField, { SplitParts, type SplitGateInfo } from './SplitField';
import { DEMO_SPLIT_GATE } from './demo-data';

type Props = {
  movement: LedgerMovement | null;
  readOnlyReason: string | null;
  onClose: () => void;
  onChanged: () => void;
  /** Demo / preview: apply the action in memory instead of calling the API. */
  onLocalChange?: (id: string, patch: Partial<LedgerMovement>) => void;
};

type InvoiceAssessment = {
  issued: { number: string | null; sourceId: string } | null;
  pending: { type: 'donation' | 'pilgrimage_payment' | 'quota' | 'factpt_document'; id: string } | null;
  ambiguous: boolean;
  nearbyIssuedCount: number;
  linkedPaymentId?: string | null;
  manualPendingPaymentIds?: string[];
};

/** The FR found by hand in FACT.pt, ready to confirm, when its series fits the category. */
function manualInvoiceRef(movement: LedgerMovement | null, category: string): string {
  const suggestion = movement?.suggestion;
  if (!movement || !suggestion?.invoiceRef || !['manual', 'manual_likely'].includes(suggestion.confidence)) return '';
  return validateInvoiceRef(suggestion.invoiceRef, category, movement.bookingDate) ? suggestion.invoiceRef : '';
}

export default function MovementDrawer({ movement, readOnlyReason, onClose, onChanged, onLocalChange }: Props) {
  const [category, setCategory] = useState('');
  const [pilgrimageMode, setPilgrimageMode] = useState<'site' | 'issued'>('site');
  const [donationMode, setDonationMode] = useState<'issued' | 'app'>('issued');
  const [typingInvoice, setTypingInvoice] = useState(false);
  const [splitting, setSplitting] = useState(false);
  const [splitGate, setSplitGate] = useState<SplitGateInfo | null>(null);
  const [closePicked, setClosePicked] = useState<Set<string>>(new Set());
  const [invoiceRef, setInvoiceRef] = useState('');
  const [invoiceAssessment, setInvoiceAssessment] = useState<InvoiceAssessment | null>(null);
  const [checkingInvoice, setCheckingInvoice] = useState(false);
  const [invoiceCheckError, setInvoiceCheckError] = useState<string | null>(null);
  const [acknowledgeNearby, setAcknowledgeNearby] = useState(false);
  const [notes, setNotes] = useState('');
  const [ignoring, setIgnoring] = useState(false);
  const [ignoreReason, setIgnoreReason] = useState('');
  const [busy, setBusy] = useState(false);
  /** Reads the documents again after one is joined from the salary. */
  const [papersKey, setPapersKey] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const toast = useToast();
  // Keep the last movement while the panel animates out.
  const [shown, setShown] = useState<LedgerMovement | null>(movement);
  const movementId = movement?.id;
  const isSplit = !!movement?.split;
  useEffect(() => { if (movement) setShown(movement); }, [movement]);

  useEffect(() => {
    if (!movement) return;
    setCategory(movement.categoryCode || movement.suggestedCategoryCode || '');
    setPilgrimageMode('site');
    setDonationMode('issued');
    setTypingInvoice(false);
    setInvoiceRef(manualInvoiceRef(movement, movement.categoryCode || movement.suggestedCategoryCode || ''));
    setAcknowledgeNearby(false);
    setNotes(movement.notes || '');
    setIgnoring(false);
    setIgnoreReason('');
    setError(null);
    setSplitting(false);
    setClosePicked(new Set());
    // Reset only when another movement is opened.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [movement?.id]);

  useEffect(() => {
    setInvoiceRef(manualInvoiceRef(movement, category));
    setAcknowledgeNearby(false);
    setPilgrimageMode('site');
    setDonationMode('issued');
    setTypingInvoice(false);
    // Only a change of category clears what was typed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [category]);

  useEffect(() => {
    if (!movementId || !category || !requiresInvoice(category) || onLocalChange || isSplit) {
      setInvoiceAssessment(null);
      setInvoiceCheckError(null);
      return;
    }
    let active = true;
    setCheckingInvoice(true);
    setInvoiceAssessment(null);
    setInvoiceCheckError(null);
    setAcknowledgeNearby(false);
    void adminFetch(`/api/admin/contabilidade/movimentos/${movementId}?category=${encodeURIComponent(category)}`)
      .then((result: InvoiceAssessment) => { if (active) { setInvoiceAssessment(result); if (result.linkedPaymentId && result.issued) setPilgrimageMode('issued'); } })
      .catch(checkError => { if (active) setInvoiceCheckError(checkError instanceof Error ? checkError.message : 'Não foi possível verificar a fatura.'); })
      .finally(() => { if (active) setCheckingInvoice(false); });
    return () => { active = false; };
  }, [movementId, category, onLocalChange, isSplit]);

  // Only asked for when the admin wants to split: it reads FACT.pt data and the members list.
  useEffect(() => {
    setSplitGate(null);
    if (!splitting || !movementId) return;
    if (onLocalChange) { setSplitGate(DEMO_SPLIT_GATE); return; }
    let active = true;
    void adminFetch(`/api/admin/contabilidade/movimentos/${movementId}/dividir`)
      .then((result: SplitGateInfo) => { if (active) setSplitGate(result); })
      .catch(checkError => {
        if (active) setSplitGate({ available: false, blockedReason: checkError instanceof Error ? checkError.message : 'Falha ao verificar o movimento.', nearbyManual: [] });
      });
    return () => { active = false; };
  }, [splitting, movementId, onLocalChange]);

  /** Words for the toast shown after each action. */
  const describe = (body: Record<string, unknown>, target: LedgerMovement) => {
    const who = `${movementTitle(target)} · ${formatEur(target.amount, { signed: true })}`;
    switch (body.action) {
      case 'approve': return { title: `Confirmado como ${categoryLabel(String(body.categoryCode))}`, description: who, undo: true };
      case 'link_close': return { title: 'Faturas ligadas ao fecho', description: who, undo: isOpen(target) };
      case 'close_split': return { title: 'Movimento fechado', description: who, undo: true };
      case 'ignore': return { title: 'Movimento ignorado', description: who, undo: true };
      case 'reopen': return { title: 'Movimento reaberto', description: who, undo: false };
      case 'paper_document': return { title: body.value ? 'Marcado como guardado em papel' : 'Já não está marcado como papel', description: undefined, undo: false };
      case 'attach': return { title: 'Documento anexado', description: who, undo: false };
      case 'note': return { title: 'Nota guardada', description: undefined, undo: false };
      default: return { title: 'Guardado', description: undefined, undo: false };
    }
  };

  /** quiet: a step on the way to another action, which has its own toast. */
  const send = async (body: Record<string, unknown>, closeAfter = true, quiet = false): Promise<boolean> => {
    if (!movement) return false;
    const target = movement;
    const words = describe(body, target);
    if (onLocalChange) {
      const before: Partial<LedgerMovement> = {
        status: target.status, categoryCode: target.categoryCode, needsDocument: target.needsDocument,
        invoiceRefs: target.invoiceRefs, close: target.close, ignoreReason: target.ignoreReason, reviewedBy: target.reviewedBy,
        reviewedAt: target.reviewedAt, paperDocument: target.paperDocument, documentCount: target.documentCount, notes: target.notes,
      };
      const stamp = { reviewedBy: 'ti', reviewedAt: new Date().toISOString() };
      const code = body.categoryCode as LedgerMovement['categoryCode'];
      if (body.action === 'approve') {
        onLocalChange(target.id, {
          ...stamp,
          status: 'reconciled',
          categoryCode: code,
          needsDocument: requiresDocument(code),
          invoiceRefs: body.invoiceRef ? [String(body.invoiceRef).toUpperCase()] : invoiceAssessment?.issued?.number ? [invoiceAssessment.issued.number] : target.invoiceRefs,
        });
      } else if (body.action === 'link_close') {
        onLocalChange(target.id, {
          ...stamp, status: 'reconciled', categoryCode: 'fecho_tpa',
          invoiceRefs: closeChosen.map(payment => payment.invoiceRef as string),
          close: target.close && { ...target.close, state: 'linked', payments: closeChosen },
        });
      } else if (body.action === 'ignore') onLocalChange(target.id, { ...stamp, status: 'ignored', ignoreReason: String(body.reason) });
      else if (body.action === 'reopen') onLocalChange(target.id, { status: target.categoryCode ? 'suggested' : 'unreviewed', ignoreReason: null });
      else if (body.action === 'paper_document') onLocalChange(target.id, { paperDocument: !!body.value });
      else if (body.action === 'attach') onLocalChange(target.id, { documentCount: target.documentCount + 1 });
      else if (body.action === 'note') onLocalChange(target.id, { notes: String(body.notes || '') || null });
      if (!quiet) toast({
        title: words.title,
        description: words.description,
        action: words.undo ? { label: 'Desfazer', onClick: () => onLocalChange(target.id, before) } : undefined,
      });
      if (closeAfter) onClose();
      return true;
    }
    setBusy(true);
    setError(null);
    try {
      await adminFetch(`/api/admin/contabilidade/movimentos/${target.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      onChanged();
      if (!quiet) toast({
        title: words.title,
        description: words.description,
        action: words.undo ? {
          label: 'Desfazer',
          onClick: () => {
            void adminFetch(`/api/admin/contabilidade/movimentos/${target.id}`, {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ action: 'reopen' }),
            })
              .then(() => { onChanged(); toast({ tone: 'info', title: 'Ação desfeita' }); })
              .catch(undoError => toast({ tone: 'error', title: 'Não foi possível desfazer', description: undoError instanceof Error ? undoError.message : undefined }));
          },
        } : undefined,
      });
      if (closeAfter) onClose();
      return true;
    } catch (sendError) {
      const message = sendError instanceof Error ? sendError.message : 'Não foi possível guardar.';
      setError(message);
      toast({ tone: 'error', title: 'Não foi possível guardar', description: message });
      return false;
    } finally {
      setBusy(false);
    }
  };

  const view = movement ?? shown;
  const open = !!view && isOpen(view);
  const offerDonationGate = open && category === 'doacao' && !onLocalChange && !view?.linkedPaymentId && !view?.split;
  const donationGate = useDonationGate(offerDonationGate && movementId ? movementId : null);
  const issuingDonation = category === 'doacao' && donationMode === 'app' && !!donationGate?.available;

  // With no FR found, issuing it is the normal path; typing a number is the exception.
  useEffect(() => {
    if (!donationGate?.available || !movement) return;
    const foundElsewhere = !!manualInvoiceRef(movement, 'doacao') || movement.suggestion?.confidence === 'ambiguous';
    if (!foundElsewhere) setDonationMode('app');
  }, [donationGate, movement]);
  const needsInvoice = !!view && view.amount > 0 && requiresInvoice(category);
  const needsDocument = !!view && view.amount < 0 && requiresDocument(category);
  const locked = !!readOnlyReason;
  const invoiceReady = !needsInvoice || (onLocalChange
    ? invoiceRef.trim().length > 0
    : !checkingInvoice && !invoiceCheckError && !invoiceAssessment?.pending && !invoiceAssessment?.ambiguous
      && (!!invoiceAssessment?.issued?.number || invoiceRef.trim().length > 0)
      && (!invoiceAssessment?.nearbyIssuedCount || !!invoiceAssessment.issued || acknowledgeNearby));
  const canApprove = open && !locked && !busy && !!category && invoiceReady && !issuingDonation
    && (category !== 'peregrinacao' || pilgrimageMode === 'issued');
  const manualPendingAllowed = !!invoiceAssessment?.manualPendingPaymentIds?.length;
  const transferBlocked = locked || busy || checkingInvoice || !!invoiceCheckError
    || !!invoiceAssessment?.ambiguous && !manualPendingAllowed
    || invoiceAssessment?.pending?.type === 'factpt_document'
    || invoiceAssessment?.pending?.type === 'donation'
    || invoiceAssessment?.pending?.type === 'quota';
  const transferBlockReason = checkingInvoice ? 'A verificar pagamentos e faturas-recibo da app…'
    : invoiceCheckError ? `Não foi possível verificar as faturas-recibo: ${invoiceCheckError}`
      : invoiceAssessment?.pending?.type === 'factpt_document' ? 'A fatura já está a ser tratada. Resolve-a em Faturação antes de avançar.'
        : invoiceAssessment?.ambiguous && !manualPendingAllowed ? 'Há vários pagamentos ou documentos possíveis. Vê qual é antes de emitir uma fatura.'
          : invoiceAssessment?.pending?.type === 'donation' || invoiceAssessment?.pending?.type === 'quota'
            ? 'Há outro pagamento pendente provável para este movimento. Vê-o antes de avançar.' : null;
  // The daily MB WAY / Multibanco sum: never invoiced, only linked to the FRs inside it.
  const isClose = view?.kind === 'tpa_close';
  const close = view?.close ?? null;
  const closeUnlinked = !!close && close.state !== 'linked' && view?.status !== 'ignored';
  const closeChosen = !close ? [] : close.state === 'choose' ? close.payments.filter(payment => closePicked.has(payment.id)) : close.payments;
  const canLinkClose = closeUnlinked && !locked && !busy && !!view && selectionFits(view.amount, closeChosen);
  const linkCloseButton = closeUnlinked && close && (
    <Button
      variant="primary"
      size="lg"
      className="flex-1"
      disabled={!canLinkClose}
      onClick={() => void send(closeReady(close) ? { action: 'link_close' } : { action: 'link_close', paymentIds: closeChosen.map(payment => payment.id) })}
    >
      {busy ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> : <Check className="h-4 w-4" aria-hidden />}
      {closeChosen.length > 1 ? `Confirmar e ligar ${closeChosen.length} faturas` : 'Confirmar e ligar a fatura'}
    </Button>
  );
  // The bank's own fees: nothing to attach, and a way out when the app got it wrong.
  const asksIfBank = !!view && bankDebitGuess(view) && (!open || category === (view.categoryCode || view.suggestedCategoryCode || ''));
  const isBank = !!view && !asksIfBank && view.status !== 'ignored' && isBankDebit(view.amount, category);
  const correctBankDebit = async () => {
    setCategory('');
    if (!open) await send({ action: 'reopen' }, false);
  };
  /** An expense already approved goes back and is confirmed again as a bank fee. */
  const confirmBankDebit = async () => {
    if (!view) return;
    const code = view.categoryCode && isBankDebit(view.amount, view.categoryCode)
      ? view.categoryCode : classifyMovement(view.description, view.amount).suggestedCategoryCode;
    if (!open && !await send({ action: 'reopen' }, false, true)) return;
    await send({ action: 'approve', categoryCode: code });
  };
  const bankField = asksIfBank ? (
    <div className="rounded-[10px] bg-zinc-50 px-4 py-3.5 text-zinc-900">
      <p className="font-semibold">Parece um débito do banco. Confirmas?</p>
      <p className="mt-1 text-zinc-600">O banco cobra-o sozinho e não envia fatura. Se for uma despesa normal, escolhe a categoria certa.</p>
      <Button variant="primary" size="lg" className="mt-3 w-full" disabled={locked || busy} onClick={() => void confirmBankDebit()}>Sim, é do banco</Button>
    </div>
  ) : isBank ? (
    <div className="flex items-center justify-between gap-3 rounded-[10px] bg-zinc-100 px-4 py-3 text-sm text-zinc-700">
      <span><span className="font-semibold text-zinc-900">Débito do banco.</span> Não precisa de documento.</span>
      <Button variant="ghost" size="lg" className="-mr-2 shrink-0" disabled={locked || busy} onClick={() => void correctBankDebit()}>Corrigir</Button>
    </div>
  ) : null;

  // Hotels and restaurants are paid in instalments of a proforma.
  const salary = !!view && view.amount < 0 && view.status !== 'ignored' && category === SALARY;
  const agreementField = view && !salary && view.amount < 0 && view.status !== 'ignored' && !onLocalChange ? (
    <Field label="Proforma do fornecedor">
      <AgreementField movementId={view.id} amount={view.amount} linkedAgreementId={view.agreementId ?? null} disabled={locked} onChanged={onChanged} />
    </Field>
  ) : null;

  const salaryField = salary && view ? (
    <Field label={`Salário de ${monthWord(salaryMonth(view.bookingDate))}`}>
      <SalaryField movement={view} preview={!!onLocalChange} disabled={locked || busy} onLinked={() => { setPapersKey(key => key + 1); onChanged(); }} onLeave={onClose} />
    </Field>
  ) : null;

  // An approved expense can still be waiting for its invoice.
  const documentField = needsDocument && view ? (
    <Field label={salary ? 'Recibo de vencimento' : 'Documento da despesa'}>
      {onLocalChange ? (
        <button
          type="button"
          disabled={locked || busy}
          onClick={() => void send({ action: 'attach' }, false)}
          className="flex w-full flex-col items-center gap-1.5 rounded-[12px] border border-dashed border-zinc-300 px-4 py-6 text-center transition-colors hover:border-zinc-400 hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <UploadCloud className="h-6 w-6 text-zinc-400" aria-hidden />
          <span className="text-sm font-medium text-zinc-800">{view.documentCount > 0 ? `${view.documentCount} documento(s) anexado(s)` : salary ? 'Anexar recibo' : 'Anexar fatura'}</span>
          <span className="text-xs text-zinc-500">PDF ou fotografia, até 9 MB</span>
        </button>
      ) : (
        <ExpenseDocumentsField key={`${salary}-${papersKey}`} initialKind={salary ? 'recibo' : 'fatura'} movementId={view.id} disabled={locked} onChanged={onChanged} />
      )}
      <label className="mt-3 flex cursor-pointer items-center justify-between rounded-[10px] bg-zinc-50 px-4 py-3 text-sm text-zinc-700">
        {salary ? 'Recibo em papel, guardado no dossier' : 'Fatura em papel, guardada no dossier'}
        <Toggle checked={view.paperDocument} disabled={locked || busy} onChange={value => void send({ action: 'paper_document', value }, false)} />
      </label>
    </Field>
  ) : null;

  return (
    <Dialog open={!!movement} onClose={onClose} className="relative z-50">
      <DialogBackdrop
        transition
        className={VEIL}
      />
      <div className="fixed inset-0 flex justify-end">
        <DialogPanel
          transition
          className={`lg-float flex h-full w-full max-w-[560px] flex-col overflow-hidden ${SLIDE}`}
        >
          {view && (
            <>
              <div className="flex items-center justify-between px-5 pt-4 sm:px-8">
                <StatePill movement={view} />
                <IconButton label="Fechar" className="-mr-2" onClick={onClose}><X className="h-5 w-5" aria-hidden /></IconButton>
              </div>

              <div className="flex-1 overflow-y-auto px-5 pb-8 sm:px-8">
                {/* Headline */}
                <div className="flex items-start gap-4 pt-2">
                  <span className="mt-1.5"><MovementMark movement={view} /></span>
                  <div className="min-w-0 flex-1">
                    <DialogTitle className="text-xl font-bold leading-snug tracking-[-0.02em] text-zinc-900">{movementTitle(view)}</DialogTitle>
                    <p className="text-zinc-500">{KIND_LABELS[view.kind]}, {formatDay(view.bookingDate, true)}</p>
                  </div>
                  <p className="shrink-0 text-[26px] font-bold leading-tight tracking-[-0.035em] text-zinc-900">{formatEur(view.amount, { signed: true })}</p>
                </div>

                <details className="group/bank mt-5 border-y border-zinc-200/70">
                  <summary className="flex h-12 list-none items-center justify-between font-semibold text-zinc-900 outline-none focus-visible:ring-2 focus-visible:ring-brand [&::-webkit-details-marker]:hidden">
                    O que diz o banco
                    <ChevronDown className="h-4 w-4 text-zinc-500 transition-transform group-open/bank:rotate-180" aria-hidden />
                  </summary>
                  <dl className="divide-y divide-zinc-200/70 border-t border-zinc-200/70">
                    <Line label="Descrição"><span className="break-words">{view.description}</span></Line>
                    <Line label="Data valor">{formatDay(view.valueDate, true)}</Line>
                    {view.balanceAfter !== null && <Line label="Saldo depois">{formatEur(view.balanceAfter)}</Line>}
                  </dl>
                </details>
                <dl className="divide-y divide-zinc-200/70 border-b border-zinc-200/70 empty:hidden">
                  {view.invoiceRefs.length > 0 && !close && <Line label="Fatura">{view.invoiceRefs.join(', ')}{view.invoiceFromApp ? ', emitida pela app' : ''}</Line>}
                  {view.linkedPaymentId && <Line label={view.linkedPaymentKind === 'donation' ? 'Doação' : 'Pagamento da reserva'}>{view.linkedPaymentLabel || `${view.linkedPaymentId.slice(0, 8)}…`}</Line>}
                  {view.status !== 'unreviewed' && view.status !== 'suggested' && (
                    <Line label={view.status === 'ignored' ? 'Ignorado' : 'Confirmado'}>
                      {view.reviewedBy || '—'}
                      {view.reviewedAt ? `, ${formatDay(view.reviewedAt.slice(0, 10))} ${view.reviewedAt.slice(11, 16)}` : ''}
                    </Line>
                  )}
                  {view.status === 'ignored' && view.ignoreReason && <Line label="Motivo">{view.ignoreReason}</Line>}
                  {!open && view.notes && <Line label="Nota">{view.notes}</Line>}
                </dl>
                {view.status !== 'reconciled' && view.status !== 'ignored' && !view.split && !splitting && (view.appInvoiceRef || view.suggestion) && (
                  <div className={cx('mt-4 rounded-[12px] px-4 py-3 text-sm',
                    view.appInvoiceRef || view.suggestion?.confidence === 'manual' ? 'bg-zinc-50 text-zinc-900'
                      : view.suggestion?.confidence === 'ambiguous' ? 'bg-zinc-50 text-orange-700' : 'bg-zinc-50 text-zinc-900')}>
                    {view.appInvoiceRef ? (
                      <p><span className="font-semibold">Reconhecida automaticamente.</span> É o pagamento {view.linkedPaymentLabel ? `«${view.linkedPaymentLabel}»` : 'registado no site'}, com a {view.appInvoiceRef} já emitida pela app. Só falta confirmar.</p>
                    ) : view.suggestion?.confidence === 'ambiguous' ? (
                      <>
                        <p><span className="font-semibold">Várias faturas possíveis.</span> {category === 'peregrinacao' ? 'Escolhe a reserva certa abaixo' : 'Escolhe a certa'} e não emitas outra.</p>
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {view.suggestion.invoiceRefs.map(ref => category === 'peregrinacao'
                            ? <span key={ref} className="rounded-[8px] bg-white px-3 py-2 font-medium">{ref}</span>
                            : <button key={ref} type="button" disabled={locked} onClick={() => setInvoiceRef(ref)}
                                className={cx('min-h-10 rounded-[8px] px-3 font-medium! outline-none transition-colors focus-visible:ring-2 focus-visible:ring-brand', invoiceRef === ref ? 'bg-zinc-900 text-white' : 'bg-white/70 hover:bg-white')}>{ref}</button>)}
                        </div>
                      </>
                    ) : view.suggestion?.confidence === 'learned' ? (
                      <p><span className="font-semibold">{view.amount < 0 ? 'Pagamento conhecido.' : 'Pagador conhecido.'}</span> {view.suggestion.reason}.</p>
                    ) : view.suggestion?.confidence === 'manual' || view.suggestion?.confidence === 'manual_likely' ? (
                      <>
                        <p><span className="font-semibold">{view.suggestion.confidence === 'manual' ? 'Encontrada na FACT.pt:' : 'Possível na FACT.pt:'}</span> {view.suggestion.invoiceRef}, {view.suggestion.reason}. Não emitas outra.</p>
                        {open && view.suggestion.invoiceRef && (
                          <Button
                            size="sm"
                            variant="primary"
                            className="mt-3"
                            disabled={locked || busy}
                            onClick={() => {
                              const ref = view.suggestion!.invoiceRef!;
                              // The series decides when the chosen category does not fit the FR (Q is a quota).
                              const fits = validateInvoiceRef(ref, category, view.bookingDate) ? category : categoryForInvoice(ref) || 'doacao';
                              void send({ action: 'approve', categoryCode: fits, invoiceRef: ref, acknowledgeNearby: true });
                            }}
                          >
                            <Check className="h-4 w-4" aria-hidden />
                            É esta: confirmar com {view.suggestion.invoiceRef}
                          </Button>
                        )}
                      </>
                    ) : (
                      <p><span className="font-semibold">Provável:</span> {view.suggestion?.invoiceRef}, {view.suggestion?.reason}. Se for este o pagamento, escolhe a reserva nas sugestões abaixo e não emitas outra.</p>
                    )}
                  </div>
                )}

                {close && view.status !== 'ignored' && (
                  <div className="mt-6">
                    <CloseField
                      close={close}
                      amount={view.amount}
                      picked={closePicked}
                      disabled={locked || busy}
                      onToggle={paymentId => setClosePicked(previous => {
                        const next = new Set(previous);
                        if (!next.delete(paymentId)) next.add(paymentId);
                        return next;
                      })}
                    />
                    {open && closeUnlinked && !closeReady(close) && !selectionFits(view.amount, closeChosen) && (
                      <button
                        type="button"
                        disabled={locked || busy}
                        onClick={() => void send({ action: 'approve', categoryCode: 'fecho_tpa', invoiceRef: null })}
                        className="mt-3 min-h-11 font-semibold! text-brand-700 underline-offset-[3px] outline-none hover:underline focus-visible:ring-2 focus-visible:ring-brand disabled:opacity-50"
                      >
                        Confirmar o fecho sem ligar faturas
                      </button>
                    )}
                  </div>
                )}

                {view.split && <div className="mt-6"><SplitParts parts={view.split} open={open} /></div>}

                {open && !view.split && splitting && (
                  <div className="mt-6">
                    <p className="mb-3 text-sm font-semibold text-zinc-900">Dividir em doação e quota</p>
                    {!splitGate ? <p className="flex items-center gap-2 text-sm text-zinc-500"><LoaderCircle className="h-4 w-4 animate-spin" aria-hidden />A verificar se já existe alguma fatura…</p>
                      : !splitGate.available ? <p className="rounded-[10px] bg-zinc-50 px-3.5 py-3 text-sm text-zinc-700">{splitGate.blockedReason || 'A emissão pela app não está ativa para este movimento.'}</p>
                        : (
                          <SplitField
                            key={view.id}
                            movementId={view.id}
                            amount={view.amount}
                            bookingDate={view.bookingDate}
                            gate={splitGate}
                            disabled={locked}
                            preview={!!onLocalChange}
                            onSplit={parts => {
                              if (onLocalChange) onLocalChange(view.id, { split: parts, categoryCode: 'doacao', status: 'suggested' });
                              else onChanged();
                              onClose();
                              toast({ title: 'Doação e quota registadas', description: onLocalChange ? 'Exemplo: nada foi emitido.' : splitGate.notice || 'As duas faturas saem dentro de minutos e o movimento fecha sozinho.' });
                            }}
                          />
                        )}
                  </div>
                )}

                {open && !view.split && !splitting && (
                  <div className="mt-6 space-y-6">
                    {bankField}
                    {!isClose && <Field label="O que é este movimento?" hint={!view.categoryCode && view.suggestedCategoryCode ? `Sugestão: ${categoryLabel(view.suggestedCategoryCode)}` : undefined}>
                      <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="O que é este movimento?">
                        {categoriesFor(view.amount).map(option => {
                          const optionVisual = visualFor(option.code);
                          const OptionIcon = optionVisual.icon;
                          const selected = category === option.code;
                          return (
                            <button
                              key={option.code}
                              type="button"
                              disabled={locked || !!view.linkedPaymentId && option.code !== (view.linkedPaymentKind === 'donation' ? 'doacao' : 'peregrinacao')}
                              role="radio"
                              aria-checked={selected}
                              onClick={() => setCategory(option.code)}
                              className={cx(
                                'flex min-h-12 min-w-0 items-center gap-2.5 rounded-[10px] px-3 py-2 text-left font-medium! text-zinc-900 outline-none ring-1 transition-[background-color,box-shadow,transform] duration-150 ease-out active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-brand disabled:cursor-not-allowed disabled:opacity-50',
                                selected ? 'bg-white ring-2 ring-zinc-900' : 'bg-white ring-zinc-200 hover:ring-zinc-400',
                              )}
                            >
                              <OptionIcon className="h-[18px] w-[18px] shrink-0 text-zinc-600" strokeWidth={1.7} aria-hidden />
                              <span className="flex-1 leading-tight">{option.label}</span>
                              {selected && <Tick className="h-4 w-4" />}
                            </button>
                          );
                        })}
                      </div>
                      {view.amount > 0 && !view.linkedPaymentId && (
                        <button type="button" disabled={locked || busy} onClick={() => setSplitting(true)}
                          className="mt-2 flex min-h-12 w-full cursor-pointer items-center gap-3 rounded-[10px] border border-dashed border-zinc-300 px-3 text-left font-medium! text-zinc-700 transition hover:border-zinc-500 hover:text-zinc-900 disabled:cursor-not-allowed disabled:opacity-50">
                          <Split className="h-4 w-4 shrink-0 text-zinc-500" aria-hidden />
                          Dividir: doação e quota na mesma transferência
                        </button>
                      )}
                      {view.linkedPaymentId && <p className="mt-2 text-sm text-zinc-600">Este movimento já está ligado a um pagamento do site. A categoria não muda enquanto a fatura não estiver resolvida.</p>}
                    </Field>}

                    {category === 'peregrinacao' && <div className="space-y-3">
                      <div className="lg-pill grid grid-cols-2 gap-1 p-1">
                        <button type="button" onClick={() => setPilgrimageMode('site')}
                          className={cx('min-h-11 cursor-pointer rounded-[8px] px-3 font-semibold! outline-none transition focus-visible:ring-2 focus-visible:ring-brand', pilgrimageMode === 'site' ? 'lg-thumb text-zinc-900' : 'text-zinc-500 hover:text-zinc-900')}>
                          Pagamento da reserva
                        </button>
                        <button type="button" onClick={() => setPilgrimageMode('issued')}
                          className={cx('min-h-11 cursor-pointer rounded-[8px] px-3 font-semibold! outline-none transition focus-visible:ring-2 focus-visible:ring-brand', pilgrimageMode === 'issued' ? 'lg-thumb text-zinc-900' : 'text-zinc-500 hover:text-zinc-900')}>
                          Fatura já emitida
                        </button>
                      </div>
                      {pilgrimageMode === 'site' && (invoiceAssessment?.linkedPaymentId
                        ? <p className="rounded-[10px] bg-zinc-50 p-4 text-zinc-900">Pagamento associado à reserva. {invoiceAssessment.ambiguous ? 'O valor do documento não coincide com o movimento. Vê-o em Faturação antes de fechar.' : invoiceAssessment.issued ? 'A fatura já foi emitida. Escolhe «Esta fatura já foi emitida» para fechar o movimento.' : <>A fatura está a ser tratada em <Link href="/admin/faturacao" className="font-semibold underline">Faturação</Link>. Este movimento não criará outro pagamento.</>}</p>
                        : onLocalChange
                        ? <p className="rounded-[10px] bg-zinc-50 p-4 text-sm text-zinc-600">Escolher a reserva e emitir a fatura só é possível depois de os movimentos estarem guardados.</p>
                        : <PilgrimageTransferField movementId={view.id} amount={view.amount} disabled={transferBlocked} blockedReason={transferBlockReason}
                            expectedPaymentId={invoiceAssessment?.issued?.sourceId || invoiceAssessment?.pending?.type === 'pilgrimage_payment' && invoiceAssessment.pending.id || null}
                            manualPendingPaymentIds={invoiceAssessment?.manualPendingPaymentIds || []}
                            nearbyIssuedCount={invoiceAssessment?.nearbyIssuedCount || 0}
                            onRegistered={() => { onChanged(); onClose(); toast({ title: 'Movimento associado à reserva', description: 'A fatura-recibo fica ligada a este movimento.' }); }} />)}
                    </div>}

                    {category === 'doacao' && donationGate?.blockedReason && (
                      <p className="rounded-[10px] bg-zinc-50 px-3.5 py-3 text-sm text-zinc-700">{donationGate.blockedReason}</p>
                    )}

                    {issuingDonation && donationGate && (
                      <Field label="Emitir fatura-recibo">
                        <DonationInvoiceField
                          movementId={view.id}
                          amount={view.amount}
                          gate={donationGate}
                          disabled={locked}
                          onIssued={() => { onChanged(); onClose(); toast({ title: 'Doação registada', description: donationGate.notice || 'A fatura-recibo sai dentro de minutos e o movimento fecha sozinho.' }); }}
                        />
                      </Field>
                    )}

                    {needsInvoice && !issuingDonation && (category !== 'peregrinacao' || pilgrimageMode === 'issued') && (
                      <Field label="Fatura" hint={invoiceAssessment?.issued?.number || invoiceRef ? 'Confirmar liga esta fatura ao movimento. Não emite nada.' : undefined}>
                        {checkingInvoice && <p className="mb-2 text-sm text-zinc-600">A verificar documentos da app…</p>}
                        {invoiceCheckError && <p className="mb-2 text-sm text-rose-700">{invoiceCheckError}</p>}
                        {invoiceAssessment?.issued?.number && (
                          <p className="mb-3 rounded-[10px] bg-zinc-50 px-3.5 py-3 font-medium text-zinc-900">
                            {invoiceAssessment.issued.number} · emitida pela app. Será associada automaticamente.
                          </p>
                        )}
                        {invoiceAssessment?.pending && (
                          <p className="mb-3 rounded-[10px] bg-zinc-50 px-3.5 py-3 text-zinc-900">
                            {invoiceAssessment.pending.type === 'factpt_document' ? 'A app já está a tratar esta fatura. Vê-a em ' : 'Há um pagamento pendente no site. Confirma-o em '}
                            <a className="font-semibold underline" href={invoiceAssessment.pending.type === 'donation' ? '/admin/doacoes' : invoiceAssessment.pending.type === 'factpt_document' ? '/admin/faturacao' : invoiceAssessment.pending.type === 'quota' ? '/admin/membros' : '/admin/peregrinacoes'}>
                              {invoiceAssessment.pending.type === 'factpt_document' ? 'Faturação' : 'Pagamentos do site'}
                            </a>{invoiceAssessment.pending.type === 'factpt_document' ? '.' : ' para emitir a fatura uma só vez.'}
                          </p>
                        )}
                        {invoiceAssessment?.ambiguous && <p className="mb-3 text-sm text-orange-700">Há vários pagamentos ou documentos possíveis. Vê no site qual é o certo.</p>}
                        {!invoiceAssessment?.issued && invoiceAssessment?.nearbyIssuedCount ? (
                          <label className="mb-3 flex cursor-pointer items-start gap-2 text-sm text-orange-800">
                            <input type="checkbox" checked={acknowledgeNearby} onChange={event => setAcknowledgeNearby(event.target.checked)} className="mt-0.5" />
                            <span>Verifiquei que as faturas da app com valor e data próximos não são deste movimento.</span>
                          </label>
                        ) : null}
                        {!invoiceAssessment?.issued && (invoiceRef || typingInvoice ? (
                        <div className="relative">
                          <FileText className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" aria-hidden />
                          <input
                            value={invoiceRef}
                            onChange={event => setInvoiceRef(event.target.value)}
                            placeholder={`FR ${view.bookingDate.slice(0, 4)}D/1243`}
                            disabled={locked}
                            className="h-11 w-full rounded-[10px] bg-zinc-50 pl-10 pr-3 text-zinc-900 outline-none placeholder:text-zinc-500 focus-visible:ring-2 focus-visible:ring-brand"
                          />
                        </div>
                        ) : !invoiceCheckError && (
                          <p className="rounded-[10px] bg-zinc-50 px-3.5 py-3 text-sm text-zinc-700">
                            {category === 'quota' || category === 'loja'
                              ? 'Ainda não há fatura. Emite-a na FACT.pt e aparece aqui sozinha na atualização seguinte.'
                              : 'Ainda não encontrámos a fatura deste movimento.'}
                          </p>
                        ))}
                        {!invoiceAssessment?.issued && !invoiceRef && !typingInvoice && (
                          <button type="button" onClick={() => setTypingInvoice(true)} className="mt-2 min-h-11 font-semibold! text-brand-700 underline-offset-[3px] outline-none hover:underline focus-visible:ring-2 focus-visible:ring-brand">
                            Sei o número da fatura
                          </button>
                        )}
                      </Field>
                    )}

                    {category === 'doacao' && donationGate?.available && (
                      <button type="button" onClick={() => setDonationMode(mode => (mode === 'app' ? 'issued' : 'app'))} className="min-h-11 font-semibold! text-brand-700 underline-offset-[3px] outline-none hover:underline focus-visible:ring-2 focus-visible:ring-brand">
                        {donationMode === 'app' ? 'Esta fatura já foi emitida' : 'Emitir a fatura aqui'}
                      </button>
                    )}

                    {salaryField}

                    {agreementField}

                    {documentField}

                    <Field label="Nota interna">
                      <textarea
                        value={notes}
                        onChange={event => setNotes(event.target.value)}
                        onBlur={() => { if (!locked && notes !== (view.notes || '')) void send({ action: 'note', notes }, false); }}
                        rows={2}
                        disabled={locked}
                        placeholder="Opcional"
                        className="w-full resize-none rounded-[10px] bg-zinc-50 px-3.5 py-3 text-zinc-900 outline-none placeholder:text-zinc-500 focus-visible:ring-2 focus-visible:ring-brand"
                      />
                    </Field>

                    {ignoring && (
                      <Field label="Porque é que este movimento não conta?">
                        <input
                          autoFocus
                          value={ignoreReason}
                          onChange={event => setIgnoreReason(event.target.value)}
                          placeholder="Ex.: transferência entre contas da associação"
                          className="h-11 w-full rounded-[10px] bg-zinc-50 px-3.5 text-zinc-900 outline-none placeholder:text-zinc-500 focus-visible:ring-2 focus-visible:ring-brand"
                        />
                      </Field>
                    )}
                  </div>
                )}

                {!open && view.status === 'reconciled' && (bankField || salaryField || agreementField || documentField) && (
                  <div className="mt-6 space-y-6">{bankField}{salaryField}{!isBank && agreementField}{documentField}</div>
                )}

                {error && <p className="mt-4 font-medium text-rose-700">{error}</p>}
              </div>

              <footer className="border-t border-zinc-200 bg-white px-5 py-4 sm:px-8">
                {readOnlyReason && <p className="mb-3 text-sm text-zinc-500">{readOnlyReason}</p>}
                {open && view.split ? (
                  <Button variant="primary" size="lg" className="w-full" disabled={locked || busy || !!onLocalChange || view.split.some(part => part.state !== 'issued')} onClick={() => void send({ action: 'close_split' })}>
                    {busy ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> : <Check className="h-4 w-4" aria-hidden />}
                    {view.split.every(part => part.state === 'issued') ? 'Fechar movimento' : 'Fecha quando as duas faturas existirem'}
                  </Button>
                ) : open && splitting ? (
                  <Button variant="ghost" className="w-full" onClick={() => setSplitting(false)}>Cancelar a divisão</Button>
                ) : open ? (
                  ignoring ? (
                    <div className="flex gap-2">
                      <Button variant="ghost" className="flex-1" onClick={() => setIgnoring(false)}>Cancelar</Button>
                      <Button variant="dark" className="flex-1" disabled={locked || busy || !ignoreReason.trim()} onClick={() => void send({ action: 'ignore', reason: ignoreReason })}>
                        Ignorar movimento
                      </Button>
                    </div>
                  ) : (
                    <div className="flex gap-2">
                      <Button variant="secondary" disabled={locked || busy || !!view.linkedPaymentId} onClick={() => setIgnoring(true)}>Ignorar</Button>
                      {linkCloseButton || !issuingDonation && (category !== 'peregrinacao' || pilgrimageMode === 'issued') && <Button
                        variant="primary"
                        size="lg"
                        className="flex-1"
                        disabled={!canApprove}
                        onClick={() => void send({ action: 'approve', categoryCode: category, invoiceRef: needsInvoice ? invoiceRef : null, acknowledgeNearby })}
                      >
                        {busy ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> : <Check className="h-4 w-4" aria-hidden />}
                        {category ? `Confirmar como ${categoryLabel(category)}` : 'Escolhe o que é'}
                      </Button>}
                    </div>
                  )
                ) : (
                  <div className="flex gap-2">
                    <Button variant="secondary" className={linkCloseButton ? undefined : 'w-full'} disabled={locked || busy} onClick={() => void send({ action: 'reopen' })}>
                      <Undo2 className="h-4 w-4" aria-hidden /> {linkCloseButton ? 'Reabrir' : 'Reabrir movimento'}
                    </Button>
                    {linkCloseButton}
                  </div>
                )}
              </footer>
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

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div>
      <p className="mb-2.5 text-[16px] font-bold text-zinc-900">{label}</p>
      {children}
      {hint && <p className="mt-2 text-sm text-zinc-500">{hint}</p>}
    </div>
  );
}

function Toggle({ checked, disabled, onChange }: { checked: boolean; disabled?: boolean; onChange: (value: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cx('relative h-6 w-11 shrink-0 rounded-full transition-colors disabled:opacity-50', checked ? 'bg-zinc-900' : 'bg-zinc-300')}
    >
      <span className={cx('absolute left-0 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform', checked ? 'translate-x-[22px]' : 'translate-x-0.5')} />
    </button>
  );
}
