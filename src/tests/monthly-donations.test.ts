import type { SupabaseClient } from '@supabase/supabase-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  gateway: {
    initiatePayment: vi.fn(), getOrderStatus: vi.fn(), searchTransactions: vi.fn(), createRecurringPayment: vi.fn(),
    getRecurringPayment: vi.fn(), disableRecurringPayment: vi.fn(), disablePaymentToken: vi.fn(),
  },
  email: vi.fn(), donation: vi.fn(),
}));
vi.mock('../lib/reduniq/client', () => ({ reduniqClient: mocks.gateway }));
vi.mock('../lib/email', () => ({ sendDonationMonthlyEmail: mocks.email }));
vi.mock('../lib/admin-notifications', () => ({ createAdminNotification: vi.fn() }));
vi.mock('../lib/payment-handlers', () => ({ handleDonationSuccess: mocks.donation }));
vi.mock('../lib/reduniq-reconcile', () => ({ canAutoIssueReconciledFactPt: vi.fn().mockResolvedValue(true) }));

import { monthlyDayLabel, nextMonthlyDate } from '../lib/donation-monthly';
import { createMonthlyToken, verifyMonthlyToken } from '../lib/donation-monthly-link';
import { renderDonationMonthlyEmail } from '../lib/email/donations-store';
import { billingQuote } from '../lib/reduniq/rezar-plus';
import {
  acceptMonthlyNotification, cancelMonthly, changeMonthlyAmount, monthlySnapshot, reconcileMonthly, reconcileMonthlyBatch, retryMonthlyCheckout, startMonthlyDonation,
} from '../lib/reduniq/monthly-donations';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;
const { gateway } = mocks;
const OPEN = ['creating', 'pending', 'scheduled', 'review'];

/** Base de dados em memória, com as mesmas regras da migração. */
function memoryDb() {
  const tables: Record<string, Row[]> = { donation_subscriptions: [], donation_subscription_charges: [], donations: [], booking_autopay: [], quota_autopay: [], email_notifications: [] };
  let sequence = 0;
  const uuid = () => `00000000-0000-4000-8000-${String(++sequence).padStart(12, '0')}`;
  const insert = (table: string, row: Row) => {
    const rows = tables[table];
    if (table === 'donation_subscription_charges' && OPEN.includes(row.state ?? 'creating')
      && rows.some((other) => other.subscription_id === row.subscription_id && OPEN.includes(other.state))) return { data: null, error: { code: '23505' } };
    if (table === 'donations' && rows.some((other) => other.external_reference === row.external_reference)) return { data: null, error: { code: '23505' } };
    const defaults = table === 'donation_subscriptions' ? { status: 'pending', payment_token_id: null, next_charge_on: null, past_due_since: null, cancel_requested_at: null, cancelled_by: null, last_error: null, card: null }
      : table === 'donation_subscription_charges' ? { state: 'creating', donation_id: null, gateway_id: null, checkout_url: null, checkout_token: null, paid_at: null, payment_token: null } : {};
    const saved = { id: uuid(), created_at: new Date().toISOString(), ...defaults, ...row };
    rows.push(saved);
    return { data: saved, error: null };
  };
  const from = (table: string) => {
    const filters: ((row: Row) => boolean)[] = [];
    let patch: Row | null = null;
    let added: ReturnType<typeof insert> | null = null;
    const run = () => {
      if (added) return { data: added.data && { ...added.data }, error: added.error };
      const rows = tables[table].filter((row) => filters.every((filter) => filter(row)));
      if (patch) rows.forEach((row) => Object.assign(row, patch));
      return { data: rows.map((row) => ({ ...row })), error: null, count: rows.length };
    };
    const one = () => { const { data, error } = run(); return Promise.resolve({ data: Array.isArray(data) ? data[0] ?? null : data, error }); };
    const query: Row = {
      select: () => query, order: () => query, limit: () => query,
      insert: (row: Row) => { added = insert(table, row); return query; },
      update: (values: Row) => { patch = values; return query; },
      eq: (key: string, value: unknown) => { filters.push((row) => row[key] === value); return query; },
      neq: (key: string, value: unknown) => { filters.push((row) => row[key] !== value); return query; },
      is: (key: string, value: unknown) => { filters.push((row) => (row[key] ?? null) === value); return query; },
      gte: (key: string, value: string) => { filters.push((row) => row[key] >= value); return query; },
      in: (key: string, values: unknown[]) => { filters.push((row) => values.includes(row[key])); return query; },
      single: one, maybeSingle: one,
      then: (resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) => Promise.resolve().then(run).then(resolve, reject),
    };
    return query;
  };
  const rpc = async (name: string, args: Row) => {
    if (name === 'donation_subscription_claim_charge') {
      const sub = tables.donation_subscriptions.find((row) => row.id === args.p_subscription_id)!;
      if (sub.status !== 'active' || sub.cancel_requested_at || !sub.payment_token_id) return { data: [], error: null };
      const { data } = insert('donation_subscription_charges', { subscription_id: sub.id, kind: 'renewal', amount_cents: sub.amount_cents, due_on: sub.next_charge_on });
      return { data: data ? [{ ...data }] : [], error: null };
    }
    const charge = tables.donation_subscription_charges.find((row) => row.id === args.p_charge_id)!;
    const sub = tables.donation_subscriptions.find((row) => row.id === charge.subscription_id)!;
    if (charge.state === 'paid') return { data: charge.transaction_id === args.p_transaction_id ? 'already' : 'mismatch', error: null };
    const [year, month] = charge.due_on.split('-').map(Number);
    Object.assign(charge, { state: 'paid', transaction_id: args.p_transaction_id, payment_token: args.p_payment_token, paid_at: new Date().toISOString() });
    const card = charge.kind === 'checkout' ? args.p_card_id ?? sub.payment_token_id : sub.payment_token_id;
    Object.assign(sub, {
      payment_token_id: card, past_due_since: null, next_charge_on: new Date(Date.UTC(year, month, sub.billing_anchor_day)).toISOString().slice(0, 10),
      status: sub.status === 'cancelled' ? 'cancelled' : card ? 'active' : 'failed', last_error: card ? null : 'no_card',
    });
    return { data: 'recorded', error: null };
  };
  return { db: { from, rpc } as unknown as SupabaseClient, tables };
}

const ok = (data: Row = {}) => ({ ok: true, status: 200, data: { result: { code: '00000000' }, ...data } });
const paid = (chargeId: string, amount: number, transactionId: string, card: string | null = '77') => ({
  success: true, status: 'success', orderRef: `dm-${chargeId}`, transactionId,
  raw: { payment: { amount: String(amount), action: '101' }, card: { brand: 'visa', suffix: '1000', expMonth: '12', expYear: '29' }, ...(card ? { payToken: { id: card, status: '1' } } : {}) },
});
const billing = { name: 'Maria Teste', email: 'maria@example.test', address: 'Rua 1', city: 'Lisboa', postalCode: '1000-001', country: 'PT', taxIdRequested: false, nif: null };

describe('donativos mensais', () => {
  let store: ReturnType<typeof memoryDb>;
  const sub = () => store.tables.donation_subscriptions[0];
  const charges = () => store.tables.donation_subscription_charges;
  const emails = () => mocks.email.mock.calls.map(([payload]) => payload.kind);

  const start = () => startMonthlyDonation(store.db, { userId: null, amountCents: 1000, locale: 'pt', billing, app: null });
  const activate = async () => {
    await start();
    gateway.getOrderStatus.mockResolvedValue(paid(charges()[0].id, 1000, 'tx-1'));
    await acceptMonthlyNotification(store.db, 'checkout-token');
  };

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-01-16T12:00:00Z') });
    vi.stubEnv('DONATION_MONTHLY_LINK_SECRET', 'segredo-de-teste');
    vi.resetAllMocks();
    store = memoryDb();
    let recurring = 7000;
    mocks.email.mockResolvedValue(true);
    gateway.initiatePayment.mockResolvedValue({ success: true, token: 'checkout-token', url: 'https://pagamentos.reduniq.pt/pagar' });
    gateway.createRecurringPayment.mockImplementation(async () => ok({ recurring: { id: String(++recurring) } }));
    gateway.getRecurringPayment.mockImplementation(async (id: string) => ok({ recurring: { id, status: '1' } }));
    gateway.disableRecurringPayment.mockImplementation(async (id: string) => ok({ recurring: { id, status: '2' } }));
    gateway.disablePaymentToken.mockResolvedValue(ok());
    gateway.searchTransactions.mockResolvedValue(ok({ transactions: [] }));
  });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); });

  it('abre o primeiro pagamento com o cartão a guardar', async () => {
    await expect(start()).resolves.toBe('https://pagamentos.reduniq.pt/pagar');
    expect(gateway.initiatePayment).toHaveBeenCalledWith(expect.objectContaining({ amount: 10, tokenizeCard: true, solution: 117, orderRef: `dm-${charges()[0].id}` }));
    expect(gateway.createRecurringPayment).not.toHaveBeenCalled();
    expect(sub().status).toBe('pending');
  });

  it('depois de pago regista um donativo e marca só o mês seguinte, mesmo com avisos repetidos', async () => {
    await activate();
    await acceptMonthlyNotification(store.db, 'checkout-token');
    await Promise.all([reconcileMonthly(store.db, sub().id), reconcileMonthly(store.db, sub().id)]);
    expect(sub()).toMatchObject({ status: 'active', payment_token_id: '77', next_charge_on: '2027-02-16', card: { brand: 'visa', suffix: '1000', expires: '12/29' } });
    expect(store.tables.donations).toHaveLength(1);
    expect(gateway.createRecurringPayment).toHaveBeenCalledTimes(1);
    expect(gateway.createRecurringPayment).toHaveBeenCalledWith(expect.objectContaining({ amountCents: 1000, startDate: '2027-02-16', tokenId: '77', orderRef: `dm-${charges()[1].id}` }));
    expect(emails()).toEqual(['started']);
  });

  it('a renovação paga cria outro donativo e marca o mês a seguir', async () => {
    await activate();
    vi.setSystemTime(new Date('2027-02-16T12:00:00Z'));
    gateway.getOrderStatus.mockResolvedValue(paid(charges()[1].id, 1000, 'tx-2', null));
    await acceptMonthlyNotification(store.db, 'renewal-token');
    expect(store.tables.donations.map((row) => row.external_reference)).toEqual(charges().slice(0, 2).map((row) => `dm-${row.id}`));
    expect(gateway.createRecurringPayment).toHaveBeenLastCalledWith(expect.objectContaining({ startDate: '2027-03-16' }));
    expect(emails()).toEqual(['started', 'paid']);
  });

  it('depois de paga, encerra a marcação antiga na Reduniq e deixa a nova', async () => {
    await activate();
    vi.setSystemTime(new Date('2027-02-16T12:00:00Z'));
    gateway.getOrderStatus.mockResolvedValue(paid(charges()[1].id, 1000, 'tx-2', null));
    await acceptMonthlyNotification(store.db, 'renewal-token');
    expect(gateway.disableRecurringPayment.mock.calls).toEqual([['7001']]);
    expect(charges()[2]).toMatchObject({ state: 'scheduled', gateway_id: '7002' });
  });

  it('se a pessoa pagar numa página dada como falhada e o aviso se perder, o cron regista o donativo', async () => {
    await start();
    Object.assign(charges()[0], { state: 'failed' });
    sub().status = 'failed';
    gateway.getOrderStatus.mockResolvedValue(paid(charges()[0].id, 1000, 'tx-1'));
    await reconcileMonthlyBatch(store.db);
    expect(store.tables.donations).toHaveLength(1);
    expect(sub().status).toBe('active');
  });

  it('recusa um pagamento com outro valor', async () => {
    await start();
    gateway.getOrderStatus.mockResolvedValue(paid(charges()[0].id, 1, 'tx-1'));
    await expect(acceptMonthlyNotification(store.db, 'checkout-token')).rejects.toThrow('unmatched_payment');
    expect(store.tables.donations).toHaveLength(0);
  });

  it('cancelar desmarca a cobrança, apaga o cartão e não volta a marcar', async () => {
    await activate();
    await cancelMonthly(store.db, sub().id, 'donor');
    expect(gateway.disableRecurringPayment).toHaveBeenCalledWith('7001');
    expect(gateway.disablePaymentToken).toHaveBeenCalledWith('77');
    expect(sub()).toMatchObject({ status: 'cancelled', cancelled_by: 'donor' });
    await cancelMonthly(store.db, sub().id, 'donor');
    await reconcileMonthlyBatch(store.db);
    expect(gateway.createRecurringPayment).toHaveBeenCalledTimes(1);
    expect(emails()).toEqual(['started', 'cancelled']);
  });

  it('se a Reduniq falhar ao cancelar, não diz que está cancelado e o cron insiste', async () => {
    await activate();
    gateway.disableRecurringPayment.mockResolvedValueOnce({ ok: false, status: 0 });
    await cancelMonthly(store.db, sub().id, 'donor');
    expect(await monthlySnapshot(store.db, sub().id)).toMatchObject({ status: 'active', cancelling: true, nextChargeOn: null });
    expect(emails()).toEqual(['started']);
    await reconcileMonthlyBatch(store.db);
    expect(sub().status).toBe('cancelled');
  });

  it('mudar o valor troca a cobrança marcada pela nova, na mesma data', async () => {
    await activate();
    await changeMonthlyAmount(store.db, sub().id, 2500);
    expect(gateway.disableRecurringPayment).toHaveBeenCalledWith('7001');
    expect(gateway.createRecurringPayment).toHaveBeenLastCalledWith(expect.objectContaining({ amountCents: 2500, startDate: '2027-02-16' }));
    expect(await monthlySnapshot(store.db, sub().id)).toMatchObject({ amountCents: 2500, nextAmountCents: 2500 });
  });

  it('se não der para desmarcar o valor antigo, não marca uma segunda cobrança', async () => {
    await activate();
    gateway.disableRecurringPayment.mockResolvedValue({ ok: false, status: 0 });
    await changeMonthlyAmount(store.db, sub().id, 2500);
    expect(gateway.createRecurringPayment).toHaveBeenCalledTimes(1);
    expect(await monthlySnapshot(store.db, sub().id)).toMatchObject({ amountCents: 2500, nextAmountCents: 1000 });
  });

  it('regista a cobrança do mês mesmo quando a Reduniq não diz a referência', async () => {
    await activate();
    vi.setSystemTime(new Date('2027-02-16T18:00:00Z'));
    gateway.searchTransactions.mockResolvedValue(ok({ transactions: [{ token: 'month-token', transaction: { status: '4' } }] }));
    gateway.getOrderStatus.mockResolvedValue({ ...paid(charges()[1].id, 1000, 'tx-2', null), orderRef: undefined });
    await reconcileMonthlyBatch(store.db);
    expect(store.tables.donations).toHaveLength(2);
    expect(sub().status).toBe('active');
  });

  it('dada como concluída sem se ver o dinheiro nem a recusa: não diz à pessoa que falhou', async () => {
    await activate();
    vi.setSystemTime(new Date('2027-02-25T12:00:00Z'));
    gateway.getRecurringPayment.mockImplementation(async (id: string) => ok({ recurring: { id, status: '3' } }));
    await reconcileMonthlyBatch(store.db);
    expect(sub().status).toBe('active');
    expect(emails()).toEqual(['started']);
  });

  it('cartão recusado: avisa uma vez, não insiste e deixa pagar com outro cartão', async () => {
    await activate();
    vi.setSystemTime(new Date('2027-02-18T12:00:00Z'));
    gateway.searchTransactions.mockImplementation(async ({ status }: Row) => ok({ transactions: status === 3 ? [{ token: 'refused', transaction: { status: '3' } }] : [] }));
    gateway.getRecurringPayment.mockImplementation(async (id: string) => ok({ recurring: { id, status: '3' } }));
    await reconcileMonthlyBatch(store.db);
    await reconcileMonthlyBatch(store.db);
    expect(sub().status).toBe('past_due');
    expect(emails()).toEqual(['started', 'failed']);
    expect(gateway.createRecurringPayment).toHaveBeenCalledTimes(1);

    await retryMonthlyCheckout(store.db, sub().id);
    const checkout = charges().at(-1)!;
    gateway.getOrderStatus.mockResolvedValue(paid(checkout.id, 1000, 'tx-3', '88'));
    await acceptMonthlyNotification(store.db, 'checkout-token');
    expect(sub()).toMatchObject({ status: 'active', payment_token_id: '88' });
    expect(gateway.createRecurringPayment).toHaveBeenLastCalledWith(expect.objectContaining({ tokenId: '88', startDate: '2027-03-16' }));
  });

  it('sem resposta da Reduniq ao marcar, fica por rever e nunca repete o pedido', async () => {
    gateway.createRecurringPayment.mockResolvedValue({ ok: false, status: 0 });
    await activate();
    await reconcileMonthlyBatch(store.db);
    expect(gateway.createRecurringPayment).toHaveBeenCalledTimes(1);
    expect(charges()[1].state).toBe('review');
    // Se afinal foi cobrado, o dinheiro é registado na mesma.
    vi.setSystemTime(new Date('2027-02-16T18:00:00Z'));
    gateway.searchTransactions.mockResolvedValue(ok({ transactions: [{ token: 'late-token', transaction: { status: '4' } }] }));
    gateway.getOrderStatus.mockResolvedValue(paid(charges()[1].id, 1000, 'tx-late', null));
    await reconcileMonthlyBatch(store.db);
    expect(store.tables.donations).toHaveLength(2);
  });

  it('encerra ao fim de 30 dias sem pagamento', async () => {
    await activate();
    Object.assign(charges()[1], { state: 'failed' });
    Object.assign(sub(), { status: 'past_due', past_due_since: '2027-02-16T00:00:00Z' });
    vi.setSystemTime(new Date('2027-03-20T12:00:00Z'));
    await reconcileMonthlyBatch(store.db);
    expect(sub()).toMatchObject({ status: 'cancelled', cancelled_by: 'unpaid' });
  });

  it('a página não mostra dados pessoais nem referências do cartão', async () => {
    await activate();
    const text = JSON.stringify(await monthlySnapshot(store.db, sub().id));
    for (const secret of ['maria@example.test', 'Rua 1', 'Teste', '1000-001', '"77"', 'checkout-token']) expect(text).not.toContain(secret);
  });

  it('a ligação do email só abre o donativo para que foi criada', () => {
    const id = 'd612b119-fd18-4174-9f08-232655ad0800';
    const token = createMonthlyToken(id, 'pt')!;
    expect(verifyMonthlyToken(token)).toEqual({ id, locale: 'pt' });
    expect(verifyMonthlyToken(token.replace('d612', 'd613'))).toBeNull();
    expect(verifyMonthlyToken(`${token}x`)).toBeNull();
    expect(verifyMonthlyToken(token, Date.now() + 401 * 86_400_000)).toBeNull();
  });

  it('explica o dia da cobrança nos meses mais curtos', () => {
    expect(monthlyDayLabel(false, new Date('2027-01-16T12:00:00Z'))).toBe('no dia 16 de cada mês');
    expect(monthlyDayLabel(false, new Date('2027-01-31T12:00:00Z'))).toContain('último dia');
  });
});

describe('data mostrada antes de pagar', () => {
  it('é sempre a mesma que o servidor marca, também no fim do mês', () => {
    for (let day = 0; day < 800; day += 1) {
      const date = new Date(Date.UTC(2027, 0, 1 + day, 12));
      expect(nextMonthlyDate(date)).toBe(billingQuote(date).renewalOn);
    }
    expect(nextMonthlyDate(new Date('2027-01-31T12:00:00Z'))).toBe('2027-02-28');
  });
});

describe('email do donativo mensal', () => {
  const base = { donorName: 'Zé <b>Silva</b>', amount: 50, nextChargeOn: '2027-01-27', cardSuffix: '4242', manageUrl: 'https://example.test/gerir?a=1&b=2' };

  it('agradece pelo nome, diz a data seguinte e leva sempre a ligação para cancelar', () => {
    const pt = renderDonationMonthlyEmail({ ...base, kind: 'started', locale: 'pt' });
    expect(pt.subject).toBe('Deus lhe pague, Zé. Sua doação mensal começou');
    expect(pt.html).toContain('27 de janeiro');
    expect(pt.html).toContain('4242');
    expect(pt.html).toContain('https://example.test/gerir?a=1&amp;b=2');
    expect(pt.html).not.toContain('<b>Silva');
    const en = renderDonationMonthlyEmail({ ...base, kind: 'paid', locale: 'en' });
    expect(en.html).toContain('27 January');
  });

  it('aguenta sem nome, sem cartão e sem data', () => {
    const { subject, html } = renderDonationMonthlyEmail({ ...base, kind: 'started', donorName: '', cardSuffix: null, nextChargeOn: null });
    expect(subject).toBe('Deus lhe pague. Sua doação mensal começou');
    expect(html).not.toMatch(/undefined|null|Invalid/);
  });
});
