import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../lib/email', () => ({
  sendMembershipNotification: vi.fn(),
  sendMemberReceiptEmail: vi.fn(),
  sendDonationReceiptEmail: vi.fn(),
  sendAuctionPaymentConfirmedEmail: vi.fn(),
}));

import { handleMembershipSuccess } from '../lib/payment-handlers';

const payment: Record<string, any> = {};
const member: Record<string, any> = {};

/** Just enough of the Supabase client: one payment row and one member row. */
const supabase = {
  from: (table: string) => {
    const row = table === 'pagamentos_quotas' ? payment : table === 'membros' ? member : null;
    let patch: Record<string, unknown> | null = null;
    const result = () => {
      if (patch && row) Object.assign(row, patch);
      return { data: row ? { ...row } : null, error: null };
    };
    const query: any = {
      update: (values: Record<string, unknown>) => { patch = values; return query; },
      maybeSingle: async () => result(),
      single: async () => result(),
      then: (resolve: (value: unknown) => unknown) => Promise.resolve({ ...result(), data: [] }).then(resolve),
    };
    for (const name of ['select', 'match', 'eq', 'neq', 'not', 'limit', 'order', 'range', 'insert']) query[name] = () => query;
    return query;
  },
  rpc: async () => ({ data: null, error: null }),
} as any;

const confirm = (paymentDate?: Date) => handleMembershipSuccess({
  supabaseServer: supabase,
  amountCents: 2500,
  currency: 'EUR',
  paymentReference: 'token',
  externalReference: 'order',
  method: 'reduniq',
  metadata: { type: 'membership', userId: 'member-1' },
  paymentDate,
} as any);

describe('membership payment and due date', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date('2026-12-19T12:00:00Z'), toFake: ['Date'] });
    Object.assign(payment, { id: 'p1', estado: 'pendente', data_pagamento: '2026-12-19', email_notificado_at: 'sent', notes: '[locale:en] [renewal]' });
    Object.assign(member, { id: 'member-1', numero_socio: 40, is_membro: true, estado_quota: 'pago', proxima_quota: '2027-01-31', data_adesao: '2023-01-01', diploma_enviado_at: 'sent' });
    return () => { vi.useRealTimers(); };
  });

  it('renews a paid member in December and stays put when the same payment is confirmed again', async () => {
    await confirm();
    expect(payment.estado).toBe('pago');
    expect(member.proxima_quota).toBe('2028-01-31');
    await confirm(new Date('2026-12-19T11:58:00Z'));
    await confirm();
    expect(member.proxima_quota).toBe('2028-01-31');
  });

  it('leaves a first payment in December due in January, however often it is confirmed', async () => {
    payment.notes = null;
    Object.assign(member, { is_membro: false, estado_quota: 'pendente', proxima_quota: null });
    await confirm();
    await confirm(new Date('2026-12-19T11:58:00Z'));
    expect(member.proxima_quota).toBe('2027-01-31');
  });

  it('does not extend the fee when an older paid payment is confirmed again', async () => {
    Object.assign(payment, { estado: 'pago', data_pagamento: '2026-10-05', notes: null });
    await confirm();
    expect(member.proxima_quota).toBe('2027-01-31');
  });
});
