"use client";

import { useMemo } from 'react';

import { formatEur, sumAmounts } from '../../../lib/ledger/format';
import { visualFor } from './theme';
import type { LedgerMovement } from './types';
import { effectiveCategory } from './ui';

type Slice = { key: string; label: string; amount: number; code: string | null };

/** Groups movements by the category group (Doações, Quotas…). */
function slices(movements: LedgerMovement[], sign: 1 | -1): Slice[] {
  const map = new Map<string, Slice>();
  movements
    .filter(m => m.status !== 'ignored' && Math.sign(m.amount) === sign)
    .forEach(m => {
      const code = effectiveCategory(m);
      const visual = visualFor(code);
      const current = map.get(visual.group);
      const amount = Math.abs(m.amount);
      if (current) current.amount = sumAmounts([current.amount, amount]);
      else map.set(visual.group, { key: visual.group, label: visual.group, amount, code });
    });
  return [...map.values()].sort((a, b) => b.amount - a.amount);
}

/** Where the money of the month came from and went. */
export default function CategoryBreakdown({ movements }: { movements: LedgerMovement[] }) {
  const income = useMemo(() => slices(movements, 1), [movements]);
  const expenses = useMemo(() => slices(movements, -1), [movements]);
  return (
    <div className="grid gap-x-14 gap-y-10 lg:grid-cols-2">
      <Breakdown title="De onde veio" items={income} />
      <Breakdown title="Para onde foi" items={expenses} />
    </div>
  );
}

function Breakdown({ title, items }: { title: string; items: Slice[] }) {
  const total = sumAmounts(items.map(item => item.amount));
  const top = items[0]?.amount || 0;
  return (
    <section>
      <h2 className="text-xl font-bold tracking-[-0.02em] text-zinc-900">{title}</h2>
      {items.length === 0 ? <p className="mt-2 text-zinc-500">Nada neste mês.</p> : (
        <ul className="mt-3 border-t border-zinc-200/70">
          {items.map(item => (
            <li key={item.key} className="border-b border-zinc-200/70 py-3.5">
              <div className="flex items-baseline justify-between gap-3">
                <span className="truncate font-medium text-zinc-900">{item.label}</span>
                <span className="shrink-0"><span className="font-semibold text-zinc-900">{formatEur(item.amount)}</span><span className="ml-3 inline-block w-10 text-right text-zinc-500">{total ? Math.round((item.amount / total) * 100) : 0}%</span></span>
              </div>
              <span className="mt-2 block h-1 rounded-full bg-zinc-100"><span className="block h-full rounded-full bg-brand" style={{ width: `${top ? Math.max(1, (item.amount / top) * 100) : 0}%` }} /></span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
