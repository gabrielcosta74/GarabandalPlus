'use client';

import { useCallback, useEffect, useState } from 'react';
import MonthlyDetail, { cardLabel } from './MonthlyDetail';
import AdminTable from '../../../components/admin/AdminTable';
import { supabaseBrowser } from '../../../lib/supabase-browser';
import type { MonthlyAdminDetail, MonthlyAdminRow } from '../../api/admin/donations/monthly/route';

export const money = (cents: number) => new Intl.NumberFormat('pt-PT', { style: 'currency', currency: 'EUR' }).format(cents / 100);
export const day = (value: string | null) => (value ? new Date(value.length === 10 ? `${value}T12:00:00` : value).toLocaleDateString('pt-PT') : '—');

/** O que está a acontecer e, se for preciso, o que fazer. */
export function situation(row: MonthlyAdminRow): { label: string; tone: string; help?: string } {
  if (row.cancelling) return { label: 'A cancelar', tone: 'bg-amber-100 text-amber-800', help: 'Pedido recebido. A confirmar com a Reduniq.' };
  if (row.status === 'cancelled') {
    return { label: 'Cancelado', tone: 'bg-gray-100 text-gray-700', help: row.cancelledBy === 'unpaid' ? '30 dias sem pagamento' : row.cancelledBy === 'admin' ? 'Pela equipa' : 'Pelo doador' };
  }
  if (row.problem === 'no_card') return { label: 'Sem cartão', tone: 'bg-gray-100 text-gray-700', help: 'Ficou como donativo único.' };
  if (row.status === 'pending') return { label: 'Por pagar', tone: 'bg-gray-100 text-gray-700', help: 'Abriu o pagamento e ainda não concluiu.' };
  if (row.status === 'failed') return { label: 'Não concluído', tone: 'bg-gray-100 text-gray-700', help: 'Não chegou a pagar. Nada foi cobrado.' };
  if (row.status === 'past_due') return { label: 'Cartão recusado', tone: 'bg-red-100 text-red-700', help: 'O doador recebeu um email para usar outro cartão.' };
  if (row.problem) return { label: 'Por rever', tone: 'bg-red-100 text-red-700', help: 'Confirme esta cobrança no backoffice da Reduniq.' };
  if (row.status === 'active' && !row.scheduled) return { label: 'Ativo', tone: 'bg-green-100 text-green-700', help: 'Próxima cobrança ainda por marcar.' };
  return { label: 'Ativo', tone: 'bg-green-100 text-green-700' };
}

async function request(init?: { id: string }): Promise<MonthlyAdminRow[]> {
  const { data } = await supabaseBrowser.auth.getSession();
  if (!data.session) throw new Error('Sessão expirada. Entre outra vez.');
  const res = await fetch('/api/admin/donations/monthly', {
    method: init ? 'POST' : 'GET',
    headers: { Authorization: `Bearer ${data.session.access_token}`, ...(init ? { 'Content-Type': 'application/json' } : {}) },
    ...(init ? { body: JSON.stringify({ action: 'cancel', id: init.id }) } : {}),
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.error || 'Não foi possível carregar os donativos mensais.');
  return body;
}

async function readDetail(id: string): Promise<MonthlyAdminDetail> {
  const { data } = await supabaseBrowser.auth.getSession();
  if (!data.session) throw new Error('Sessão expirada. Entre outra vez.');
  const res = await fetch(`/api/admin/donations/monthly?id=${id}`, { headers: { Authorization: `Bearer ${data.session.access_token}` } });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.error || 'Não foi possível abrir este donativo.');
  return body;
}

const needsAttention = (row: MonthlyAdminRow) =>
  row.status === 'past_due' || Boolean(row.problem && row.problem !== 'no_card' && !['cancelled', 'failed', 'pending'].includes(row.status));
const unpaid = (row: MonthlyAdminRow) => row.payments === 0 && ['pending', 'failed'].includes(row.status);

const GROUPS = [
  ['all', 'Doadores', (row: MonthlyAdminRow) => !unpaid(row)],
  ['active', 'Ativos', (row: MonthlyAdminRow) => row.status === 'active' && !row.cancelling],
  ['attention', 'Precisam de atenção', needsAttention],
  ['cancelled', 'Cancelados', (row: MonthlyAdminRow) => row.status === 'cancelled' || row.cancelling],
  ['unpaid', 'Não concluídos', unpaid],
] as const;

export default function MonthlyDonations({ initialId = null }: { initialId?: string | null }) {
  const [rows, setRows] = useState<MonthlyAdminRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [group, setGroup] = useState<(typeof GROUPS)[number][0]>('all');
  const [openId, setOpenId] = useState(initialId);

  const run = useCallback(async (init?: { id: string }) => {
    setBusy(true);
    setError(null);
    try {
      setRows(await request(init));
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Erro ao carregar.');
    }
    setBusy(false);
  }, []);

  useEffect(() => { void run(); }, [run]);

  const cancel = (row: MonthlyAdminRow) => {
    if (confirm(`Cancelar o donativo mensal de ${row.name} (${money(row.amountCents)})? O cartão deixa de ser cobrado e a pessoa recebe um email.`)) void run({ id: row.id });
  };

  if (!rows) return <p role={error ? 'alert' : 'status'} className="py-12 text-center text-gray-600">{error ?? 'A carregar…'}</p>;

  const active = rows.filter((row) => row.status === 'active' && !row.cancelling);
  const attention = rows.filter(needsAttention);
  const shown = rows.filter(GROUPS.find(([id]) => id === group)![2]);
  const selected = rows.find((row) => row.id === openId);
  const stats = [
    ['Por mês', money(active.filter((row) => !row.test).reduce((total, row) => total + row.amountCents, 0))],
    ['Doadores ativos', String(active.length)],
    ['Precisam de atenção', String(attention.length)],
    ['Recebido até hoje', money(rows.reduce((total, row) => total + row.totalCents, 0))],
  ];

  const columns = [
    {
      key: 'name', header: 'Doador',
      render: (row: MonthlyAdminRow) => (
        <div>
          <p className="font-bold text-gray-900">{row.name}{row.test && <span className="ml-2 rounded bg-blue-50 px-1.5 py-0.5 text-xs font-semibold text-blue-700">Teste</span>}</p>
          <p className="text-xs text-gray-600">{row.email}</p>
        </div>
      ),
    },
    { key: 'amount', header: 'Por mês', render: (row: MonthlyAdminRow) => <span className="font-bold text-gray-900 tabular-nums">{money(row.amountCents)}</span> },
    {
      key: 'status', header: 'Estado',
      render: (row: MonthlyAdminRow) => {
        const { label, tone, help } = situation(row);
        return (
          <div className="max-w-[240px] whitespace-normal">
            <span className={`inline-block rounded-full px-2.5 py-1 text-xs font-bold ${tone}`}>{label}</span>
            {help && <p className="mt-1 text-xs text-gray-600">{help}</p>}
          </div>
        );
      },
    },
    {
      key: 'method', header: 'Método',
      render: (row: MonthlyAdminRow) => <div><p>{cardLabel(row.card)}</p><p className="text-xs text-gray-600">Reduniq</p></div>,
    },
    { key: 'next', header: 'Próxima cobrança', render: (row: MonthlyAdminRow) => <span className="tabular-nums">{day(row.nextChargeOn)}</span> },
    {
      key: 'total', header: 'Recebido',
      render: (row: MonthlyAdminRow) => (
        <div className="tabular-nums">
          <p className="font-bold text-gray-900">{money(row.totalCents)}</p>
          <p className="text-xs text-gray-600">{row.payments} {row.payments === 1 ? 'donativo' : 'donativos'} desde {day(row.startedOn)}</p>
        </div>
      ),
    },
  ];

  return (
    <>
      <dl className="mb-6 grid grid-cols-2 gap-4 md:grid-cols-4">
        {stats.map(([label, value]) => (
          <div key={label} className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
            <dt className="text-sm text-gray-600">{label}</dt>
            <dd className="mt-1 text-xl font-bold text-gray-900 tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      {error && <p role="alert" className="mb-4 font-semibold text-red-700">{error}</p>}
      <div className="mb-4 flex flex-wrap gap-2">
        {GROUPS.map(([id, label, matches]) => (
          <button
            key={id}
            type="button"
            aria-pressed={group === id}
            onClick={() => setGroup(id)}
            className={`min-h-10 rounded-full border px-4 text-sm font-semibold transition-colors ${group === id ? 'border-gray-900 bg-gray-900 text-white' : 'border-gray-200 bg-white text-gray-700 hover:border-gray-400'}`}
          >
            {label} <span className="tabular-nums">{rows.filter(matches).length}</span>
          </button>
        ))}
      </div>
      {shown.length === 0
        ? <p className="rounded-2xl border border-gray-100 bg-white py-12 text-center text-gray-600">{group === 'all' ? 'Ainda não há donativos mensais.' : 'Nada aqui.'}</p>
        : (
          <AdminTable
            key={group}
            data={shown}
            columns={columns}
            itemsPerPage={15}
            onRowClick={(row: MonthlyAdminRow) => setOpenId(row.id)}
            actions={(row: MonthlyAdminRow) => (
              <button type="button" onClick={() => setOpenId(row.id)} className="min-h-10 rounded-lg px-3 text-sm font-semibold text-blue-700 hover:bg-blue-50">Ver histórico</button>
            )}
          />
        )}
      {selected && (
        <MonthlyDetail key={selected.id} row={selected} busy={busy} read={readDetail} onCancel={() => cancel(selected)} onClose={() => setOpenId(null)} />
      )}
    </>
  );
}
