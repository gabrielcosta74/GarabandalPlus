"use client";

import type { ReactNode } from 'react';

import { formatDay } from '../../../lib/ledger/format';
import { monthNote } from '../../../lib/ledger/salary';
import { closeReady } from '../../../lib/ledger/terminal-close';
import type { LedgerMovement } from './types';
import { Amount, BADGE, CategoryPill, MovementMark, StatePill, cx, effectiveCategory, movementTitle } from './ui';

/** One line of the bank: who, what it is, its invoice or document, and the amount. */
export default function MovementRow({
  movement,
  onOpen,
  active = false,
  showDate = true,
  action,
}: {
  movement: LedgerMovement;
  onOpen: (movement: LedgerMovement) => void;
  active?: boolean;
  showDate?: boolean;
  action?: ReactNode;
}) {
  const code = effectiveCategory(movement);
  const tentative = !movement.categoryCode;
  // Who paid says more than "FECHO TPA 01683607"; the bank's words stay in the panel.
  const payers = movement.close && movement.close.state !== 'choose'
    ? [...new Set(movement.close.payments.map(payment => payment.name).filter(Boolean))].join(', ') : '';
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onOpen(movement)}
      onKeyDown={event => { if (event.key === 'Enter') onOpen(movement); }}
      className={cx(
        'group/row grid cursor-pointer grid-cols-[46px_minmax(0,1fr)_auto] items-center gap-x-3.5 gap-y-1.5 border-b border-zinc-200/70 py-3.5 outline-none last:border-0',
        'transition-colors duration-150 ease-out focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand',
        'md:grid-cols-[46px_minmax(0,1fr)_12rem_12rem_8.5rem] md:gap-x-4',
        active ? 'bg-zinc-50' : 'hover:bg-zinc-50/70',
        movement.status === 'ignored' && 'opacity-55',
      )}
    >
      <MovementMark movement={movement} />
      <div className="min-w-0">
        <p className="truncate font-semibold text-zinc-900">{movementTitle(movement)}</p>
        <p className="truncate text-sm text-zinc-500">
          {showDate && <span className="text-zinc-500">{formatDay(movement.bookingDate)}</span>}
          {showDate && ', '}
          {payers || monthNote(movement) || movement.description}
        </p>
      </div>
      <div className="hidden min-w-0 md:block">{movement.split ? <SplitPill /> : <CategoryPill code={code} tentative={tentative} />}</div>
      <div className="hidden min-w-0 md:block"><RowBadge movement={movement} /></div>
      <Amount value={movement.amount} className="text-right text-base" />
      <div className="col-start-2 col-end-4 flex min-w-0 items-center justify-between gap-3 text-sm md:hidden">
        {movement.split ? <SplitPill /> : <CategoryPill code={code} tentative={tentative} />}
        <span className="flex shrink-0"><RowBadge movement={movement} /></span>
      </div>
      {action && <div className="col-span-3 md:col-span-1 md:col-start-5 md:text-right">{action}</div>}
    </div>
  );
}

function SplitPill() {
  return <span className="block truncate text-zinc-900">Doação e quota</span>;
}

/**
 * What the cross-check with the site's invoices found, in plain words;
 * otherwise the usual state ("Sem fatura", "Completo"…).
 */
function RowBadge({ movement }: { movement: LedgerMovement }) {
  const open = movement.status === 'unreviewed' || movement.status === 'suggested';
  const good = cx(BADGE, 'bg-emerald-500/10 text-emerald-700');
  const info = cx(BADGE, 'bg-sky-500/10 text-sky-700');
  if (movement.split) return <StatePill movement={movement} />;
  if (movement.close && movement.close.state !== 'linked' && movement.status !== 'ignored') {
    const { payments } = movement.close;
    if (closeReady(movement.close)) {
      const refs = payments.map(payment => payment.invoiceRef).join(', ');
      if (!open) return <span className={info} title={`Já confirmado. Falta ligar: ${refs}`}>Confirmar {payments.length === 1 ? 'a fatura' : `${payments.length} faturas`}</span>;
      return <span className={good} title={`Pagamentos do site que somam este valor: ${refs}`}>{payments.length === 1 ? payments[0].invoiceRef : `${payments.length} faturas`}</span>;
    }
    if (open) return <span className={cx(BADGE, 'bg-orange-500/10 text-orange-700')}>{movement.close.state === 'matched' ? 'Falta uma fatura' : 'Escolher pagamentos'}</span>;
  }
  if (open && movement.appInvoiceRef) {
    return <span className={good} title="Ligada ao pagamento registado no site; a fatura já foi emitida pela app.">{movement.appInvoiceRef}</span>;
  }
  if (open && movement.appInvoiceState === 'failed') {
    return <span className={cx(BADGE, 'bg-rose-500/10 text-rose-700')} title="Vê o motivo em Faturação.">A fatura não saiu</span>;
  }
  if (open && movement.appInvoiceState === 'processing') {
    return <span className={info} title="Já está a sair. Não a emitas noutro sítio.">Fatura na fila</span>;
  }
  if (open && movement.suggestion?.confidence === 'manual' && movement.suggestion.invoiceRef) {
    return <span className={good} title={movement.suggestion.reason}>{movement.suggestion.invoiceRef}</span>;
  }
  if (open && movement.suggestion?.confidence === 'learned' && movement.amount > 0) {
    return <span className={info} title={movement.suggestion.reason}>Pagador conhecido</span>;
  }
  if (open && ['likely', 'manual_likely'].includes(movement.suggestion?.confidence || '') && movement.suggestion?.invoiceRef) {
    return <span className={info} title={movement.suggestion.reason}>Provável {movement.suggestion.invoiceRef}</span>;
  }
  if (open && movement.suggestion?.confidence === 'ambiguous') {
    return <span className={cx(BADGE, 'bg-orange-500/10 text-orange-700')} title={movement.suggestion.reason}>{movement.suggestion.invoiceRefs.length} faturas possíveis</span>;
  }
  return <StatePill movement={movement} />;
}
