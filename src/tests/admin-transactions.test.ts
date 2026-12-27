import { describe, expect, it } from 'vitest';
import {
  DEFAULT_FILTERS, dateRange, inPeriod, inView, invoiceState, matchesFilters, paymentState, received, whatWasPaid,
  type AdminTransaction, type FactptDocumentSummary,
} from '../lib/admin-transactions';

const row = (over: Partial<AdminTransaction> = {}): AdminTransaction => ({
  id: '1', category: 'donation', reference: 'DON-1', amount: 10, currency: 'EUR', customer_name: 'Ana', customer_email: 'ana@exemplo.test',
  status: 'succeeded', method: 'pix', payment_method: { key: 'pix', label: 'PIX' }, provider: 'Reduniq', created_at: '2026-12-10T12:00:00Z', details_link: '/', ...over,
});
const invoice = (over: Partial<FactptDocumentSummary>) => ({ status: 'issued', environment: 'production', factpt_number: 'FR 2026D/1', email_sent_at: '2026-12-10', ...over }) as FactptDocumentSummary;

describe('Transações do admin', () => {
  it('soma só o que foi pago, por origem e sem erros de arredondamento', () => {
    const sum = received([row({ amount: 0.1 }), row({ amount: 0.2 }), row({ category: 'shop', amount: 5 }), row({ status: 'pending', amount: 99 }), row({ status: 'failed', amount: 99 })]);
    expect(sum).toEqual({ total: 5.3, byCategory: { pilgrimage: 0, donation: 30, quota: 0, shop: 500 } });
  });

  it('separa cada linha pelo separador certo', () => {
    const failed = row({ status: 'canceled' });
    expect(inView(failed, 'all')).toBe(false);
    expect(inView(failed, 'failed')).toBe(true);
    expect(inView(row({ status: 'pending' }), 'pending')).toBe(true);
    expect(inView(row({ factpt_document: invoice({ status: 'failed' }) }), 'invoices')).toBe(true);
    expect(inView(row({ factpt_document: invoice({ status: 'processing' }) }), 'invoices')).toBe(false);
  });

  it('diz o estado em português', () => {
    expect(['succeeded', 'pago', 'verified', 'paid'].map((status) => paymentState(status).label)).toEqual(Array(4).fill('Pago'));
    expect(paymentState('canceled').label).toBe('Cancelado');
    expect(paymentState('failed')).toEqual({ label: 'Não foi pago', tone: 'muted' });
  });

  it('distingue faturas enviadas, por enviar, com erro e feitas à mão', () => {
    expect(invoiceState(row({ factpt_document: invoice({}) }))).toMatchObject({ label: 'FR 2026D/1', note: 'Enviada por email' });
    expect(invoiceState(row({ factpt_document: invoice({ email_sent_at: null }) })).note).toBe('Sem email enviado');
    expect(invoiceState(row({ factpt_document: invoice({ status: 'failed' }) })).tone).toBe('problem');
    expect(invoiceState(row({ manual_fiscal_record: true })).label).toBe('Emitida à mão');
    expect(invoiceState(row({ status: 'pending' })).label).toBe('Por emitir');
  });

  it('o mês passado acaba no último dia e o futuro só entra a pedido', () => {
    const now = new Date(2026, 0, 15, 10);
    const range = dateRange({ ...DEFAULT_FILTERS, datePreset: 'last_month' }, now);
    expect([range.from, range.to]).toEqual([new Date(2025, 11, 1), new Date(2025, 11, 31, 23, 59, 59, 999)]);
    const future = { created_at: new Date(2027, 0, 1, 12).toISOString() };
    expect(inPeriod(future, dateRange({ ...DEFAULT_FILTERS, datePreset: 'all' }, now))).toBe(false);
    expect(inPeriod(future, dateRange({ ...DEFAULT_FILTERS, datePreset: 'all', includeFuture: true }, now))).toBe(true);
  });

  it('«Cartão» encontra também Visa e Mastercard', () => {
    const visa = row({ payment_method: { key: 'visa', label: 'Final 4418' } });
    expect(matchesFilters(visa, { ...DEFAULT_FILTERS, method: 'card' })).toBe(true);
    expect(matchesFilters(visa, { ...DEFAULT_FILTERS, method: 'pix' })).toBe(false);
    expect(matchesFilters(visa, { ...DEFAULT_FILTERS, search: '4418' })).toBe(true);
  });

  it('descreve o que foi pago', () => {
    expect(whatWasPaid(row({ subject: 'Doação (Reduniq)' }))).toBe('Donativo');
    expect(whatWasPaid(row({ monthly: { monthNumber: 3 } as AdminTransaction['monthly'] }))).toBe('Donativo, 3.º mês');
    expect(whatWasPaid(row({ category: 'pilgrimage', subject: 'Peregrinação a Itália', subject_detail: 'Sinal' }))).toBe('Sinal, peregrinação a Itália');
  });
});
