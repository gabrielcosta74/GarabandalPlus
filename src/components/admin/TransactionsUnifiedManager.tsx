"use client";

import { useCallback, useEffect, useMemo, useState } from 'react';
import { format } from 'date-fns';
import { pt } from 'date-fns/locale';
import { ArrowDown, ArrowUp, Repeat } from 'lucide-react';
import {
  CATEGORY_LABELS, DEFAULT_FILTERS, dateRange, ignoresPeriod, inPeriod, inView, invoiceState, matchesFilters, paymentGroup, paymentState, received, whatWasPaid,
  type AdminTransaction, type TransactionCategory, type TransactionView,
} from '../../lib/admin-transactions';
import { supabaseBrowser } from '../../lib/supabase-browser';
import PaymentMark from './PaymentMark';
import SelectField from './SelectField';
import TransactionDrawer from './TransactionDrawer';
import { ActiveFilters, FilterMenu, PeriodPicker, clearFilters, receivedLabel } from './TransactionFilters';
import { BUTTON, FIELD, FONT, TONES, money } from './transaction-style';

type Sort = { key: 'created_at' | 'amount'; direction: 'asc' | 'desc' };

const VIEWS: [TransactionView, string][] = [
  ['all', 'Todas'], ['monthly', 'Mensais'], ['pending', 'Por confirmar'], ['invoices', 'Faturas por resolver'], ['failed', 'Falhados'],
];

const dayOf = ({ created_at }: AdminTransaction) => {
  const date = new Date(created_at);
  return format(date, date.getFullYear() === new Date().getFullYear() ? 'd MMM' : 'd MMM yyyy', { locale: pt });
};
const timeOf = (row: AdminTransaction) => (row.date_is_approximate ? 'aproximada' : format(new Date(row.created_at), 'HH:mm'));
const rowKey = (row: AdminTransaction) => `${row.category}-${row.id}`;

function exportCsv(rows: AdminTransaction[]) {
  const headers = [
    'Data', 'Data Aproximada', 'Categoria', 'Descricao', 'Detalhe', 'Descricao Reduniq', 'Referencia', 'ID Transacao', 'Token', 'Nome', 'Email', 'NIF',
    'Valor Base', 'Total Cobrado', 'Moeda', 'Provider', 'Metodo', 'Metodo Gravado', 'Estado', 'Ambiente FACT', 'Estado FACT', 'Serie FACT', 'Tipo Documento',
    'Numero FACT', 'Emitido Em', 'Email Fiscal Enviado Em',
  ];
  const lines = rows.map((row) => [
    format(new Date(row.created_at), 'yyyy-MM-dd HH:mm'), row.date_is_approximate ? 'Sim' : 'Nao', CATEGORY_LABELS[row.category], row.subject || '-', row.subject_detail || '-',
    row.gateway_description || '-', row.external_reference || row.reference, row.gateway_transaction_id || '-', row.payment_token || '-',
    row.customer_name || '-', row.customer_email || '-', row.customer_nif || '-', row.amount, row.charged_amount ?? row.amount, row.currency, row.provider || '-',
    row.monthly?.card || row.payment_method.label, row.method || '-', paymentState(row.status).label, row.factpt_document?.environment || '-',
    row.factpt_document?.status || (row.manual_fiscal_record || row.legacy_invoice_sent_at ? 'emitida_manualmente' : 'sem_registo'),
    row.factpt_document?.series_code || '-', row.factpt_document?.document_type || '-', row.factpt_document?.factpt_number || '-',
    row.factpt_document?.issued_at || '-', row.factpt_document?.email_sent_at || '-',
  ]);
  // Descrições podem conter ";" ou aspas (nomes de artigos, títulos de viagens).
  const cell = (value: unknown) => `"${String(value ?? '').replace(/"/g, '""').replace(/[\r\n]+/g, ' ')}"`;
  const text = [headers, ...lines].map((line) => line.map(cell).join(';')).join('\n');
  const url = URL.createObjectURL(new Blob(['\uFEFF', text], { type: 'text/csv;charset=utf-8;' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `transacoes_${format(new Date(), 'yyyyMMdd_HHmm')}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

export default function TransactionsUnifiedManager() {
  const [transactions, setTransactions] = useState<AdminTransaction[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [sort, setSort] = useState<Sort>({ key: 'created_at', direction: 'desc' });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  const load = useCallback(async () => {
    if (!supabaseBrowser) return;
    try {
      const { data: { session } } = await supabaseBrowser.auth.getSession();
      if (!session) return setError('A sessão acabou. Entra outra vez.');
      const response = await fetch('/api/admin/transactions/consolidated', { headers: { Authorization: `Bearer ${session.access_token}` } });
      if (!response.ok) throw new Error(`API ${response.status}`);
      setTransactions((await response.json()).transactions ?? []);
      setUpdatedAt(new Date());
      setError(null);
    } catch (problem) {
      console.error('Error fetching transactions:', problem);
      setError('Não foi possível carregar as transações.');
    }
  }, []);

  useEffect(() => {
    void load();
    const timer = setInterval(load, 120_000);
    return () => clearInterval(timer);
  }, [load]);

  useEffect(() => { setPage(1); }, [filters, sort, pageSize]);

  const { sum, counts, rows, otherDates } = useMemo(() => {
    const all = transactions ?? [];
    const range = dateRange(filters);
    const matching = all.filter((row) => matchesFilters(row, filters));
    const current = matching.filter((row) => inPeriod(row, range));
    const forView = (view: TransactionView) => (ignoresPeriod(view) ? matching : current).filter((row) => inView(row, view));
    const list = forView(filters.view);
    const factor = sort.direction === 'asc' ? 1 : -1;
    return {
      sum: received(all.filter((row) => inPeriod(row, range))),
      counts: Object.fromEntries(VIEWS.map(([view]) => [view, forView(view).length])) as Record<TransactionView, number>,
      rows: list.sort((a, b) => factor * (sort.key === 'amount' ? a.amount - b.amount : Date.parse(a.created_at) - Date.parse(b.created_at))),
      otherDates: filters.search.trim() ? matching.filter((row) => inView(row, filters.view)).length - list.length : 0,
    };
  }, [transactions, filters, sort]);

  const loading = !transactions && !error;
  const pages = Math.max(1, Math.ceil(rows.length / pageSize));
  const currentPage = Math.min(page, pages);
  const visible = rows.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const open = openKey ? transactions?.find((row) => rowKey(row) === openKey) : null;
  const everyDate = () => setFilters((current) => ({ ...current, datePreset: 'all', dateFrom: '', dateTo: '' }));
  const sortBy = (key: Sort['key']) => setSort((current) => ({ key, direction: current.key === key && current.direction === 'desc' ? 'asc' : 'desc' }));

  return (
    <div className={`${FONT} text-[15px] leading-[1.45] text-ink tabular-nums`}>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 className="text-[28px] font-bold leading-tight tracking-[-0.025em]">Transações</h2>
        <div className="flex flex-wrap items-center gap-2.5">
          <PeriodPicker filters={filters} setFilters={setFilters} />
          <button type="button" onClick={() => exportCsv(rows)} disabled={!rows.length} className={BUTTON}>Exportar</button>
        </div>
      </div>

      {error && (
        <div role="alert" className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-1 font-semibold text-red-700">
          {error}
          <button type="button" onClick={load} className="min-h-11 cursor-pointer font-semibold! text-brand-700 hover:underline">Tentar outra vez</button>
        </div>
      )}

      <div className="mt-9 flex flex-wrap items-end gap-x-16 gap-y-7">
        <div>
          <p className="font-medium text-muted">{receivedLabel(filters)}</p>
          <p className="mt-1 text-[40px] font-bold leading-[1.05] tracking-[-0.045em] sm:text-[52px]">{transactions ? money(sum.total) : <Bar className="h-12 w-56" />}</p>
        </div>
        <dl className="grid grid-cols-2 gap-x-11 gap-y-5 pb-1 sm:flex sm:flex-wrap">
          {(Object.keys(CATEGORY_LABELS) as TransactionCategory[]).map((category) => (
            <div key={category}>
              <dt className="text-muted">{CATEGORY_LABELS[category]}</dt>
              <dd className="mt-0.5 text-lg font-semibold tracking-[-0.015em]">{transactions ? money(sum.byCategory[category] / 100) : <Bar className="mt-1.5 h-4 w-20" />}</dd>
            </div>
          ))}
        </dl>
      </div>

      <div className="mt-10 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-b border-line">
        <div className="-mb-px flex max-w-full gap-7 overflow-x-auto [scrollbar-width:none]">
          {VIEWS.map(([view, label]) => {
            const active = filters.view === view;
            return (
              <button
                key={view} type="button" aria-pressed={active} onClick={() => setFilters((current) => ({ ...current, view }))}
                className={`h-12 shrink-0 cursor-pointer whitespace-nowrap border-b-2 font-semibold! outline-none transition-colors focus-visible:bg-paper ${active ? 'border-ink text-ink' : 'border-transparent text-muted hover:text-ink'}`}
              >
                {label}{transactions && <span className="ml-1.5 font-medium text-muted">{counts[view]}</span>}
              </button>
            );
          })}
        </div>
        <div className="flex w-full items-center gap-2 pb-2 sm:w-auto sm:flex-1 sm:justify-end">
          <input
            type="search" aria-label="Pesquisar transações" placeholder="Nome, email, NIF ou referência" value={filters.search}
            onChange={(event) => setFilters((current) => ({ ...current, search: event.target.value }))}
            className={`${FIELD} min-w-0 flex-1 placeholder:text-muted sm:max-w-[290px]`}
          />
          <FilterMenu filters={filters} setFilters={setFilters} />
        </div>
      </div>

      <ActiveFilters filters={filters} setFilters={setFilters} />
      {ignoresPeriod(filters.view) && rows.length > 0 && <p className="pb-1 pt-4 text-muted">De todas as datas</p>}

      {loading ? <Skeleton /> : rows.length === 0 ? (
        !error && <Empty view={filters.view} otherDates={otherDates} onEveryDate={everyDate} onClear={() => setFilters(clearFilters)} filtered={JSON.stringify(clearFilters(filters)) !== JSON.stringify(filters)} />
      ) : (
        <>
          <ul className="md:hidden">
            {visible.map((row) => <MobileRow key={rowKey(row)} row={row} onOpen={() => setOpenKey(rowKey(row))} />)}
          </ul>
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[860px] text-left">
              <thead className="text-[13px] text-muted">
                <tr className="border-b border-line/70 [&>th]:py-3 [&>th]:font-medium">
                  <th scope="col" className="w-[36%] pr-4">Pessoa</th>
                  <th scope="col" className="w-[20%] px-4">Método</th>
                  <th scope="col" className="w-[19%] px-4">Fatura</th>
                  <SortHeader label="Data" column="created_at" sort={sort} onSort={sortBy} className="w-[11%] px-4" />
                  <SortHeader label="Valor" column="amount" sort={sort} onSort={sortBy} className="w-[14%] pl-4 text-right" />
                </tr>
              </thead>
              <tbody>
                {visible.map((row) => <Row key={rowKey(row)} row={row} onOpen={() => setOpenKey(rowKey(row))} />)}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 pt-5 text-sm text-muted">
            <p>
              {(currentPage - 1) * pageSize + 1} a {Math.min(currentPage * pageSize, rows.length)} de {rows.length}, {money(received(rows).total)} recebidos
              {otherDates > 0 && <button type="button" onClick={everyDate} className="ml-3 cursor-pointer font-semibold! text-brand-700 hover:underline">Ver mais {otherDates} noutras datas</button>}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              {updatedAt && <span className="mr-2">Atualizado às {format(updatedAt, 'HH:mm')}</span>}
              <SelectField aria-label="Linhas por página" value={pageSize} onChange={(event) => setPageSize(Number(event.target.value))} className="font-semibold!">
                {[25, 50, 100, 250].map((size) => <option key={size} value={size}>{size} por página</option>)}
              </SelectField>
              {pages > 1 && (
                <>
                  <button type="button" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)} className={BUTTON}>Anterior</button>
                  <button type="button" disabled={currentPage === pages} onClick={() => setPage(currentPage + 1)} className={BUTTON}>Seguinte</button>
                </>
              )}
            </div>
          </div>
        </>
      )}

      {open && <TransactionDrawer key={openKey} transaction={open} onClose={() => setOpenKey(null)} onChanged={load} />}
    </div>
  );
}

function SortHeader({ label, column, sort, onSort, className }: { label: string; column: Sort['key']; sort: Sort; onSort: (key: Sort['key']) => void; className: string }) {
  const active = sort.key === column;
  const Arrow = sort.direction === 'asc' ? ArrowUp : ArrowDown;
  return (
    <th scope="col" aria-sort={active ? (sort.direction === 'asc' ? 'ascending' : 'descending') : 'none'} className={className}>
      <button type="button" onClick={() => onSort(column)} className={`inline-flex cursor-pointer items-center gap-1 font-medium hover:text-ink ${active ? 'text-ink' : ''}`}>
        {label}{active && <Arrow className="h-3.5 w-3.5" aria-hidden="true" />}
      </button>
    </th>
  );
}

const Monthly = () => (
  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-brand-50 py-0.5 pl-2 pr-2.5 text-[13px] font-semibold text-brand-700">
    <Repeat className="h-3 w-3" strokeWidth={2.4} aria-hidden="true" />Mensal
  </span>
);

function Row({ row, onOpen }: { row: AdminTransaction; onOpen: () => void }) {
  const invoice = invoiceState(row);
  const state = paymentState(row.status);
  const what = whatWasPaid(row);
  return (
    <tr onClick={onOpen} className="cursor-pointer border-b border-line/70 align-middle transition-colors last:border-0 hover:bg-paper/70 [&>*]:py-3">
      <th scope="row" className="max-w-0 pr-4 font-normal">
        <div className="flex items-center gap-2.5">
          <button type="button" onClick={(event) => { event.stopPropagation(); onOpen(); }} className="min-w-0 cursor-pointer truncate text-left font-semibold! underline-offset-[3px] hover:underline">{row.customer_name || 'Anónimo'}</button>
          {row.monthly && <Monthly />}
        </div>
        <div className="truncate text-sm text-muted" title={what}>{what}</div>
      </th>
      <td className="px-4"><div className="flex items-center gap-3"><PaymentMark method={row.payment_method.key} />{row.payment_method.label}</div></td>
      <td className="px-4">
        <div className={invoice.tone === 'normal' ? 'font-medium' : TONES[invoice.tone]}>{invoice.label}</div>
        {invoice.note && <div className="text-sm text-muted">{invoice.note}</div>}
      </td>
      <td className="whitespace-nowrap px-4"><div>{dayOf(row)}</div><div className="text-sm text-muted">{timeOf(row)}</div></td>
      <td className="whitespace-nowrap pl-4 text-right">
        <div className={`text-base font-semibold tracking-[-0.01em] ${paymentGroup(row.status) === 'failed' ? 'text-muted' : ''}`}>{money(row.amount, row.currency)}</div>
        <div className={`text-sm ${TONES[state.tone]}`}>{state.label}</div>
      </td>
    </tr>
  );
}

function MobileRow({ row, onOpen }: { row: AdminTransaction; onOpen: () => void }) {
  const invoice = invoiceState(row);
  const state = paymentState(row.status);
  return (
    <li className="border-b border-line/70 last:border-0">
      <button type="button" onClick={onOpen} className="flex w-full items-start gap-3 py-4 text-left">
        <PaymentMark method={row.payment_method.key} />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2"><span className="truncate font-semibold">{row.customer_name || 'Anónimo'}</span>{row.monthly && <Monthly />}</span>
          <span className="line-clamp-2 text-sm text-muted">{whatWasPaid(row)}</span>
          <span className={`block text-sm ${TONES[invoice.tone]}`}>{invoice.label}</span>
        </span>
        <span className="shrink-0 text-right">
          <span className={`block font-semibold ${paymentGroup(row.status) === 'failed' ? 'text-muted' : ''}`}>{money(row.amount, row.currency)}</span>
          <span className="block text-sm text-muted">{dayOf(row)}</span>
          {state.label !== 'Pago' && <span className={`block text-sm ${TONES[state.tone]}`}>{state.label}</span>}
        </span>
      </button>
    </li>
  );
}

const NOTHING: Record<TransactionView, string> = {
  all: 'Sem transações neste período', monthly: 'Sem donativos mensais neste período', pending: 'Nada por confirmar',
  invoices: 'Todas as faturas estão em ordem', failed: 'Nenhum pagamento falhado neste período',
};

function Empty({ view, otherDates, filtered, onEveryDate, onClear }: { view: TransactionView; otherDates: number; filtered: boolean; onEveryDate: () => void; onClear: () => void }) {
  return (
    <div className="py-20 text-center">
      <p className="text-lg font-semibold">{filtered ? 'Nada corresponde ao que procuras' : NOTHING[view]}</p>
      {filtered && (
        <button type="button" onClick={otherDates > 0 ? onEveryDate : onClear} className={`${BUTTON} mt-5`}>
          {otherDates > 0 ? `Ver ${otherDates} noutras datas` : 'Limpar filtros'}
        </button>
      )}
    </div>
  );
}

const Bar = ({ className }: { className: string }) => <span className={`block animate-pulse rounded-md bg-paper motion-reduce:animate-none ${className}`} />;

function Skeleton() {
  return (
    <div role="status" aria-label="A carregar as transações">
      {Array.from({ length: 8 }, (_, index) => (
        <div key={index} className="flex items-center justify-between gap-6 border-b border-line/70 py-4">
          <div className="space-y-2"><Bar className="h-4 w-40" /><Bar className="h-3.5 w-56 max-w-full" /></div>
          <Bar className="h-8 w-28 max-md:hidden" /><Bar className="h-4 w-20" />
        </div>
      ))}
    </div>
  );
}
