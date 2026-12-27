'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import type { MonthlyAdminDetail, MonthlyAdminRow } from '../../api/admin/donations/monthly/route';
import { monthlyCardName } from '../../../lib/donation-monthly';
import { day, money, situation } from './MonthlyDonations';

export const cardLabel = (card: MonthlyAdminRow['card']) => monthlyCardName(card) ?? 'Cartão';

type Charge = MonthlyAdminDetail['charges'][number];

const STATES: Record<string, [label: string, tone: string]> = {
  paid: ['Pago', 'text-green-700'],
  scheduled: ['Marcado', 'text-blue-700'],
  creating: ['A marcar', 'text-gray-600'],
  pending: ['À espera do pagamento', 'text-gray-600'],
  review: ['Por rever na Reduniq', 'text-red-700'],
  failed: ['Não pago', 'text-red-700'],
  cancelled: ['Anulado', 'text-gray-600'],
};

function Invoice({ charge }: { charge: Charge }) {
  if (charge.state !== 'paid') return null;
  if (!charge.recorded) return <span className="text-gray-600">Donativo a ser registado</span>;
  const { invoice } = charge;
  if (invoice?.issued) {
    const label = `Fatura ${invoice.number ?? 'emitida'}`;
    return invoice.url
      ? <a href={invoice.url} target="_blank" rel="noopener noreferrer" className="font-semibold text-blue-700 underline-offset-4 hover:underline">{label}</a>
      : <span>{label}</span>;
  }
  return invoice?.failed
    ? <Link href="/admin/faturacao" className="font-semibold text-red-700 underline-offset-4 hover:underline">Fatura com erro</Link>
    : <span className="text-gray-600">Fatura por emitir</span>;
}

/** Painel lateral: quem é, como paga e todas as cobranças. */
export default function MonthlyDetail({ row, busy, read, onCancel, onClose }: {
  row: MonthlyAdminRow;
  busy: boolean;
  read: (id: string) => Promise<MonthlyAdminDetail>;
  onCancel: () => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [detail, setDetail] = useState<MonthlyAdminDetail | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  // Volta a ler quando a linha muda, por exemplo depois de cancelar.
  useEffect(() => {
    let current = true;
    read(row.id).then((next) => { if (current) setDetail(next); }, (problem) => { if (current) setError(problem.message); });
    return () => { current = false; };
  }, [read, row]);

  const { label, tone, help } = situation(row);
  const facts = [
    ['Método', `${cardLabel(row.card)}, pela Reduniq${row.card?.expires ? `. Válido até ${row.card.expires}` : ''}`],
    ['Próxima cobrança', row.nextChargeOn ? `${day(row.nextChargeOn)}${row.scheduled ? ', já marcada' : ', por marcar'}` : 'Nenhuma'],
    ['Recebido', `${money(row.totalCents)} em ${row.payments} ${row.payments === 1 ? 'donativo' : 'donativos'}`],
    ['Começou', day(row.startedOn)],
    ...(detail ? [['Morada', detail.donor.address], ['NIF na fatura', detail.donor.nif || 'Não pediu']] : []),
  ];

  return (
    <dialog
      ref={dialog}
      aria-labelledby="monthly-detail"
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}
      className="m-0 ml-auto h-dvh max-h-none w-full max-w-lg overflow-y-auto overscroll-contain bg-white p-0 text-gray-900 shadow-2xl backdrop:bg-gray-900/40"
    >
      <div className="p-6 sm:p-8">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 id="monthly-detail" className="text-2xl font-bold tracking-tight">{row.name}</h2>
            <a href={`mailto:${row.email}`} className="text-sm text-blue-700 underline-offset-4 [overflow-wrap:anywhere] hover:underline">{row.email}</a>
          </div>
          <button type="button" onClick={onClose} className="-mr-3 min-h-10 shrink-0 rounded-lg px-3 text-sm font-semibold text-gray-700 hover:bg-gray-100">Fechar</button>
        </div>

        <p className="mt-6 text-3xl font-bold tracking-tight tabular-nums">{money(row.amountCents)} <span className="text-base font-normal text-gray-600">{row.test ? 'de teste' : 'por mês'}</span></p>
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${tone}`}>{label}</span>
          {help && <span className="text-sm text-gray-600">{help}</span>}
        </div>

        <dl className="mt-6 divide-y divide-gray-100 border-y border-gray-100 text-sm">
          {facts.map(([name, value]) => (
            <div key={name} className="flex justify-between gap-6 py-3">
              <dt className="shrink-0 text-gray-600">{name}</dt>
              <dd className="min-w-0 text-right font-medium">{value}</dd>
            </div>
          ))}
        </dl>

        <h3 className="mt-8 text-lg font-bold">Histórico de cobranças</h3>
        {error && <p role="alert" className="mt-3 font-semibold text-red-700">{error}</p>}
        {!detail && !error && <p role="status" className="mt-3 text-gray-600">A carregar…</p>}
        <ol className="mt-2 divide-y divide-gray-100 text-sm">
          {detail?.charges.map((charge) => {
            const [state, color] = STATES[charge.state] ?? [charge.state, 'text-gray-600'];
            return (
              <li key={charge.id} className="py-4">
                <div className="flex justify-between gap-4 font-semibold tabular-nums">
                  <span>{day(charge.on)}</span>
                  <span>{money(charge.amountCents)}</span>
                </div>
                <div className="mt-1 flex flex-wrap justify-between gap-x-4">
                  <span className="text-gray-600">{charge.how}</span>
                  <span className={`font-semibold ${color}`}>{state}</span>
                </div>
                <div className="mt-1"><Invoice charge={charge} /></div>
                <p className="mt-1 select-all text-xs text-gray-500 [overflow-wrap:anywhere]">{charge.reference}</p>
              </li>
            );
          })}
        </ol>

        {['active', 'past_due'].includes(row.status) && !row.cancelling && (
          <button type="button" disabled={busy} onClick={onCancel} className="mt-6 min-h-12 w-full rounded-xl border border-red-200 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50">
            {busy ? 'A cancelar…' : 'Cancelar donativo mensal'}
          </button>
        )}
      </div>
    </dialog>
  );
}
