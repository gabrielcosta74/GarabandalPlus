import { beforeEach, describe, expect, it, vi } from 'vitest';

const fake = vi.hoisted(() => {
  // The client reads its credentials when it is created.
  Object.assign(process.env, { REDUNIQ_API_USER: 'u', REDUNIQ_API_PASSWORD: 'p', REDUNIQ_API_ENDPOINT: 'https://gateway.test' });
  return {
    rows: {} as Record<string, any>, updates: [] as any[],
    result: vi.fn(), search: vi.fn(), paid: vi.fn(), failed: vi.fn(), notice: vi.fn(),
  };
});

vi.mock('../lib/supabase', () => ({
  supabaseServer: {
    from: (table: string) => {
      const query: any = { maybeSingle: async () => ({ data: fake.rows[table] ?? null, error: null }), then: (done: any) => Promise.resolve({ error: null }).then(done) };
      for (const name of ['select', 'eq', 'in', 'ilike']) query[name] = () => query;
      query.update = (values: any) => { fake.updates.push([table, values]); return query; };
      return query;
    },
  },
}));
vi.mock('../lib/reduniq/client', async (original) => {
  const { ReduniqClient } = await original<typeof import('../lib/reduniq/client')>();
  class Fake extends ReduniqClient {
    getResult = fake.result as any;
    searchTransactions = fake.search as any;
  }
  return { ReduniqClient, reduniqClient: new Fake() };
});
vi.mock('../lib/payment-handlers', () => ({
  handleDonationSuccess: fake.paid, handleMembershipSuccess: fake.paid, handleStoreSuccess: fake.paid,
  handlePilgrimageSuccess: fake.paid, handleAuctionSuccess: fake.paid, handlePaymentFailedOrCanceled: fake.failed,
}));

vi.mock('../lib/admin-notifications', () => ({ notifyPaymentReview: fake.notice }));

import { POST as notify } from '../app/api/webhooks/reduniq/route';
import { POST as confirm } from '../app/api/reduniq/confirm/route';
import { classifyRow } from '../lib/reduniq-reconcile';
import { gatewayAmountCents, settlementProblem } from '../lib/reduniq/settlement';

const TOKEN = 'token-saved-at-checkout';

/** The shape Reduniq really answers with: the order comes in privateData, without currency. */
const answer = (change: any = {}) => ({
  result: { code: '00000000' },
  transaction: { id: 'tx-1', status: '4', isFraud: '0', date: '2026-12-27 10:00:00+00', extraData: [], ...change.transaction },
  payment: { amount: '1019', solution: '1', ...change.payment },
  privateData: change.ref === null ? [] : [{ name: 'orderRef', value: change.ref ?? 'pil-1' }],
});
const ok = (data: any) => ({ ok: true, status: 200, data });
const booking = { id: 'p1', external_reference: 'pil-1', payment_intent_id: TOKEN, amount: 10, processing_fee_amount: 0.19, booking_id: 'b1', status: 'pending' };
const call = (route: typeof confirm, body: any = { token: TOKEN, orderRef: 'pil-1' }) =>
  route(new Request('https://site.test', { method: 'POST', body: JSON.stringify(body) }));

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  fake.rows = { pilgrimage_payments: booking };
  fake.updates = [];
  fake.result.mockResolvedValue(ok(answer()));
  fake.search.mockResolvedValue(ok({ transactions: [] }));
});

const proof = (raw: any, change: any = {}) => ({ token: TOKEN, transactionId: 'tx-1', orderRef: 'pil-1', paid: true, raw, ...change });

describe('settlement rules', () => {
  it('knows what each kind of payment was charged', () => {
    const raw = answer();
    expect(settlementProblem('pilgrimage', booking, proof(raw))).toBeNull();
    expect(settlementProblem('donation', { external_reference: 'pil-1', payment_intent_id: TOKEN, amount_cents: 1019 }, proof(raw))).toBeNull();
    expect(settlementProblem('quota', { external_reference: 'pil-1', payment_intent_id: TOKEN, valor: 10.19 }, proof(raw))).toBeNull();
    expect(settlementProblem('store', { order_ref: 'pil-1', payment_reference: TOKEN, total_amount: 15.19, store_credits_used: 5 }, proof(raw))).toBeNull();
    expect(settlementProblem('auction', { id: 'abcdef12-0000', payment_intent_id: TOKEN, current_bid: 1019 }, proof(raw, { orderRef: 'aucabcdef12123456' }))).toBeNull();
  });

  it('accepts a second attempt whose token is not the one saved, because Reduniq names the order', () => {
    expect(settlementProblem('pilgrimage', booking, proof(answer(), { token: 'another-token' }))).toBeNull();
  });

  it('needs the saved token when Reduniq does not name the order', () => {
    expect(settlementProblem('pilgrimage', booking, proof(answer(), { orderRef: null }))).toBeNull();
    expect(settlementProblem('pilgrimage', booking, proof(answer(), { orderRef: null, token: 'another-token' }))).toBe('reference');
  });

  it('refuses another order, a wrong amount, another currency, fraud and a missing transaction', () => {
    expect(settlementProblem('pilgrimage', booking, proof(answer(), { orderRef: 'pil-2' }))).toBe('reference');
    expect(settlementProblem('pilgrimage', booking, proof(answer({ payment: { amount: '1' } })))).toBe('amount');
    expect(settlementProblem('pilgrimage', booking, proof(answer({ payment: { currency: '840' } })))).toBe('details');
    expect(settlementProblem('pilgrimage', booking, proof(answer({ transaction: { isFraud: '1' } })))).toBe('details');
    // Só reservado no cartão, nunca cobrado.
    expect(settlementProblem('pilgrimage', booking, proof(answer({ payment: { action: '100' } })))).toBe('details');
    expect(settlementProblem('pilgrimage', booking, proof(answer(), { transactionId: null }))).toBe('details');
  });

  it('never guesses an amount', () => {
    for (const raw of [{}, { payment: { amount: '10.19' } }, { payment: { amount: '' } }, { payment: { amount: 1019 }, order: { amount: 900 } }]) expect(gatewayAmountCents(raw)).toBeNull();
    expect(gatewayAmountCents({ payment: { amount: '1019' }, order: { amount: 1019 } })).toBe(1019);
  });
});

describe.each([['notification', notify], ['return page', confirm]])('Reduniq %s', (_name, route) => {
  it('settles the amount without the card fee', async () => {
    expect((await call(route as typeof confirm)).status).toBe(200);
    expect(fake.paid).toHaveBeenCalledWith(expect.objectContaining({ amountCents: 1000 }));
  });

  it('keeps the full order total when store credits paid for part of it', async () => {
    fake.rows = { store_orders: { id: 's1', order_ref: 'pil-1', payment_reference: TOKEN, total_amount: 15.19, store_credits_used: 5, created_at: new Date().toISOString() } };
    expect((await call(route as typeof confirm)).status).toBe(200);
    expect(fake.paid).toHaveBeenCalledWith(expect.objectContaining({ amountCents: 1519 }));
  });

  it('leaves a payment of the wrong amount waiting for a person', async () => {
    fake.result.mockResolvedValue(ok(answer({ payment: { amount: '1' } })));
    const response = await call(route as typeof confirm);
    expect([202, 409]).toContain(response.status);
    expect(fake.notice).toHaveBeenCalledWith('pilgrimage', 'p1', 'pil-1');
    expect(fake.paid).not.toHaveBeenCalled();
    expect(fake.failed).not.toHaveBeenCalled();
  });

  it('leaves an old booking, paid before the card fee was recorded, exactly as it is', async () => {
    fake.rows = { pilgrimage_payments: { ...booking, processing_fee_amount: 0, status: 'verified' } };
    expect((await call(route as typeof confirm)).status).toBe(200);
    expect(fake.paid).not.toHaveBeenCalled();
  });

  it('settles nothing with a paid token that belongs to no order of ours', async () => {
    fake.result.mockResolvedValue(ok(answer({ ref: null })));
    await call(route as typeof confirm, { token: 'somebody-elses-token', orderRef: 'pil-1' });
    expect(fake.paid).not.toHaveBeenCalled();
  });

  it('does not repeat tokens or internal errors in answers and logs', async () => {
    fake.result.mockRejectedValue(new Error(`boom ${TOKEN}`));
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    const response = await call(route as typeof confirm);
    expect(response.status).toBe(500);
    expect(JSON.stringify([await response.text(), log.mock.calls])).not.toContain(TOKEN);
  });
});

describe('Reduniq return page', () => {
  it('still shows the Multibanco entity and reference while waiting', async () => {
    fake.result.mockResolvedValue(ok(answer({ transaction: { status: '2', extraData: [{ name: 'Entidade', value: '12345' }] } })));
    expect(await (await call(confirm)).json()).toMatchObject({ transactionStatus: '2', extraData: [{ name: 'Entidade', value: '12345' }] });
  });

  describe('when the saved token no longer answers', () => {
    const invalid = ok({ result: { code: '00100007' } });
    beforeEach(() => {
      // As in production, search results do not say which order they belong to.
      fake.search.mockResolvedValue(ok({ transactions: [{ token: 'found', transaction: { id: 'tx-1', status: '4' }, payment: { amount: '1019' } }] }));
    });

    it('settles through the transaction found, once Reduniq names the order', async () => {
      fake.result.mockImplementation(async (token: string) => (token === 'found' ? ok(answer()) : invalid));
      expect(await (await call(confirm)).json()).toMatchObject({ success: true, updated: true, transactionStatus: '4' });
      expect(fake.paid).toHaveBeenCalledWith(expect.objectContaining({ amountCents: 1000, paymentReference: 'found' }));
    });

    it("ignores a transaction of somebody else's order", async () => {
      fake.result.mockImplementation(async (token: string) => (token === 'found' ? ok(answer({ ref: 'pil-2' })) : invalid));
      await call(confirm);
      expect(fake.paid).not.toHaveBeenCalled();
    });
  });

  it('keeps the transaction id of a refused donation for the admin list', async () => {
    fake.rows = { donations: { id: 'd1', external_reference: 'pil-1', payment_intent_id: TOKEN, amount_cents: 1019, currency: 'EUR', status: 'pending', metadata: { provider: 'reduniq' } } };
    fake.result.mockResolvedValue(ok(answer({ transaction: { status: '3' } })));
    await call(confirm);
    expect(fake.failed).toHaveBeenCalledOnce();
    expect(fake.updates).toEqual([['donations', { metadata: { provider: 'reduniq', reduniqTransactionId: 'tx-1', reduniqSolution: '1' } }]]);
  });
});

describe('Reduniq reconciliation', () => {
  const row = { kind: 'pilgrimage' as const, id: 'p1', order_ref: 'pil-1', token: TOKEN, amount: 10, gatewayAmount: 10.19, raw: booking };

  it('recovers a payment through the search', async () => {
    fake.result.mockImplementation(async (token: string) => (token === 'found' ? ok(answer()) : ok({ result: { code: '00100007' } })));
    fake.search.mockResolvedValue(ok({ transactions: [
      { token: 'refused', transaction: { status: '3', date: '2026-12-27 11:00:00+00' } },
      { token: 'found', transaction: { status: '4', date: '2026-12-27 10:00:00+00' } },
    ] }));
    await expect(classifyRow(row)).resolves.toMatchObject({ classification: 'CONFIRMED_PAID', gatewayTxId: 'tx-1', gatewayAmountCents: 1019 });
  });

  it.each([
    ['no amount', answer({ payment: { amount: undefined } })],
    ['another currency', answer({ payment: { currency: 'USD' } })],
    ['no transaction', answer({ transaction: { id: null } })],
    ['a refusal of another order', answer({ ref: 'pil-2', transaction: { status: '3' } })],
  ])('sends %s to a person', async (_name, raw) => {
    fake.result.mockResolvedValue(ok(raw));
    await expect(classifyRow(row)).resolves.toMatchObject({ classification: 'REDUNIQ_ERROR', errorDisposition: 'review' });
  });
});
