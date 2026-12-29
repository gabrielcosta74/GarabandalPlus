import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ initiate: vi.fn(), inserted: [] as any[], member: null as any }));
vi.mock('../lib/reduniq/client', () => ({ reduniqClient: { initiatePayment: state.initiate } }));
vi.mock('../lib/supabase', () => ({
  supabaseServer: {
    from: () => {
      const query: any = {
        select: () => query,
        eq: () => query,
        maybeSingle: async () => ({ data: state.member, error: null }),
        insert: async (row: any) => { state.inserted.push(row); return { error: null }; },
      };
      return query;
    },
  },
}));

import { isRenewalNote } from '../lib/membership-logic';
import { calculateMembershipReduniqCharge } from '../lib/membership-pricing';
import { createCheckoutSession } from '../lib/payments';
import { settlementProblem } from '../lib/reduniq/settlement';

const pay = (extra = {}) => createCheckoutSession({
  amount: 1, type: 'membership', provider: 'reduniq', userId: 'u1', orderRef: 'reduniq_1', locale: 'en', ...extra,
});
const answer = (amount: number) => ({
  token: 'tok', transactionId: 'tx', orderRef: 'reduniq_1', paid: true, raw: { payment: { amount } },
});

describe('processing fee on the annual quota', () => {
  beforeEach(() => {
    vi.stubEnv('MEMBERSHIP_AMOUNT_EUR', '25');
    state.inserted = [];
    state.member = null;
    state.initiate.mockReset().mockResolvedValue({ success: true, url: 'https://pay.example/1', token: 'tok' });
  });

  it('adds 2.4% to the fee', () => {
    expect(calculateMembershipReduniqCharge(25)).toMatchObject({ baseAmount: 25, feeAmount: 0.6, chargedAmount: 25.6 });
  });

  it('charges and records the same total, whatever amount the browser sent', async () => {
    await pay();
    expect(state.initiate).toHaveBeenCalledWith(expect.objectContaining({ amount: 25.6 }));
    expect(state.initiate.mock.calls[0][0].returnUrlOk).toContain('amount=25.6&');
    expect(state.inserted).toEqual([expect.objectContaining({ valor: 25.6, estado: 'pendente' })]);
    expect(state.inserted[0].notes).toContain('[locale:en]');
    expect(state.inserted[0].notes).toContain('Valor base: 25.00€ | Taxa Reduniq: 0.60€ | Total cobrado: 25.60€');
    expect(isRenewalNote(state.inserted[0].notes)).toBe(false);
  });

  it('settles only when Reduniq confirms the total', async () => {
    await pay();
    const row = state.inserted[0];
    expect(settlementProblem('quota', row, answer(2560) as any)).toBeNull();
    expect(settlementProblem('quota', row, answer(2500) as any)).toBe('amount');
    // Payments opened before the fee existed were recorded, and charged, as 25 €.
    expect(settlementProblem('quota', { ...row, valor: 25 }, answer(2500) as any)).toBeNull();
  });

  it('leaves donations untouched', async () => {
    await createCheckoutSession({
      amount: 25, type: 'donation', provider: 'reduniq', orderRef: 'reduniq_2', donorName: 'Ana Silva', donorEmail: 'ana@example.com',
      donorAddress: 'Rua 1', donorCity: 'Porto', donorZip: '4000-001', donorCountry: 'PT',
    });
    expect(state.initiate).toHaveBeenCalledWith(expect.objectContaining({ amount: 25 }));
    expect(state.inserted[0].amount_cents).toBe(2500);
  });
});
