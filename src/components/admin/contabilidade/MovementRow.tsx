"use client";

import type { ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';

import { formatDay } from '../../../lib/ledger/format';
import { closeReady } from '../../../lib/ledger/terminal-close';
import type { LedgerMovement } from './types';
import { Amount, BADGE, CategoryPill, IconTile, StatePill, cx, effectiveCategory, movementTitle } from './ui';

/**
 * One bank movement as a list row: icon, who/what with the bank's words in
 * grey, category, state and amount. Hairlines are inset past the icon, so a
 * list reads as one sheet rather than a stack of boxes.
 */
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
        'group/row relative grid cursor-pointer grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1.5 px-5 py-4 outline-none',
        'transition-colors duration-150 ease-out',
        'md:grid-cols-[auto_minmax(0,1fr)_11rem_10rem_8rem_2.25rem] md:gap-x-5',
        // Inset hairline above every row but the first.
        'before:pointer-events-none before:absolute before:left-[76px] before:right-0 before:top-0 before:h-px before:bg-zinc-900/[0.08]',
        'group-first/item:before:hidden',
        active ? 'bg-zinc-900/[0.045]' : 'hover:bg-zinc-900/[0.025] focus-visible:bg-zinc-900/[0.035]',
        movement.status === 'ignored' && 'opacity-55',
      )}
    >
      <IconTile code={code} dashed={tentative} />
      <div className="min-w-0">
        <p className="truncate text-[15px] font-medium tracking-[-0.012em] text-zinc-900">{movementTitle(movement)}</p>
        <p className="mt-0.5 truncate text-[13px] text-zinc-500">
          {showDate && <span className="text-zinc-500">{formatDay(movement.bookingDate)}</span>}
          {showDate && ' · '}
          {payers || movement.description}
        </p>
      </div>
      <div className="hidden min-w-0 md:block">{movement.split ? <SplitPill /> : <CategoryPill code={code} tentative={tentative} />}</div>
      <div className="hidden min-w-0 md:block"><RowBadge movement={movement} /></div>
      <Amount value={movement.amount} className="text-right text-[15px]" />
      <div className="col-span-3 flex items-center justify-between gap-2 pl-[56px] md:col-span-1 md:justify-end md:pl-0">
        <div className="flex min-w-0 items-center gap-3 md:hidden">
          {movement.split ? <SplitPill /> : <CategoryPill code={code} tentative={tentative} />}
          <span className="flex shrink-0"><RowBadge movement={movement} /></span>
        </div>
        {action ?? <ChevronRight className="h-4 w-4 shrink-0 text-zinc-300 transition-[transform,color] duration-150 ease-out group-hover/row:translate-x-0.5 group-hover/row:text-zinc-400" aria-hidden />}
      </div>
    </div>
  );
}

function SplitPill() {
  return <span className="block truncate text-[13.5px] text-zinc-500">Doação + Quota</span>;
}

/**
 * What the cross-check with the site's invoices found, in plain words;
 * otherwise the usual state ("Sem FR ligada", "Completo"…).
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
      if (!open) return <span className={info} title={`Já confirmado. Falta ligar: ${refs}`}>Ligar {payments.length === 1 ? 'a FR' : `${payments.length} FRs`}</span>;
      return <span className={good} title={`Pagamentos do site que somam este valor: ${refs}`}>{payments.length === 1 ? payments[0].invoiceRef : `${payments.length} FRs`}</span>;
    }
    if (open) return <span className={cx(BADGE, 'bg-orange-500/10 text-orange-700')}>{movement.close.state === 'matched' ? 'Falta uma FR' : 'Escolher pagamentos'}</span>;
  }
  if (open && movement.appInvoiceRef) {
    return <span className={good} title="Ligada ao pagamento registado no site; a FR já foi emitida pela app.">{movement.appInvoiceRef} · app</span>;
  }
  if (open && movement.appInvoiceState === 'failed') {
    return <span className={cx(BADGE, 'bg-rose-500/10 text-rose-700')} title="A FR não foi emitida. Reveja-a em Faturação.">FR falhou</span>;
  }
  if (open && movement.appInvoiceState === 'processing') {
    return <span className={info} title="A FR sai dentro de minutos. Não a emita noutro sítio.">FR a ser emitida</span>;
  }
  if (open && movement.suggestion?.confidence === 'manual' && movement.suggestion.invoiceRef) {
    return <span className={good} title={movement.suggestion.reason}>{movement.suggestion.invoiceRef}</span>;
  }
  if (open && movement.suggestion?.confidence === 'learned') {
    return <span className={info} title={movement.suggestion.reason}>Pagador conhecido</span>;
  }
  if (open && ['likely', 'manual_likely'].includes(movement.suggestion?.confidence || '') && movement.suggestion?.invoiceRef) {
    return <span className={info} title={movement.suggestion.reason}>Provável {movement.suggestion.invoiceRef}</span>;
  }
  if (open && movement.suggestion?.confidence === 'ambiguous') {
    return <span className={cx(BADGE, 'bg-orange-500/10 text-orange-700')} title={movement.suggestion.reason}>{movement.suggestion.invoiceRefs.length} FRs possíveis</span>;
  }
  return <StatePill movement={movement} />;
}
