"use client";

import { useMemo } from 'react';

import { formatEur, formatPeriod } from '../../../lib/ledger/format';
import { monthBalances } from './month-balances';
import type { LedgerMovement } from './types';

export const monthName = (period: string | null) => (period ? formatPeriod(period).split(' ')[0].toLowerCase() : 'o mês');

/** The month at a glance: how much is left to do, and the four numbers that have to match the bank. */
export default function MonthSummary({ period, left, closed, movements, monthBalance, openByPeriod, onPick }: {
  period: string | null;
  left: number;
  closed: boolean;
  movements: LedgerMovement[];
  monthBalance: { opening: number; closing: number } | null;
  openByPeriod: Record<string, number>;
  onPick: (period: string) => void;
}) {
  const balances = useMemo(() => monthBalances(movements, monthBalance), [movements, monthBalance]);
  const others = Object.entries(openByPeriod).filter(([item, count]) => item !== period && count > 0).sort(([a], [b]) => a.localeCompare(b));
  return (
    <div>
      <div className="flex flex-wrap items-end gap-x-16 gap-y-6">
        <div>
          <p className="font-medium text-zinc-500">{closed ? formatPeriod(period) : `Para fechar ${monthName(period)}`}</p>
          <p aria-live="polite" className="mt-1 text-[44px] font-bold leading-[1.05] tracking-[-0.045em] text-zinc-900 sm:text-[52px]">
            {closed ? 'Fechado' : left === 0 ? 'Pronto' : left === 1 ? 'Falta 1' : `Faltam ${left}`}
          </p>
        </div>
        {balances && (
          <dl className="grid grid-cols-2 gap-x-11 gap-y-4 pb-1 sm:flex sm:flex-wrap">
            <Figure label="Saldo inicial" value={formatEur(balances.opening)} />
            <Figure label="Entrou" value={formatEur(balances.income, { signed: true })} />
            <Figure label="Saiu" value={formatEur(balances.expenses)} />
            <Figure label="Saldo final" value={formatEur(balances.closing)} />
          </dl>
        )}
      </div>
      {balances && !balances.matches && <p className="mt-4 font-medium text-rose-700">O saldo não bate com o banco: as contas dão {formatEur(balances.computed)}.</p>}
      {others.length > 0 && (
        <p className="mt-4 text-zinc-500">
          Outros meses por resolver:{' '}
          {others.map(([item, count], index) => (
            <span key={item}>
              {index > 0 && ', '}
              <button type="button" onClick={() => onPick(item)} className="-my-2 rounded-sm py-2 font-semibold! text-brand-700 underline-offset-[3px] outline-none hover:underline focus-visible:ring-2 focus-visible:ring-brand">{monthName(item)} ({count})</button>
            </span>
          ))}
        </p>
      )}
    </div>
  );
}

function Figure({ label, value }: { label: string; value: string }) {
  return <div><dt className="text-zinc-500">{label}</dt><dd className="mt-0.5 whitespace-nowrap text-lg font-semibold tracking-[-0.015em] text-zinc-900">{value}</dd></div>;
}
