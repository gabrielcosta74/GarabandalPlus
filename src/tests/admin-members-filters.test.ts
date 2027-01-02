import { describe, expect, it } from 'vitest';
import { applyFilters, fromQuery, NO_FILTERS, toQuery } from '../components/admin/members/filters';
import { whatsappLink, whatsappText } from '../components/admin/members/text';
import type { MemberRow } from '../lib/admin-members/model';

const row = (id: string, extra: Partial<MemberRow> = {}): MemberRow => ({
  id, name: `Pessoa ${id}`, number: 1, email: 'a@example.com', phone: '+351912000111', country: 'Portugal', kind: 'due', type: 'regular',
  joinedOn: '2025-05-01', paidUntil: '2027-01-31', paidYears: [2025, 2026], lastPaid: null, failed: null, lastReminder: null, lastNote: null,
  autopay: false, lapsed: false, needsBilling: false, ...extra,
});
const rows = [
  row('a', { lastReminder: '2027-01-01T09:00:00Z' }), row('b', { country: 'Brasil', joinedOn: '2026-12-02', paidYears: [2026] }),
  row('c', { country: 'Brasil', needsBilling: true, lastNote: { on: '2027-01-02T09:00:00Z', text: 'Vai pagar' } }),
  row('d', { kind: 'ok', country: 'Espanha' }), row('e', { kind: 'account', number: null, country: null, joinedOn: null }),
];
const ids = (list: MemberRow[]) => list.map((item) => item.id);
const count = (options: { value: string; count: number }[]) => Object.fromEntries(options.map((option) => [option.value, option.count]));

describe('filtros dos membros', () => {
  it('junta vários países e acerta os números com os outros filtros', () => {
    const all = applyFilters(rows, 'due', NO_FILTERS, 2027);
    expect(ids(all.list)).toEqual(['a', 'b', 'c']);
    expect(count(all.countries)).toEqual({ Brasil: 2, Portugal: 1 });
    const brazil = applyFilters(rows, 'due', { ...NO_FILTERS, countries: ['Brasil'] }, 2027);
    expect(count(brazil.situations)).toMatchObject({ '': 2, primeira: 1, dezembro: 1, fatura: 1 });
    expect(brazil.countries).toHaveLength(2);
    expect(ids(applyFilters(rows, 'due', { ...NO_FILTERS, countries: ['Brasil', 'Portugal'], years: ['2025'] }, 2027).list)).toEqual(['a', 'c']);
  });
  it('um filtro ligado continua no menu mesmo sem ninguém', () => {
    const none = applyFilters(rows, 'due', { ...NO_FILTERS, countries: ['Espanha'], situation: 'fatura' }, 2027);
    expect(none.list).toEqual([]);
    expect(count(none.countries).Espanha).toBe(0);
    expect(none.situations.some((option) => option.value === 'fatura')).toBe(true);
  });
  it('ordena por quem está há mais tempo sem contacto', () => {
    expect(ids(applyFilters(rows, 'due', { ...NO_FILTERS, order: 'contact' }, 2027).list)).toEqual(['b', 'a', 'c']);
  });
  it('guarda e lê os filtros do endereço, sem aceitar valores estranhos', () => {
    const filters = { tab: 'due' as const, situation: 'fatura', countries: ['Brasil', 'São Tomé e Príncipe'], years: ['2025'], order: 'contact' as const };
    expect(fromQuery(toQuery(filters))).toEqual(filters);
    expect(toQuery(NO_FILTERS)).toBe('');
    expect(fromQuery('?lista=x&ordem=y&desde=abc')).toEqual(NO_FILTERS);
  });
});

describe('mensagem de WhatsApp', () => {
  const season = { year: 2027, deadline: '2027-01-31', payUrl: { pt: 'https://site/pt', en: 'https://site/en' } };
  it('fala a língua da pessoa e muda com a situação', () => {
    expect(whatsappText(row('a'), season)).toContain('A sua quota de 2027 ainda está por pagar.');
    expect(whatsappText(row('a', { country: 'Brasil' }), season)).toContain('anuidade de 2027');
    expect(whatsappText(row('a', { country: 'Estados Unidos' }), season)).toContain('renew until 31 January here: https://site/en');
    expect(whatsappText(row('a', { failed: { on: '2026-12-31', method: 'PIX' } }), season)).toContain('não passou');
    expect(whatsappText(row('a', { lapsed: true }), season)).toContain('voltar a ser membro');
    expect(whatsappText(row('a', { email: null }), season)).not.toContain('https://');
    expect(whatsappText(row('a', { kind: 'ok' }), season)).toBe('');
  });
  it('vai dentro da ligação', () => {
    expect(whatsappLink('912000111', 'Portugal', 'Olá, Ana!')).toBe('https://wa.me/351912000111?text=Ol%C3%A1%2C%20Ana!');
  });
});
