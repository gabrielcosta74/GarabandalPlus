"use client";

import type { Dispatch, SetStateAction } from 'react';
import { Popover, PopoverButton, PopoverPanel } from '@headlessui/react';
import { X } from 'lucide-react';
import { CATEGORY_LABELS, DEFAULT_FILTERS, type DatePreset, type TransactionFilters as Filters } from '../../lib/admin-transactions';
import { PAYMENT_METHOD_LABELS, type PaymentMethodKey } from '../../lib/payment-method';
import SelectField from './SelectField';
import { BUTTON, FIELD } from './transaction-style';

type Props = { filters: Filters; setFilters: Dispatch<SetStateAction<Filters>> };

const month = (offset: number) => {
  const now = new Date();
  const name = new Date(now.getFullYear(), now.getMonth() + offset, 1).toLocaleDateString('pt-PT', { month: 'long', year: 'numeric' });
  return (name[0].toUpperCase() + name.slice(1)).replace(' de ', ' ');
};

const PERIODS: [DatePreset, () => string][] = [
  ['this_month', () => month(0)], ['last_month', () => month(-1)], ['today', () => 'Hoje'], ['last7', () => 'Últimos 7 dias'],
  ['last30', () => 'Últimos 30 dias'], ['this_year', () => 'Este ano'], ['all', () => 'Sempre'], ['custom', () => 'Escolher datas'],
];

/** «Recebido em dezembro», «Recebido nos últimos 7 dias»… */
export function receivedLabel({ datePreset }: Filters) {
  const name = (offset: number) => month(offset).split(' ')[0].toLowerCase();
  return {
    this_month: `Recebido em ${name(0)}`, last_month: `Recebido em ${name(-1)}`, today: 'Recebido hoje', last7: 'Recebido nos últimos 7 dias',
    last30: 'Recebido nos últimos 30 dias', this_year: 'Recebido este ano', all: 'Recebido desde sempre', custom: 'Recebido entre estas datas',
  }[datePreset];
}

export function PeriodPicker({ filters, setFilters }: Props) {
  const date = (key: 'dateFrom' | 'dateTo', label: string) => (
    <input
      type="date" aria-label={label} value={filters[key]} className={FIELD}
      min={key === 'dateTo' ? filters.dateFrom || undefined : undefined} max={key === 'dateFrom' ? filters.dateTo || undefined : undefined}
      onChange={(event) => setFilters((current) => ({ ...current, [key]: event.target.value }))}
    />
  );
  return (
    <>
      <SelectField
        aria-label="Período" value={filters.datePreset} className="font-semibold!"
        onChange={(event) => setFilters((current) => ({ ...current, datePreset: event.target.value as DatePreset, dateFrom: '', dateTo: '' }))}
      >
        {PERIODS.map(([value, label]) => <option key={value} value={value}>{label()}</option>)}
      </SelectField>
      {filters.datePreset === 'custom' && <>{date('dateFrom', 'Desde')}{date('dateTo', 'Até')}</>}
    </>
  );
}

const METHODS: PaymentMethodKey[] = ['card', 'mbway', 'multibanco', 'pix', 'apple_pay', 'paypal', 'transfer', 'reduniq', 'manual', 'other'];

const SELECTS: { key: 'category' | 'method' | 'fiscalStatus' | 'fiscalSeries' | 'nif'; label: string; options: Record<string, string> }[] = [
  { key: 'category', label: 'Origem', options: { all: 'Todas', ...CATEGORY_LABELS } },
  { key: 'method', label: 'Método', options: { all: 'Todos', ...Object.fromEntries(METHODS.map((key) => [key, PAYMENT_METHOD_LABELS[key]])) } },
  {
    key: 'fiscalStatus', label: 'Fatura', options: {
      all: 'Todas', issued: 'Emitida', manual: 'Emitida à mão', unregistered: 'Sem fatura', pending: 'Por emitir', processing: 'A emitir',
      awaiting_approval: 'Por aprovar', needs_data: 'Faltam dados', failed: 'Erro na emissão', email_failed: 'O email não seguiu',
    },
  },
  { key: 'fiscalSeries', label: 'Série', options: { all: 'Todas', D: 'D, donativos e peregrinações', Q: 'Q, quotas', L: 'L, loja' } },
  { key: 'nif', label: 'NIF', options: { all: 'Com e sem', with_nif: 'Com NIF', without_nif: 'Sem NIF' } },
];

export const clearFilters = (current: Filters): Filters => ({
  ...DEFAULT_FILTERS, view: current.view, datePreset: current.datePreset, dateFrom: current.dateFrom, dateTo: current.dateTo,
});

export function FilterMenu({ filters, setFilters }: Props) {
  return (
    <Popover className="relative">
      <PopoverButton className={BUTTON}>Filtros</PopoverButton>
      <PopoverPanel className="absolute right-0 z-30 mt-2 w-80 max-w-[calc(100vw-3rem)] rounded-2xl border border-line bg-white p-5 shadow-[0_18px_50px_rgba(15,27,51,0.14)]">
        <div className="space-y-3">
          {SELECTS.map(({ key, label, options }) => (
            <label key={key} className="flex items-center justify-between gap-4 text-[15px] text-muted">
              {label}
              <SelectField
                value={filters[key]} className="w-48!"
                onChange={(event) => setFilters((current) => ({ ...current, [key]: event.target.value }))}
              >
                {Object.entries(options).map(([value, text]) => <option key={value} value={value}>{text}</option>)}
              </SelectField>
            </label>
          ))}
          <label className="flex min-h-11 cursor-pointer items-center gap-3 text-[15px] text-ink">
            <input
              type="checkbox" checked={filters.includeFuture} className="h-4 w-4 accent-brand"
              onChange={(event) => setFilters((current) => ({ ...current, includeFuture: event.target.checked }))}
            />
            Incluir quotas com data futura
          </label>
        </div>
      </PopoverPanel>
    </Popover>
  );
}

/** O que está a filtrar a lista. Carregar tira esse filtro. */
export function ActiveFilters({ filters, setFilters }: Props) {
  const active = SELECTS.filter(({ key }) => filters[key] !== 'all').map(({ key, label, options }) => ({ key: key as keyof Filters, text: `${label}: ${options[filters[key]] ?? filters[key]}` }));
  if (filters.includeFuture) active.push({ key: 'includeFuture', text: 'Com datas futuras' });
  if (!active.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-2 pt-4">
      {active.map(({ key, text }) => (
        <button
          key={key} type="button" aria-label={`Tirar filtro ${text}`} onClick={() => setFilters((current) => ({ ...current, [key]: DEFAULT_FILTERS[key] }))}
          className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-full bg-paper pl-3.5 pr-3 text-sm! font-medium! text-ink outline-none hover:bg-line/70 focus-visible:ring-2 focus-visible:ring-brand"
        >
          {text}<X className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
        </button>
      ))}
      <button type="button" onClick={() => setFilters(clearFilters)} className="h-9 cursor-pointer px-2 text-sm! font-semibold! text-brand-700 hover:underline">Limpar</button>
    </div>
  );
}
