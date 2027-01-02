import type { MemberRow } from '../../../lib/admin-members/model';
import { firstRenewal, joinedInDecember } from './text';

export type Tab = 'due' | 'all' | 'left' | 'account';
export type Order = 'number' | 'name' | 'recent' | 'contact';
export type Filters = { tab: Tab | null; situation: string; countries: string[]; years: string[]; order: Order };
export const NO_FILTERS: Filters = { tab: null, situation: '', countries: [], years: [], order: 'number' };

export const isActive = (row: MemberRow) => row.kind === 'ok' || row.kind === 'exempt' || (row.kind === 'due' && !row.lapsed);
export const inTab: Record<Tab, (row: MemberRow) => boolean> = {
  due: (row) => row.kind === 'due',
  all: isActive,
  left: (row) => row.kind === 'left',
  account: (row) => row.kind === 'account',
};
export const TABS: [Tab, string][] = [['due', 'Por pagar'], ['all', 'Todos os membros'], ['left', 'Saíram'], ['account', 'Só têm conta']];

type Test = (row: MemberRow, year: number) => boolean;
export const SITUATIONS: Partial<Record<Tab, [string, string, Test][]>> = {
  due: [
    ['primeira', 'Primeira renovação', firstRenewal],
    ['dezembro', 'Entraram em dezembro', joinedInDecember],
    ['fatura', 'Faltam dados da fatura', (row) => row.needsBilling],
  ],
  all: [
    ['paga', 'Quota paga', (row) => row.kind === 'ok'],
    ['falta', 'Falta pagar', (row) => row.kind === 'due'],
    ['cartao', 'Renovam sozinhos', (row) => row.autopay],
    ['isentos', 'Não pagam quota', (row) => row.kind === 'exempt'],
  ],
};
export const ORDERS: [Order, string][] = [['number', 'Número'], ['name', 'Nome'], ['recent', 'Entraram há menos tempo'], ['contact', 'Sem contacto há mais tempo']];

/** O último aviso ou nota, o que for mais recente. */
export const lastContact = (row: MemberRow) => [row.lastReminder, row.lastNote?.on].filter(Boolean).sort().at(-1) || '';
const SORT: Record<Order, ((a: MemberRow, b: MemberRow) => number) | null> = {
  number: null,
  name: (a, b) => a.name.localeCompare(b.name, 'pt'),
  recent: (a, b) => (b.joinedOn || '').localeCompare(a.joinedOn || ''),
  contact: (a, b) => lastContact(a).localeCompare(lastContact(b)),
};

export const NO_COUNTRY = 'Sem país';
const countryOf = (row: MemberRow) => row.country || NO_COUNTRY;
const yearOf = (row: MemberRow) => row.joinedOn?.slice(0, 4) || '';
const fits = (values: string[], value: string) => !values.length || values.includes(value);
export type Option = { value: string; label: string; count: number };
const tally = (rows: MemberRow[], of: (row: MemberRow) => string) => {
  const totals = new Map<string, number>();
  for (const row of rows) if (of(row)) totals.set(of(row), (totals.get(of(row)) || 0) + 1);
  return [...totals].map(([value, count]): Option => ({ value, label: value, count }));
};

/** As pessoas da lista e as opções que ainda fazem sentido. Cada número conta com os outros filtros ligados. */
export function applyFilters(rows: MemberRow[], tab: Tab, filters: Filters, year: number) {
  const tests = SITUATIONS[tab] || [];
  const chosen = tests.find(([key]) => key === filters.situation)?.[2];
  const scope = rows.filter(inTab[tab]);
  const bySituation = (row: MemberRow) => !chosen || chosen(row, year);
  const byCountry = (row: MemberRow) => fits(filters.countries, countryOf(row));
  const byYear = (row: MemberRow) => fits(filters.years, yearOf(row));
  const places = scope.filter((row) => byCountry(row) && byYear(row));
  const list = places.filter(bySituation);
  const sort = SORT[filters.order];
  return {
    list: sort ? [...list].sort(sort) : list,
    situations: [
      { value: '', label: 'Todos', count: places.length },
      ...tests.map(([value, label, test]): Option => ({ value, label, count: places.filter((row) => test(row, year)).length })),
    ].filter((option) => !option.value || option.count || option.value === filters.situation),
    countries: withChosen(tally(scope.filter((row) => bySituation(row) && byYear(row)), countryOf), filters.countries)
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'pt')),
    years: withChosen(tally(scope.filter((row) => bySituation(row) && byCountry(row)), yearOf), filters.years)
      .sort((a, b) => b.value.localeCompare(a.value)),
  };
}
/** Um filtro ligado nunca desaparece do menu: senão não se conseguia desligar. */
const withChosen = (options: Option[], chosen: string[]) =>
  [...options, ...chosen.filter((value) => !options.some((option) => option.value === value)).map((value) => ({ value, label: value, count: 0 }))];

export const isFiltered = (filters: Filters) => !!filters.situation || !!filters.countries.length || !!filters.years.length;

/** Os filtros vivem no endereço: atualizar a página ou voltar atrás não os perde. */
export function toQuery(filters: Filters): string {
  const query = new URLSearchParams();
  if (filters.tab) query.set('lista', filters.tab);
  if (filters.situation) query.set('situacao', filters.situation);
  for (const country of filters.countries) query.append('pais', country);
  for (const year of filters.years) query.append('desde', year);
  if (filters.order !== 'number') query.set('ordem', filters.order);
  const text = query.toString();
  return text && `?${text}`;
}
export function fromQuery(search: string): Filters {
  const query = new URLSearchParams(search);
  const tab = TABS.find(([key]) => key === query.get('lista'))?.[0] ?? null;
  const order = ORDERS.find(([key]) => key === query.get('ordem'))?.[0] ?? 'number';
  return { tab, order, situation: query.get('situacao') || '', countries: query.getAll('pais'), years: query.getAll('desde').filter((year) => /^\d{4}$/.test(year)) };
}
