"use client";

import Link from 'next/link';
import { useEffect, useState } from 'react';

import { formatDay, formatEur, sumAmounts } from '../../../lib/ledger/format';
import { salaryMonth, type Payment, type SalaryOverview } from '../../../lib/ledger/salary';
import { demoSalaries } from './demo-data';
import { json } from './files/shared';
import { useToast } from './Toasts';
import type { LedgerMovement } from './types';
import { adminFetch } from './useLedger';
import { ActionButton } from './ui';

/** Inside a salary: the State's part of that month, the total, and papers waiting in the folders. */
export default function SalaryField({ movement, preview, disabled, onLinked, onLeave }: {
  movement: LedgerMovement; preview: boolean; disabled: boolean; onLinked: () => void; /** Going to the page of all salaries. */ onLeave: () => void;
}) {
  const [data, setData] = useState<SalaryOverview | null>(null);
  const [joined, setJoined] = useState<string[]>([]);
  const toast = useToast();
  const { id } = movement;

  useEffect(() => {
    setData(null);
    setJoined([]);
    if (preview) { setData(demoSalaries()); return; }
    let active = true;
    // Extra information: the movement can be filed without it.
    adminFetch('/api/admin/contabilidade/salarios').then((result: SalaryOverview) => { if (active) setData(result); }).catch(() => undefined);
    return () => { active = false; };
  }, [id, preview]);

  const link = async (fileId: string) => {
    try {
      await adminFetch(`/api/admin/contabilidade/ficheiros/${fileId}/ligacoes`, json('POST', { type: 'bank_transaction', targetId: id }));
      return true;
    } catch (linkError) {
      toast({ tone: 'error', title: 'Não foi possível juntar', description: linkError instanceof Error ? linkError.message : undefined });
      return false;
    }
  };

  const period = salaryMonth(movement.bookingDate);
  const month = data?.months.find(item => item.month === period);
  const papers = (data?.loose || []).filter(item => item.month === period && item.kind === 'salary' && item.options.some(option => option.id === id))
    .flatMap(item => item.files).filter(file => !joined.includes(file.id));
  const paid = (payments: Payment[]) => (payments.length
    ? { note: `Saiu a ${payments.map(payment => formatDay(payment.date)).join(' e ')}`, amount: sumAmounts(payments.map(payment => payment.amount)) }
    : { note: 'Ainda não encontrado no banco' });

  return (
    <div className="space-y-4">
      {month && (
        <dl className="divide-y divide-zinc-200/70 border-y border-zinc-200/70">
          <Row label="Segurança Social" {...paid(month.socialSecurity)} />
          <Row label="IRS retido" {...paid(month.tax)} />
          <Row label={month.whole ? 'Custo total do mês' : 'Custo até agora'} amount={month.total} strong />
        </dl>
      )}
      {papers.map(paper => (
        <div key={paper.id} className="flex items-center gap-3">
          <span className="min-w-0 flex-1"><span className="block truncate font-medium text-zinc-900" title={paper.fileName}>{paper.fileName}</span><span className="block text-sm text-zinc-500">Já está nas pastas</span></span>
          <ActionButton
            disabled={disabled} label="Juntar" saving="A juntar" done="Junto" aria-label={`Juntar ${paper.fileName}`}
            action={() => link(paper.id)} onDone={() => { setJoined(list => [...list, paper.id]); onLinked(); }}
          />
        </div>
      ))}
      <Link href={`/admin/contabilidade/salarios${preview ? '?demo=1' : ''}`} onClick={onLeave} className="inline-flex h-11 items-center font-semibold text-zinc-900 underline underline-offset-4">
        Ver salários de todos os meses
      </Link>
    </div>
  );
}

function Row({ label, note, amount, strong }: { label: string; note?: string; amount?: number; strong?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-6 py-2.5 text-[15px]">
      <dt className={strong ? 'font-bold text-zinc-900' : 'text-zinc-900'}>{label}{note && <span className="block text-sm text-zinc-500">{note}</span>}</dt>
      {amount !== undefined && <dd className={`shrink-0 tabular-nums text-zinc-900 ${strong ? 'font-bold' : 'font-medium'}`}>{formatEur(amount)}</dd>}
    </div>
  );
}
