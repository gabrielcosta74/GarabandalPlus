"use client";

import { useEffect, useMemo, useRef, type ReactNode } from 'react';

import { formatEur, formatPeriod } from '../../../lib/ledger/format';
import { monthBalances } from './month-balances';
import type { LedgerMovement } from './types';
import { cx } from './ui';

export const monthName = (period: string | null) => (period ? formatPeriod(period).split(' ')[0].toLowerCase() : 'o mês');

/** Every month with what is left in it, and the open one in numbers. */
export default function MonthSummary({ period, periods, left, closed, closedPeriods, movements, monthBalance, openByPeriod, onPick, action }: {
  period: string | null;
  periods: string[];
  left: number;
  closed: boolean;
  closedPeriods: string[];
  movements: LedgerMovement[];
  monthBalance: { opening: number; closing: number } | null;
  openByPeriod: Record<string, number>;
  onPick: (period: string) => void;
  /** Closing the month, for who may do it. */
  action?: ReactNode;
}) {
  const balances = useMemo(() => monthBalances(movements, monthBalance), [movements, monthBalance]);
  const strip = useRef<HTMLDivElement>(null);
  // Only the strip moves: scrollIntoView would also pull the page.
  useEffect(() => {
    const box = strip.current;
    const current = box?.querySelector<HTMLElement>('[aria-current]');
    if (box && current) box.scrollLeft = current.offsetLeft - box.offsetLeft - (box.clientWidth - current.offsetWidth) / 2;
  }, [period, periods.length]);

  const done = movements.length - left;
  const thisYear = periods[0]?.slice(0, 4);
  const stateOf = (item: string) => {
    if (item === period ? closed : closedPeriods.includes(item)) return 'fechado';
    const count = item === period ? left : openByPeriod[item] || 0;
    return count ? String(count) : 'pronto';
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div ref={strip} role="group" aria-label="Meses" className="-ml-3 flex min-w-0 max-w-full gap-0.5 overflow-x-auto [scrollbar-width:none] sm:flex-1">
          {periods.map(item => {
            const active = item === period;
            return (
              <button
                key={item} type="button" onClick={() => onPick(item)} aria-current={active ? 'true' : undefined}
                className={cx('h-11 shrink-0 whitespace-nowrap rounded-[10px] px-3 font-semibold! outline-none transition-colors focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand',
                  active ? 'bg-zinc-100 text-zinc-900' : 'text-zinc-600 hover:bg-zinc-50 hover:text-zinc-900')}
              >
                {item.slice(0, 4) === thisYear ? formatPeriod(item).split(' ')[0] : formatPeriod(item)}{' '}
                <span className="font-medium text-zinc-500">{stateOf(item)}</span>
              </button>
            );
          })}
        </div>
        {action}
      </div>

      <div className="mt-5 flex flex-wrap items-end justify-between gap-x-12 gap-y-4">
        <h2 aria-live="polite" className="text-[21px] font-bold leading-tight tracking-[-0.03em] text-zinc-900 sm:text-[32px]">
          {closed ? `${formatPeriod(period)} está fechado` : left === 0 ? `${formatPeriod(period)} está pronto` : `${left === 1 ? 'Falta 1' : `Faltam ${left}`} para fechar ${monthName(period)}`}
        </h2>
        {balances && (
          <dl className="flex flex-wrap justify-between gap-x-4 gap-y-3 max-sm:w-full sm:gap-x-9">
            <Figure label="Saldo inicial" value={formatEur(balances.opening)} className="max-sm:hidden" />
            <Figure label="Entrou" value={formatEur(balances.income, { signed: true })} />
            <Figure label="Saiu" value={formatEur(balances.expenses)} />
            <Figure label="Saldo final" value={formatEur(balances.closing)} />
          </dl>
        )}
      </div>
      {!closed && movements.length > 0 && (
        <div role="progressbar" aria-label={`${done} de ${movements.length} movimentos tratados`} aria-valuemin={0} aria-valuemax={movements.length} aria-valuenow={done} className="mt-5 h-1 overflow-hidden rounded-full bg-zinc-200">
          <div className="h-full rounded-full bg-zinc-900 transition-[width] duration-500 ease-out motion-reduce:transition-none" style={{ width: `${(done / movements.length) * 100}%` }} />
        </div>
      )}
      {balances && !balances.matches && <p className="mt-4 font-medium text-rose-700">O saldo não bate com o banco: as contas dão {formatEur(balances.computed)}.</p>}
    </div>
  );
}

function Figure({ label, value, className }: { label: string; value: string; className?: string }) {
  return <div className={className}><dt className="text-sm text-zinc-500">{label}</dt><dd className="whitespace-nowrap font-semibold tracking-[-0.01em] text-zinc-900">{value}</dd></div>;
}
