import type { SupabaseClient } from '@supabase/supabase-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  gateway: {
    initiatePayment: vi.fn(), getOrderStatus: vi.fn(), searchTransactions: vi.fn(), createRecurringPayment: vi.fn(),
    getRecurringPayment: vi.fn(), disableRecurringPayment: vi.fn(), disablePaymentToken: vi.fn(), doPaymentToken: vi.fn(),
  },
  email: vi.fn(), admin: vi.fn(),
}));
vi.mock('../lib/reduniq/client', () => ({ reduniqClient: mocks.gateway }));
vi.mock('../lib/email', () => ({ sendBookingAutopayEmail: mocks.email }));
vi.mock('../lib/marketing-email', () => ({ sendMarketingEmail: vi.fn() }));
vi.mock('../lib/admin-notifications', () => ({ createAdminNotification: mocks.admin }));

import { bookingInstallments, nextInstallment } from '../lib/booking-autopay-plan';
import { renderBookingAutopayEmail } from '../lib/email/pilgrimages';
import {
  acceptAutopayNotification, adminAutopay, autopayView, changeAutopayCard, liveAutopayId, openAutopayCheckout, payWithSavedCard,
  reconcileAutopay, reconcileAutopayBatch, stopAutopay, syncBookingAutopay,
} from '../lib/reduniq/booking-autopay';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;
const { gateway } = mocks;
const OPEN = ['creating', 'pending', 'scheduled', 'review'];
const LIVE = ['pending', 'active', 'past_due'];
const PAID = ['verified', 'succeeded', 'paid', 'manual'];
const BOOKING = '11111111-1111-4111-8111-111111111111';

/** Base de dados em memória, com as mesmas regras da migração. */
function memoryDb() {
  const tables: Record<string, Row[]> = {
    bookings: [], pilgrimages: [], pilgrims: [], membros: [], pilgrimage_payments: [], booking_autopay: [], booking_autopay_charges: [],
    donation_subscriptions: [], quota_autopay: [], email_notifications: [], factpt_settings: [{ environment: 'production', auto_issue_reconciled_reduniq: true }],
  };
  let sequence = 0;
  const uuid = () => `00000000-0000-4000-8000-${String(++sequence).padStart(12, '0')}`;
  const unique = (table: string, row: Row, except?: Row) => tables[table].some((other) => other !== except && (
    (table === 'booking_autopay' && LIVE.includes(row.status) && LIVE.includes(other.status) && row.booking_id && other.booking_id === row.booking_id)
    || (table === 'booking_autopay_charges' && row.kind !== 'checkout' && other.kind !== 'checkout' && other.autopay_id === row.autopay_id
      && OPEN.includes(row.state) && OPEN.includes(other.state))
    || (table === 'booking_autopay_charges' && other.order_ref === row.order_ref)
    || (table === 'pilgrimage_payments' && row.external_reference && other.external_reference === row.external_reference)
  ));
  const insert = (table: string, row: Row) => {
    const defaults = table === 'booking_autopay' ? { status: 'pending', payment_token_id: null, card: null, retired_tokens: [], failed_installment_on: null, stop_requested_at: null, stop_reason: null, stopped_at: null, last_error: null }
      : table === 'booking_autopay_charges' ? { state: 'creating', installment_on: null, card_token_id: null, checkout_token: null, gateway_id: null, transaction_id: null, payment_token: null, payment_id: null, paid_at: null, recorded_at: null } : {};
    const saved: Row = { id: uuid(), created_at: new Date().toISOString(), ...defaults, ...row };
    if (unique(table, saved)) return { data: null, error: { code: '23505' } };
    tables[table].push(saved);
    return { data: saved, error: null };
  };
  const join = (table: string, row: Row): Row => table !== 'bookings' ? { ...row } : {
    ...row,
    pilgrimage: tables.pilgrimages.find((trip) => trip.id === row.pilgrimage_id) ?? null,
    pilgrims: tables.pilgrims.filter((person) => person.booking_id === row.id),
    payments: tables.pilgrimage_payments.filter((payment) => payment.booking_id === row.id).map((payment) => ({ ...payment })),
  };
  const from = (table: string) => {
    const filters: ((row: Row) => boolean)[] = [];
    let patch: Row | null = null;
    let added: ReturnType<typeof insert> | null = null;
    let first = Infinity;
    const run = () => {
      if (added) return { data: added.data && { ...added.data }, error: added.error };
      const rows = tables[table].filter((row) => filters.every((filter) => filter(row)));
      if (patch) rows.forEach((row) => Object.assign(row, patch));
      return { data: rows.slice(0, first).map((row) => join(table, row)), error: null };
    };
    const one = () => {
      const { data, error } = run();
      if (Array.isArray(data) && data.length > 1) return Promise.resolve({ data: null, error: { code: 'PGRST116', message: `${table}: ${data.length} rows` } });
      return Promise.resolve({ data: Array.isArray(data) ? data[0] ?? null : data, error });
    };
    const where = (test: (row: Row) => boolean) => { filters.push(test); return query; };
    const query: Row = {
      select: () => query, order: () => query, limit: (count: number) => { first = count; return query; },
      insert: (row: Row) => { added = insert(table, row); return query; },
      upsert: (row: Row, { onConflict }: { onConflict: string }) => {
        const existing = tables[table].find((other) => other[onConflict] === row[onConflict]);
        added = existing ? { data: Object.assign(existing, row), error: null } : insert(table, row);
        return query;
      },
      update: (values: Row) => { patch = values; return query; },
      eq: (key: string, value: unknown) => where((row) => row[key] === value),
      neq: (key: string, value: unknown) => where((row) => value === '{}' ? row[key].length > 0 : row[key] !== value),
      is: (key: string, value: unknown) => where((row) => (row[key] ?? null) === value),
      gte: (key: string, value: string) => where((row) => row[key] >= value),
      lte: (key: string, value: string) => where((row) => row[key] <= value),
      in: (key: string, values: unknown[]) => where((row) => values.includes(row[key])),
      single: one, maybeSingle: one,
      then: (resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) => Promise.resolve().then(run).then(resolve, reject),
    };
    return query;
  };
  const rpc = async (name: string, args: Row) => {
    if (name === 'booking_autopay_claim_charge') {
      const plan = tables.booking_autopay.find((row) => row.id === args.p_autopay_id)!;
      const booking = tables.bookings.find((row) => row.id === plan.booking_id);
      if (plan.status !== 'active' || plan.stop_requested_at || !plan.payment_token_id || !booking || booking.status === 'cancelled') return { data: [], error: null };
      const paid = Math.max(booking.paid_amount, tables.pilgrimage_payments.filter((row) => row.booking_id === booking.id && PAID.includes(row.status)).reduce((sum, row) => sum + row.amount, 0));
      if (args.p_base_cents > Math.round((booking.total_amount - paid) * 100)) return { data: [], error: null };
      const id = uuid();
      const { data } = insert('booking_autopay_charges', {
        id, autopay_id: plan.id, kind: args.p_kind, order_ref: `pa-${id}`, base_cents: args.p_base_cents, fee_cents: args.p_fee_cents,
        installment_on: args.p_installment_on, due_on: args.p_due_on, card_token_id: plan.payment_token_id,
      });
      return { data: data ? [{ ...data }] : [], error: null };
    }
    if (name === 'booking_autopay_record_charge') {
      const charge = tables.booking_autopay_charges.find((row) => row.id === args.p_charge_id)!;
      if (charge.state === 'paid') return { data: charge.transaction_id === args.p_transaction_id ? 'already' : 'mismatch', error: null };
      Object.assign(charge, { state: 'paid', transaction_id: args.p_transaction_id, payment_token: args.p_payment_token, paid_at: new Date().toISOString() });
      return { data: 'recorded', error: null };
    }
    return { data: null, error: null };
  };
  return { db: { from, rpc } as unknown as SupabaseClient, tables };
}

const ok = (data: Row = {}) => ({ ok: true, status: 200, data: { result: { code: '00000000' }, ...data } });
const billing = { name: 'Maria Teste', email: 'maria@example.test', address: 'Rua 1', city: 'Lisboa', postalCode: '1000-001', country: 'PT', taxIdRequested: false, nif: null };

describe('prestações automáticas', () => {
  let store: ReturnType<typeof memoryDb>;
  /** O que a Reduniq tem: pagamentos feitos, por referência. */
  let paidAtGateway: Record<string, Row>;
  let refused: boolean;
  const booking = () => store.tables.bookings[0];
  const plan = () => store.tables.booking_autopay.at(-1)!;
  const charges = () => store.tables.booking_autopay_charges;
  const automatic = () => charges().filter((row) => row.kind !== 'checkout');
  const open = () => automatic().find((row) => OPEN.includes(row.state));
  const emails = () => mocks.email.mock.calls.map(([payload]) => payload.kind);
  const adminSaid = () => mocks.admin.mock.calls.map(([, title]) => title as string);
  const verified = () => store.tables.pilgrimage_payments.filter((row) => row.status === 'verified');

  /** A Reduniq cobra: fica visível pelo token e pela pesquisa por referência. */
  const pay = (row: Row, card: string | null = null) => {
    const token = row.checkout_token ?? `token-${row.order_ref}`;
    paidAtGateway[token] = {
      success: true, status: 'success', orderRef: row.order_ref, transactionId: `tx-${row.order_ref}`,
      raw: { payment: { amount: String(row.base_cents + row.fee_cents), action: '101' }, card: { brand: 'visa', suffix: '1234', expMonth: '12', expYear: '29' }, ...(card ? { payToken: { id: card, status: '1' } } : {}) },
    };
    return token;
  };
  const autoPay = (row: Row) => acceptAutopayNotification(store.db, pay(row));
  /** Um pagamento feito de outra forma, já confirmado. */
  const manual = (amount: number, status = 'verified') => {
    store.tables.pilgrimage_payments.push({ id: `manual-${store.tables.pilgrimage_payments.length}`, booking_id: BOOKING, amount, status, method: 'bank_transfer', external_reference: null });
    if (status === 'verified') booking().paid_amount += amount;
  };
  const openPage = () => {
    vi.setSystemTime(Date.now() + 1000);
    return openAutopayCheckout(store.db, { booking: { ...booking(), pilgrimage: { title: 'Itália' } } as never, baseCents: 50000, locale: 'pt', billing });
  };
  /** Paga a página com o cartão, pelo caminho normal dos pagamentos (webhook), que no fim chama o sync. */
  const payPage = async (card: string | null = '77') => {
    const checkout = charges().filter((row) => row.kind === 'checkout').at(-1)!;
    pay(checkout, card);
    const payment = store.tables.pilgrimage_payments.find((row) => row.external_reference === checkout.order_ref)!;
    payment.status = 'verified';
    booking().paid_amount += payment.amount;
    await syncBookingAutopay(store.db, BOOKING);
  };
  const activate = async () => { await openPage(); await payPage(); };

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-01-05T12:00:00Z') });
    vi.stubEnv('BOOKING_AUTOPAY_ENABLED', '1');
    vi.resetAllMocks();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    store = memoryDb();
    paidAtGateway = {};
    refused = false;
    // 500 € de inscrição + 3 prestações: 600, 600 e 600,01.
    store.tables.pilgrimages.push({ id: 'trip', title: 'Itália', deposit_value: 500, start_date: '2027-06-01' });
    store.tables.bookings.push({
      id: BOOKING, user_id: 'user', pilgrimage_id: 'trip', status: 'confirmed', total_amount: 2300.01, paid_amount: 0, notes: 'Payment Plan: installments', view_token: 'secret',
      payment_plan: [{ date: '2027-02-10T12:00:00.000Z', amount: 600 }, { date: '2027-03-10T12:00:00.000Z', amount: 600 }, { date: '2027-04-10T11:00:00.000Z', amount: 600.01 }],
    });
    store.tables.pilgrims.push({ id: 'p1', booking_id: BOOKING, full_name: 'Maria Teste', email: 'maria@example.test', address: 'Rua 1', postal_code: '1000-001', city: 'Lisboa', country: 'PT', birth_date: '1960-01-01' });
    let recurring = 7000;
    mocks.email.mockResolvedValue(true);
    let page = 0;
    gateway.initiatePayment.mockImplementation(async () => ({ success: true, token: `checkout-token-${++page}`, url: 'https://pagamentos.reduniq.pt/pagar' }));
    gateway.getOrderStatus.mockImplementation(async (token: string) => paidAtGateway[token] ?? { success: true, status: 'pending' });
    gateway.searchTransactions.mockImplementation(async ({ orderRef, status }: Row) => ok({
      transactions: status === 3 ? (refused ? [{ token: 'refused', transaction: { status: '3' } }] : []) : Object.entries(paidAtGateway).filter(([, proof]) => proof.orderRef === orderRef).map(([token]) => ({ token, transaction: { status: '4' } })),
    }));
    gateway.createRecurringPayment.mockImplementation(async () => ok({ recurring: { id: String(++recurring) } }));
    gateway.getRecurringPayment.mockImplementation(async (id: string) => ok({ recurring: { id, status: '1' } }));
    gateway.disableRecurringPayment.mockImplementation(async (id: string) => ok({ recurring: { id, status: '2' } }));
    gateway.disablePaymentToken.mockResolvedValue(ok());
  });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); vi.restoreAllMocks(); });

  it('abre só a página do cartão, a guardar o cartão, e deixa o pagamento registado', async () => {
    await expect(openPage()).resolves.toBe('https://pagamentos.reduniq.pt/pagar');
    expect(gateway.initiatePayment).toHaveBeenCalledTimes(1);
    expect(gateway.initiatePayment).toHaveBeenCalledWith(expect.objectContaining({ amount: 512, tokenizeCard: true, solution: 117, action: 101 }));
    expect(store.tables.pilgrimage_payments[0]).toMatchObject({ amount: 500, processing_fee_amount: 12, status: 'pending', external_reference: charges()[0].order_ref });
    expect(plan()).toMatchObject({ status: 'pending', consent_version: expect.any(String) });
    expect(gateway.createRecurringPayment).not.toHaveBeenCalled();
  });

  it('se a página do cartão não abrir, não usa a lista geral nem deixa nada registado', async () => {
    gateway.initiatePayment.mockResolvedValue({ success: false, resultCode: '00300001' });
    await expect(openPage()).rejects.toMatchObject({ code: 'unavailable' });
    expect(gateway.initiatePayment).toHaveBeenCalledTimes(1);
    expect(store.tables.pilgrimage_payments).toHaveLength(0);
    expect(store.tables.booking_autopay).toHaveLength(0);
  });

  it('não marca nada enquanto o primeiro pagamento não estiver lançado na inscrição', async () => {
    await openPage();
    pay(charges()[0], '77');
    await syncBookingAutopay(store.db, BOOKING);
    expect(plan().status).toBe('pending');
    expect(gateway.createRecurringPayment).not.toHaveBeenCalled();
  });

  it('depois de pago marca só a prestação seguinte, com a taxa, mesmo com avisos repetidos', async () => {
    await activate();
    await Promise.all([syncBookingAutopay(store.db, BOOKING), syncBookingAutopay(store.db, BOOKING), reconcileAutopayBatch(store.db)]);
    expect(plan()).toMatchObject({ status: 'active', payment_token_id: '77', card: { brand: 'visa', suffix: '1234', expires: '12/29' } });
    expect(gateway.createRecurringPayment).toHaveBeenCalledTimes(1);
    expect(gateway.createRecurringPayment).toHaveBeenCalledWith(expect.objectContaining({ amountCents: 61440, startDate: '2027-02-10', tokenId: '77' }));
    expect(emails()).toEqual(['started']);
    expect(await autopayView(store.db, { ...booking(), pilgrimage: store.tables.pilgrimages[0], pilgrims: store.tables.pilgrims, payments: store.tables.pilgrimage_payments } as never))
      .toMatchObject({ status: 'active', card: { suffix: '1234' }, next: { date: '2027-02-10', amount: 614.4 }, confirming: false, cardExpiresEarly: false });
  });

  it('cobra o plano todo, sem um cêntimo a mais, e para sozinho', async () => {
    await activate();
    for (const day of ['2027-02-10', '2027-03-10', '2027-04-10']) {
      vi.setSystemTime(new Date(`${day}T12:00:00Z`));
      expect(open()!.due_on).toBe(day);
      await autoPay(open()!);
    }
    expect(booking().paid_amount).toBe(2300.01);
    expect(verified()).toHaveLength(4);
    expect(plan()).toMatchObject({ status: 'finished', payment_token_id: null, retired_tokens: [] });
    expect(gateway.createRecurringPayment).toHaveBeenCalledTimes(3);
    expect(gateway.disablePaymentToken.mock.calls).toEqual([['77']]);
    expect(emails()).toEqual(['started', 'paid', 'paid', 'finished']);
    await reconcileAutopayBatch(store.db);
    expect(gateway.createRecurringPayment).toHaveBeenCalledTimes(3);
  });

  it('se o aviso da Reduniq se perder, o cron encontra o pagamento e regista-o uma só vez', async () => {
    await activate();
    vi.setSystemTime(new Date('2027-02-10T18:00:00Z'));
    const charge = open()!;
    const token = pay(charge);
    await reconcileAutopayBatch(store.db);
    await acceptAutopayNotification(store.db, token);
    expect(store.tables.pilgrimage_payments.filter((row) => row.external_reference === charge.order_ref)).toEqual([
      expect.objectContaining({ amount: 600, processing_fee_amount: 14.4, status: 'verified', method: 'reduniq_card', billing_name: 'Maria Teste' }),
    ]);
    expect(booking().paid_amount).toBe(1100);
    expect(open()!.due_on).toBe('2027-03-10');
  });

  it('avisa 3 dias antes, uma vez', async () => {
    await activate();
    vi.setSystemTime(new Date('2027-02-06T12:00:00Z'));
    await reconcileAutopayBatch(store.db);
    expect(emails()).toEqual(['started']);
    vi.setSystemTime(new Date('2027-02-07T12:00:00Z'));
    await reconcileAutopayBatch(store.db);
    await reconcileAutopayBatch(store.db);
    expect(emails()).toEqual(['started', 'notice']);
  });

  it('pagar à mão antes da data cancela a cobrança e marca a seguinte', async () => {
    await activate();
    manual(600);
    await syncBookingAutopay(store.db, BOOKING);
    expect(gateway.disableRecurringPayment).toHaveBeenCalledWith('7001');
    expect(open()).toMatchObject({ due_on: '2027-03-10', base_cents: 60000 });
  });

  it('pagar uma parte à mão: o cartão só cobra o que falta dessa prestação', async () => {
    await activate();
    manual(250);
    await syncBookingAutopay(store.db, BOOKING);
    expect(open()).toMatchObject({ due_on: '2027-02-10', base_cents: 35000, fee_cents: 840 });
  });

  it('se a Reduniq não confirmar o cancelamento, não marca uma segunda e avisa o admin', async () => {
    await activate();
    gateway.disableRecurringPayment.mockResolvedValue({ ok: false, status: 0 });
    manual(600);
    await syncBookingAutopay(store.db, BOOKING);
    expect(gateway.createRecurringPayment).toHaveBeenCalledTimes(1);
    expect(adminSaid().join()).toContain('não foi possível cancelá-la');
    expect((await adminAutopay(store.db, [BOOKING]))[BOOKING]).toMatchObject({ status: 'active', review: true });
  });

  it('com um comprovativo em análise não cobra; depois de recusado volta a marcar com 3 dias de aviso', async () => {
    await activate();
    manual(600, 'verifying');
    await syncBookingAutopay(store.db, BOOKING);
    expect(open()).toBeUndefined();
    vi.setSystemTime(new Date('2027-02-12T12:00:00Z'));
    await reconcileAutopayBatch(store.db);
    expect(open()).toBeUndefined();
    store.tables.pilgrimage_payments.at(-1)!.status = 'rejected';
    await syncBookingAutopay(store.db, BOOKING);
    expect(open()).toMatchObject({ installment_on: '2027-02-10', due_on: '2027-02-15', base_cents: 60000 });
    vi.setSystemTime(new Date('2027-02-13T12:00:00Z'));
    await reconcileAutopayBatch(store.db);
    expect(open()!.due_on).toBe('2027-02-15');
    expect(gateway.createRecurringPayment).toHaveBeenCalledTimes(2);
  });

  it('regista a cobrança automática mesmo quando a Reduniq não diz a referência', async () => {
    await activate();
    vi.setSystemTime(new Date('2027-02-10T12:00:00Z'));
    const charge = open()!;
    const { orderRef: _, ...unnamed } = paidAtGateway[pay(charge)];
    gateway.searchTransactions.mockImplementation(async ({ orderRef }: Row) => ok({
      transactions: orderRef === charge.order_ref ? [{ token: 'unnamed', transaction: { status: '4' } }] : [],
    }));
    gateway.getOrderStatus.mockResolvedValue(unnamed);
    await acceptAutopayNotification(store.db, 'unnamed');
    await reconcileAutopayBatch(store.db);
    expect(verified().at(-1)).toMatchObject({ amount: 600, external_reference: charge.order_ref });
    expect(open()!.due_on).toBe('2027-03-10');
  });

  it('dada como concluída sem se ver o dinheiro nem a recusa: avisa o admin e não diz à pessoa que falhou', async () => {
    await activate();
    vi.setSystemTime(new Date('2027-02-20T12:00:00Z'));
    gateway.getRecurringPayment.mockImplementation(async (id: string) => ok({ recurring: { id, status: '3' } }));
    await reconcileAutopayBatch(store.db);
    expect(plan().status).toBe('active');
    expect(emails()).toEqual(['started']);
    expect(adminSaid().join()).toContain('por confirmar');
    expect(gateway.createRecurringPayment).toHaveBeenCalledTimes(1);
  });

  it('cartão recusado: avisa uma vez, não insiste, e outro cartão resolve', async () => {
    await activate();
    vi.setSystemTime(new Date('2027-02-12T12:00:00Z'));
    refused = true;
    gateway.getRecurringPayment.mockImplementation(async (id: string) => ok({ recurring: { id, status: '3' } }));
    await reconcileAutopayBatch(store.db);
    await reconcileAutopayBatch(store.db);
    expect(plan()).toMatchObject({ status: 'past_due', failed_installment_on: '2027-02-10' });
    expect(emails()).toEqual(['started', 'failed']);
    expect(gateway.createRecurringPayment).toHaveBeenCalledTimes(1);

    gateway.getRecurringPayment.mockImplementation(async (id: string) => ok({ recurring: { id, status: '1' } }));
    await changeAutopayCard(store.db, BOOKING, 'pt');
    expect(gateway.initiatePayment).toHaveBeenLastCalledWith(expect.objectContaining({ amount: 614.4, tokenizeCard: true }));
    await payPage('88');
    expect(plan()).toMatchObject({ status: 'active', payment_token_id: '88', retired_tokens: [] });
    expect(gateway.disablePaymentToken.mock.calls).toEqual([['77']]);
    expect(open()).toMatchObject({ due_on: '2027-03-10', card_token_id: '88' });
  });

  it('recusado e depois pago de outra forma: a prestação seguinte volta a sair do cartão', async () => {
    await activate();
    vi.setSystemTime(new Date('2027-02-12T12:00:00Z'));
    refused = true;
    gateway.getRecurringPayment.mockImplementationOnce(async (id: string) => ok({ recurring: { id, status: '3' } }));
    await reconcileAutopayBatch(store.db);
    expect(plan().status).toBe('past_due');
    manual(600);
    await syncBookingAutopay(store.db, BOOKING);
    expect(plan().status).toBe('active');
    expect(open()!.due_on).toBe('2027-03-10');
  });

  it('trocar de cartão com tudo em dia: a cobrança do cartão antigo sai antes de entrar a nova', async () => {
    await activate();
    vi.setSystemTime(Date.now() + 1000);
    await changeAutopayCard(store.db, BOOKING, 'pt');
    expect(open()).toMatchObject({ card_token_id: '77' });
    await payPage('88');
    expect(gateway.disableRecurringPayment).toHaveBeenCalledWith('7001');
    expect(open()).toMatchObject({ due_on: '2027-03-10', card_token_id: '88' });
    expect(gateway.disablePaymentToken.mock.calls).toEqual([['77']]);
  });

  it('sem resposta da Reduniq ao marcar: fica por rever e nunca repete o pedido', async () => {
    gateway.createRecurringPayment.mockResolvedValue({ ok: false, status: 0 });
    await activate();
    await reconcileAutopayBatch(store.db);
    expect(gateway.createRecurringPayment).toHaveBeenCalledTimes(1);
    expect(open()).toMatchObject({ state: 'review', gateway_id: null });
    expect(adminSaid()).toContain('Prestação automática por rever: a próxima cobrança não ficou confirmada');
    // Se afinal foi cobrada, o dinheiro é registado na mesma.
    vi.setSystemTime(new Date('2027-02-10T18:00:00Z'));
    pay(open()!);
    await reconcileAutopayBatch(store.db);
    expect(booking().paid_amount).toBe(1100);
  });

  it('se a Reduniq marcar outro valor, cancela logo e avisa', async () => {
    gateway.getRecurringPayment.mockImplementation(async (id: string) => ok({ recurring: { id }, payment: { amount: '999' } }));
    await activate();
    expect(gateway.disableRecurringPayment).toHaveBeenCalledWith('7001');
    expect(open()).toBeUndefined();
    expect(emails()).toEqual([]);
    expect(adminSaid().join()).toContain('outra data ou valor');
  });

  it('recusa um pagamento com outro valor', async () => {
    await activate();
    const token = pay(open()!);
    paidAtGateway[token].raw.payment.amount = '1';
    await expect(acceptAutopayNotification(store.db, token)).rejects.toThrow('unmatched_payment');
    expect(verified()).toHaveLength(1);
  });

  it('desligar desmarca, apaga o cartão, avisa e deixa ligar outra vez', async () => {
    await activate();
    await expect(stopAutopay(store.db, BOOKING, 'pilgrim')).resolves.toBe(true);
    expect(gateway.disableRecurringPayment).toHaveBeenCalledWith('7001');
    expect(gateway.disablePaymentToken).toHaveBeenCalledWith('77');
    expect(plan()).toMatchObject({ status: 'stopped', stop_reason: 'pilgrim', payment_token_id: null });
    expect(emails()).toEqual(['started', 'stopped']);
    await reconcileAutopayBatch(store.db);
    expect(gateway.createRecurringPayment).toHaveBeenCalledTimes(1);
    await openPage();
    expect(store.tables.booking_autopay).toHaveLength(2);
  });

  it('se a Reduniq falhar ao desligar, não diz que está desligado e o cron insiste', async () => {
    await activate();
    gateway.disableRecurringPayment.mockResolvedValueOnce({ ok: false, status: 0 });
    await expect(stopAutopay(store.db, BOOKING, 'pilgrim')).resolves.toBe(false);
    expect(await autopayView(store.db, { ...booking() } as never)).toEqual({ status: 'stopping' });
    expect(emails()).toEqual(['started']);
    await reconcileAutopayBatch(store.db);
    expect(plan().status).toBe('stopped');
    expect(emails()).toEqual(['started', 'stopped']);
  });

  it('se o cartão não ficar apagado, volta a tentar', async () => {
    await activate();
    gateway.disablePaymentToken.mockResolvedValueOnce({ ok: false, status: 0 });
    await stopAutopay(store.db, BOOKING, 'pilgrim');
    expect(plan().retired_tokens).toEqual(['77']);
    await reconcileAutopayBatch(store.db);
    expect(plan().retired_tokens).toEqual([]);
    expect(gateway.disablePaymentToken).toHaveBeenCalledTimes(2);
  });

  it('não apaga um cartão que ainda paga um donativo mensal', async () => {
    await activate();
    store.tables.donation_subscriptions.push({ id: 'd1', payment_token_id: '77', status: 'active' });
    await stopAutopay(store.db, BOOKING, 'pilgrim');
    expect(gateway.disablePaymentToken).not.toHaveBeenCalled();
    expect(plan().retired_tokens).toEqual([]);
  });

  it('dinheiro recebido depois de desligar fica registado e o admin sabe', async () => {
    await activate();
    vi.setSystemTime(new Date('2027-02-10T12:00:00Z'));
    const charge = open()!;
    await stopAutopay(store.db, BOOKING, 'pilgrim');
    pay(charge);
    await reconcileAutopayBatch(store.db);
    expect(booking().paid_amount).toBe(1100);
    expect(adminSaid()).toContain('Prestação cobrada depois de desligado o pagamento automático');
  });

  it('inscrição cancelada: desmarca, apaga o cartão, e um pagamento tardio não a reativa', async () => {
    await activate();
    vi.setSystemTime(new Date('2027-02-10T12:00:00Z'));
    const charge = open()!;
    booking().status = 'cancelled';
    await syncBookingAutopay(store.db, BOOKING);
    expect(plan()).toMatchObject({ status: 'stopped', stop_reason: 'booking_cancelled' });
    expect(gateway.disablePaymentToken).toHaveBeenCalledWith('77');
    await autoPay(charge);
    expect(booking().status).toBe('cancelled');
    expect(adminSaid()).toContain('Prestação cobrada numa inscrição cancelada: é preciso devolver');
  });

  it('inscrição eliminada: desmarca tudo, e dinheiro tardio vai para o admin', async () => {
    await activate();
    vi.setSystemTime(new Date('2027-02-10T12:00:00Z'));
    const charge = open()!;
    const id = await liveAutopayId(store.db, BOOKING);
    store.tables.bookings.length = 0;
    plan().booking_id = null;
    await reconcileAutopay(store.db, id!);
    expect(plan().status).toBe('stopped');
    await autoPay(charge);
    await reconcileAutopayBatch(store.db);
    expect(adminSaid().filter((title) => title.includes('eliminada a inscrição'))).toHaveLength(1);
  });

  it('o admin muda o plano: a cobrança acompanha a nova data e valor', async () => {
    await activate();
    booking().payment_plan = JSON.stringify([{ date: '2027-02-20', amount: 900 }, { date: '2027-03-20', amount: 900.01 }]);
    await reconcileAutopayBatch(store.db);
    expect(open()).toMatchObject({ due_on: '2027-02-20', base_cents: 90000 });
    expect(gateway.disableRecurringPayment).toHaveBeenCalledWith('7001');
  });

  it('nunca cobra depois de a viagem começar', async () => {
    await activate();
    store.tables.pilgrimages[0].start_date = '2027-01-05';
    await reconcileAutopayBatch(store.db);
    expect(plan()).toMatchObject({ status: 'stopped', stop_reason: 'plan_ended' });
  });

  it('pagou, mas o banco não deixou guardar o cartão: diz-lhe, e nada fica marcado', async () => {
    await openPage();
    await payPage(null);
    expect(plan()).toMatchObject({ status: 'stopped', stop_reason: 'no_card' });
    expect(emails()).toEqual(['not_saved']);
    expect(gateway.createRecurringPayment).not.toHaveBeenCalled();
  });

  it('página de pagamento abandonada: fecha-se sozinha e sem emails', async () => {
    await openPage();
    vi.setSystemTime(new Date('2027-01-08T12:00:00Z'));
    await reconcileAutopayBatch(store.db);
    expect(plan()).toMatchObject({ status: 'stopped', stop_reason: 'checkout_failed' });
    expect(emails()).toEqual([]);
  });

  describe('pagar já com o cartão guardado', () => {
    const charged = async ({ orderRef, amountCents }: Row) => {
      paidAtGateway['now-token'] = { success: true, status: 'success', orderRef, transactionId: 'tx-now', raw: { payment: { amount: String(amountCents), action: '101' } } };
      return { ok: true, status: 200, data: { result: { code: '13000000000' }, transaction: { status: '4' }, token: 'now-token' } };
    };

    it('cancela a marcada, cobra e marca a seguinte', async () => {
      await activate();
      gateway.doPaymentToken.mockImplementation(async (params: Row) => {
        expect(gateway.disableRecurringPayment).toHaveBeenCalledWith('7001');
        return charged(params);
      });
      await expect(payWithSavedCard(store.db, BOOKING, 600)).resolves.toBe(true);
      expect(gateway.doPaymentToken).toHaveBeenCalledWith(expect.objectContaining({ amountCents: 61440, tokenId: '77' }));
      expect(booking().paid_amount).toBe(1100);
      expect(open()!.due_on).toBe('2027-03-10');
    });

    it('paga o que falta todo e para', async () => {
      await activate();
      gateway.doPaymentToken.mockImplementation(charged);
      await payWithSavedCard(store.db, BOOKING, 1800.01);
      expect(plan().status).toBe('finished');
      expect(emails()).toEqual(['started', 'finished']);
    });

    it('dois cliques seguidos cobram uma vez', async () => {
      await activate();
      gateway.doPaymentToken.mockImplementation(charged);
      const results = await Promise.allSettled([payWithSavedCard(store.db, BOOKING, 600), payWithSavedCard(store.db, BOOKING, 600)]);
      expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
      expect(gateway.doPaymentToken).toHaveBeenCalledTimes(1);
      expect(booking().paid_amount).toBe(1100);
    });

    it('recusado: nada muda e a prestação volta a ficar marcada para o seu dia', async () => {
      await activate();
      gateway.doPaymentToken.mockResolvedValue({ ok: true, status: 200, data: { result: { code: '10000000005' }, transaction: { status: '3' } } });
      await expect(payWithSavedCard(store.db, BOOKING, 600)).rejects.toMatchObject({ code: 'declined' });
      expect(booking().paid_amount).toBe(500);
      expect(plan().status).toBe('active');
      expect(open()).toMatchObject({ kind: 'scheduled', due_on: '2027-02-10' });
    });

    it('sem resposta: fica por confirmar, não repete nem marca outra, e depois acerta-se', async () => {
      await activate();
      gateway.doPaymentToken.mockResolvedValue({ ok: false, status: 0 });
      await expect(payWithSavedCard(store.db, BOOKING, 600)).resolves.toBe(false);
      expect(open()).toMatchObject({ kind: 'now', state: 'review' });
      await expect(payWithSavedCard(store.db, BOOKING, 600)).rejects.toMatchObject({ code: 'busy' });
      expect(gateway.doPaymentToken).toHaveBeenCalledTimes(1);
      expect(gateway.createRecurringPayment).toHaveBeenCalledTimes(1);
      pay(open()!);
      await reconcileAutopayBatch(store.db);
      expect(booking().paid_amount).toBe(1100);
      expect(open()).toMatchObject({ kind: 'scheduled', due_on: '2027-03-10' });
    });

    it('sem resposta e afinal não cobrou: ao fim de uma hora volta a marcar', async () => {
      await activate();
      gateway.doPaymentToken.mockResolvedValue({ ok: false, status: 0 });
      await payWithSavedCard(store.db, BOOKING, 600);
      vi.setSystemTime(new Date('2027-01-05T13:30:00Z'));
      await reconcileAutopayBatch(store.db);
      expect(open()).toMatchObject({ kind: 'scheduled', due_on: '2027-02-10' });
      expect(plan().status).toBe('active');
      expect(emails()).toEqual(['started']);
    });

    it.each([0, -5, 1800.02, Number.NaN])('recusa o valor %s', async (amount) => {
      await activate();
      await expect(payWithSavedCard(store.db, BOOKING, amount)).rejects.toMatchObject({ code: 'invalid_amount' });
      expect(gateway.doPaymentToken).not.toHaveBeenCalled();
    });

    it('no dia da cobrança automática não cobra por cima', async () => {
      await activate();
      vi.setSystemTime(new Date('2027-02-10T08:00:00Z'));
      await expect(payWithSavedCard(store.db, BOOKING, 600)).rejects.toMatchObject({ code: 'busy' });
      expect(gateway.doPaymentToken).not.toHaveBeenCalled();
    });
  });

  it('desligada ao público, só as inscrições do piloto podem ligar', async () => {
    const view = () => autopayView(store.db, { ...booking(), pilgrimage: store.tables.pilgrimages[0], pilgrims: store.tables.pilgrims, payments: [] } as never);
    expect(await view()).toEqual({ status: 'available' });
    vi.stubEnv('BOOKING_AUTOPAY_ENABLED', '');
    expect(await view()).toBeUndefined();
    vi.stubEnv('BOOKING_AUTOPAY_PILOT_BOOKINGS', `outra, ${BOOKING}`);
    expect(await view()).toEqual({ status: 'available' });
  });

  it('antes de a migração ser aplicada, nada disto existe e nada falha', async () => {
    const missing: Row = {};
    for (const name of ['select', 'eq', 'in', 'neq', 'is', 'order', 'limit']) missing[name] = () => missing;
    const answer = { data: null, error: { code: 'PGRST205' } };
    missing.maybeSingle = async () => answer;
    missing.then = (resolve: (value: unknown) => unknown) => Promise.resolve(answer).then(resolve);
    const db = { from: () => missing } as unknown as SupabaseClient;
    expect(await autopayView(db, booking() as never)).toBeUndefined();
    await expect(syncBookingAutopay(db, BOOKING)).resolves.toBeUndefined();
    await expect(reconcileAutopayBatch(db)).resolves.toEqual({ checked: 0, failed: 0 });
    await expect(adminAutopay(db, [BOOKING])).resolves.toEqual({});
    await expect(liveAutopayId(db, BOOKING)).resolves.toBeNull();
  });
});

describe('o que falta cobrar', () => {
  const base = { id: 'b', status: 'confirmed', total_amount: 1000, paid_amount: 100, pilgrims: [], pilgrimage: { deposit_value: 100, start_date: '2027-06-01' }, payment_plan: [{ date: '2027-02-10', amount: 450 }, { date: '2027-03-10', amount: 450 }] };
  const amounts = (values: Row, paying = 0) => bookingInstallments({ ...base, ...values }, paying).map((step) => step.amountCents);

  it('nunca passa do que falta na inscrição', () => {
    expect(amounts({})).toEqual([45000, 45000]);
    expect(amounts({ total_amount: 700 })).toEqual([45000, 15000]);
    expect(amounts({ paid_amount: 700 })).toEqual([30000]);
    expect(amounts({}, 45000)).toEqual([45000]);
    expect(amounts({ notes: 'Payment Plan: full' })).toEqual([]);
  });

  it.each([
    [{ status: 'canceled' }, 'cancelled'], [{ total_amount: 0 }, 'wait'], [{ paid_amount: 1000 }, 'paid'], [{ payment_plan: null }, 'ended'],
    [{ payments: [{ amount: 0, status: 'verifying' }] }, 'wait'], [{}, 'due'],
  ])('%o fica «%s»', (values, kind) => {
    expect(nextInstallment({ ...base, ...values } as never, '2027-01-05').kind).toBe(kind);
  });
});

describe('emails das prestações automáticas', () => {
  const kinds = ['started', 'not_saved', 'notice', 'paid', 'failed', 'stopped', 'finished'] as const;
  it.each(kinds.flatMap((kind) => (['pt', 'en'] as const).map((locale) => [kind, locale] as const)))('%s em %s', (kind, locale) => {
    const { subject, html } = renderBookingAutopayEmail({
      kind, locale, recipientName: 'Maria <b>Teste</b>', pilgrimageName: 'Itália', cardSuffix: '1234', amount: 614.4, chargeOn: '2027-02-10',
      upcoming: [{ date: '2027-02-10', amount: 614.4 }, { date: '2027-03-10', amount: 614.41 }], cardExpires: '02/27', bookingUrl: 'https://example.test/i',
    });
    expect(subject).toContain('Itália');
    expect(html).toContain('https://example.test/i');
    expect(html).not.toMatch(/undefined|null|NaN|<b>Teste/);
    if (['started', 'notice', 'paid', 'failed'].includes(kind)) expect(html).toContain('614');
  });
});
