"use client";

import Link from 'next/link';
import { Check } from 'lucide-react';

import { categoryLabel } from '../../../lib/ledger/categories';
import { formatDay, formatEur } from '../../../lib/ledger/format';
import { RAIL_NAME, type ClosePayment, type TerminalClose } from '../../../lib/ledger/terminal-close';
import { Pill } from './Steps';
import { cx } from './ui';

const totalCents = (payments: ClosePayment[]) => payments.reduce((sum, payment) => sum + Math.round(payment.amount * 100), 0);

/** What a daily MB WAY / Multibanco sum is made of: each site payment and its FR. */
export default function CloseField({
  close,
  amount,
  picked,
  onToggle,
  disabled,
}: {
  close: TerminalClose;
  amount: number;
  picked: Set<string>;
  onToggle: (id: string) => void;
  disabled: boolean;
}) {
  const { payments, state } = close;
  const choosing = state === 'choose';
  const chosen = choosing ? payments.filter(payment => picked.has(payment.id)) : payments;
  const difference = Math.round(amount * 100) - totalCents(chosen);
  const withoutInvoice = chosen.filter(payment => !payment.invoiceRef);

  return (
    <section aria-label="Pagamentos deste fecho">
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <p className="text-sm font-semibold text-zinc-900">
          {choosing ? 'Que pagamentos estão aqui?' : payments.length === 1 ? '1 pagamento' : `${payments.length} pagamentos`}
        </p>
        <p className="shrink-0 text-xs text-zinc-500">{RAIL_NAME[close.rail]} · {formatDay(close.paidOn)}</p>
      </div>

      {payments.length > 0 && (
        <ul className="divide-y divide-zinc-900/[0.07] rounded-2xl bg-zinc-50 px-4">
          {payments.map(payment => {
            const body = (
              <>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium text-zinc-900">{payment.name || 'Sem nome'}</span>
                  <span className="mt-1 flex items-center gap-1.5 text-xs text-zinc-500">
                    {payment.invoiceRef ? <Pill tone="good">{payment.invoiceRef}</Pill> : <Pill tone="attention">Sem fatura</Pill>}
                    {categoryLabel(payment.kind)}
                  </span>
                </span>
                <span className="shrink-0 font-semibold tabular-nums text-zinc-900">{formatEur(payment.amount)}</span>
              </>
            );
            return (
              <li key={payment.id}>
                {choosing ? (
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={picked.has(payment.id)}
                    disabled={disabled}
                    onClick={() => onToggle(payment.id)}
                    className="flex w-full items-center gap-3 rounded-lg py-3 text-left text-sm outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <span className={cx('flex h-5 w-5 shrink-0 items-center justify-center rounded-md transition-colors', picked.has(payment.id) ? 'bg-zinc-900 text-white' : 'bg-white ring-1 ring-zinc-300')} aria-hidden>
                      {picked.has(payment.id) && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
                    </span>
                    {body}
                  </button>
                ) : <div className="flex items-center gap-3 py-3 text-sm">{body}</div>}
              </li>
            );
          })}
        </ul>
      )}

      {choosing && (
        <p className={cx('mt-2 rounded-xl px-3.5 py-3 text-sm', chosen.length && difference === 0 ? 'bg-emerald-50 text-emerald-800' : 'bg-orange-50 text-orange-800')}>
          {payments.length === 0
            ? <>Não há pagamentos por {RAIL_NAME[close.rail]} registados no site nesse dia.</>
            : chosen.length === 0
              ? 'Não há uma combinação única que dê este valor. Escolha os pagamentos que entraram neste fecho.'
              : difference === 0
                ? 'A soma bate certo com o valor do banco.'
                : `${difference > 0 ? 'Faltam' : 'Passam'} ${formatEur(Math.abs(difference) / 100)} para dar o valor do banco.`}
        </p>
      )}
      {withoutInvoice.length > 0 && (
        <p className="mt-2 text-xs text-zinc-500">
          Falta a fatura de {withoutInvoice.map(payment => payment.name || 'um pagamento').join(', ')}. Resolva-a em <Link href="/admin/faturacao" className="font-semibold underline">Faturação</Link> e volte aqui.
        </p>
      )}
      {state !== 'linked' && (
        <p className="mt-2 text-xs text-zinc-500">Este movimento junta pagamentos feitos no site, que já têm a sua fatura. Confirmar só os liga: não emite nada.</p>
      )}
    </section>
  );
}
