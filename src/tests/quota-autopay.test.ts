import type { SupabaseClient } from '@supabase/supabase-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  gateway: {
    initiatePayment: vi.fn(), getOrderStatus: vi.fn(), searchTransactions: vi.fn(), createRecurringPayment: vi.fn(),
    getRecurringPayment: vi.fn(), disableRecurringPayment: vi.fn(), disablePaymentToken: vi.fn(),
  },
  email: vi.fn(), receipt: vi.fn(), admin: vi.fn(), db: null as unknown,
}));
vi.mock('../lib/reduniq/client', () => ({ reduniqClient: mocks.gateway }));
vi.mock('../lib/supabase', () => ({ get supabaseServer() { return mocks.db; } }));
vi.mock('../lib/email', () => ({ sendQuotaAutopayEmail: mocks.email, sendMemberReceiptEmail: mocks.receipt, sendMembershipNotification: vi.fn() }));
vi.mock('../lib/marketing-email', () => ({ sendMarketingEmail: vi.fn() }));
vi.mock('../lib/member-diploma', () => ({ generateMemberDiplomaPdf: async () => new Uint8Array() }));
vi.mock('../lib/admin-notifications', () => ({ createAdminNotification: mocks.admin }));

import { renderQuotaAutopayEmail } from '../lib/email/members';
import { handleMembershipSuccess } from '../lib/payment-handlers';
import { chargeDay, chargeDayFrom, nextChargeAfterPaying } from '../lib/quota-autopay-dates';
import {
  changeQuotaCard, membersOnAutopay, mobileQuotaAutopay, quotaAutopayView, reconcileQuotaAutopayBatch, startQuotaAutopay, stopQuotaAutopay, syncQuotaAutopay,
} from '../lib/reduniq/quota-autopay';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;
const { gateway } = mocks;
const USER = '11111111-1111-4111-8111-111111111111';
const OPEN = ['creating', 'scheduled', 'review'];
const LIVE = ['pending', 'active'];

/** Base de dados em memória, com as mesmas regras da migração. */
function memoryDb() {
  const tables: Record<string, Row[]> = {
    membros: [], pagamentos_quotas: [], quota_autopay: [], quota_autopay_charges: [], donation_subscriptions: [], booking_autopay: [],
    email_notifications: [], referral_rewards: [], factpt_settings: [{ environment: 'production', auto_issue_reconciled_quotas: true }],
  };
  let sequence = 0;
  const uuid = () => `00000000-0000-4000-8000-${String(++sequence).padStart(12, '0')}`;
  const unique = (table: string, row: Row) => tables[table].some((other) => other.id === row.id
    || (table === 'quota_autopay' && LIVE.includes(row.status) && LIVE.includes(other.status) && other.user_id === row.user_id)
    || (table === 'quota_autopay_charges' && (other.order_ref === row.order_ref || (row.kind === 'renewal' && other.kind === 'renewal' && other.autopay_id === row.autopay_id
      && ((OPEN.includes(row.state) && OPEN.includes(other.state)) || (other.renews_from === row.renews_from && [...OPEN, 'paid'].includes(other.state)))))));
  const insert = (table: string, row: Row) => {
    const defaults = table === 'quota_autopay' ? { status: 'pending', payment_token_id: null, card: null, retired_tokens: [], stop_requested_at: null, stop_reason: null, stopped_at: null, last_error: null }
      : table === 'quota_autopay_charges' ? { state: 'creating', renews_from: null, card_token_id: null, checkout_token: null, gateway_id: null, transaction_id: null, payment_token: null, payment_id: null, paid_at: null, recorded_at: null } : {};
    const saved: Row = { id: uuid(), created_at: new Date().toISOString(), ...defaults, ...row };
    if (unique(table, saved)) return { data: null, error: { code: '23505' } };
    tables[table].push(saved);
    return { data: saved, error: null };
  };
  const from = (table: string) => {
    const filters: ((row: Row) => boolean)[] = [];
    let patch: Row | null = null;
    let added: ReturnType<typeof insert> | null = null;
    let first = Infinity;
    let order: [string, boolean] | null = null;
    const run = () => {
      if (added) return { data: added.data && { ...added.data }, error: added.error };
      let rows = tables[table].filter((row) => filters.every((filter) => filter(row)));
      if (patch) rows.forEach((row) => Object.assign(row, patch));
      if (order) { const [key, up] = order; rows = [...rows].reverse().sort((a, b) => String(a[key]).localeCompare(String(b[key])) * (up ? 1 : -1)); }
      return { data: rows.slice(0, first).map((row) => ({ ...row })), error: null };
    };
    const one = () => {
      const { data, error } = run();
      if (Array.isArray(data) && data.length > 1) return Promise.resolve({ data: null, error: { code: 'PGRST116', message: `${table}: ${data.length} rows` } });
      return Promise.resolve({ data: Array.isArray(data) ? data[0] ?? null : data, error });
    };
    const where = (test: (row: Row) => boolean) => { filters.push(test); return query; };
    const query: Row = {
      select: () => query,
      order: (key: string, options?: { ascending?: boolean }) => { order = [key, options?.ascending !== false]; return query; },
      limit: (count: number) => { first = count; return query; },
      insert: (row: Row) => { added = insert(table, row); return query; },
      update: (values: Row) => { patch = values; return query; },
      match: (values: Row) => where((row) => Object.entries(values).every(([key, value]) => row[key] === value)),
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
    if (name === 'quota_autopay_claim_charge') {
      const plan = tables.quota_autopay.find((row) => row.id === args.p_autopay_id)!;
      const member = tables.membros.find((row) => row.id === plan.user_id);
      if (plan.status !== 'active' || plan.stop_requested_at || !plan.payment_token_id || !member?.is_membro || member.proxima_quota !== args.p_renews_from) return { data: [], error: null };
      const id = uuid();
      const { data } = insert('quota_autopay_charges', {
        id, autopay_id: plan.id, kind: 'renewal', order_ref: `qa-${id}`, amount_cents: args.p_amount_cents, renews_from: args.p_renews_from,
        due_on: args.p_due_on, card_token_id: plan.payment_token_id,
      });
      return { data: data ? [{ ...data }] : [], error: null };
    }
    if (name === 'quota_autopay_record_charge') {
      const charge = tables.quota_autopay_charges.find((row) => row.id === args.p_charge_id)!;
      if (charge.state === 'paid') return { data: charge.transaction_id === args.p_transaction_id ? 'already' : 'mismatch', error: null };
      Object.assign(charge, { state: 'paid', transaction_id: args.p_transaction_id, payment_token: args.p_payment_token, paid_at: new Date().toISOString() });
      return { data: 'recorded', error: null };
    }
    return { data: null, error: null };
  };
  return { db: { from, rpc } as unknown as SupabaseClient, tables };
}

const ok = (data: Row = {}) => ({ ok: true, status: 200, data: { result: { code: '00000000' }, ...data } });

describe('renovação automática da quota', () => {
  let store: ReturnType<typeof memoryDb>;
  let paidAtGateway: Record<string, Row>;
  let refused: boolean;
  const member = () => store.tables.membros[0];
  const plan = () => store.tables.quota_autopay.at(-1)!;
  const charges = () => store.tables.quota_autopay_charges;
  const renewals = () => charges().filter((row) => row.kind === 'renewal');
  const open = () => renewals().find((row) => OPEN.includes(row.state));
  const payments = () => store.tables.pagamentos_quotas;
  const paid = () => payments().filter((row) => row.estado === 'pago');
  const emails = () => mocks.email.mock.calls.map(([payload]) => payload.kind);
  const adminSaid = () => mocks.admin.mock.calls.map(([, title]) => title as string).join(' | ');
  const go = (date: string) => vi.setSystemTime(new Date(`${date}T12:00:00Z`));
  const cron = () => reconcileQuotaAutopayBatch(store.db);

  /** A Reduniq cobra: fica visível pelo token e pela pesquisa por referência. */
  const pay = (row: Row, card: string | null = null, expires = ['12', '35']) => {
    const token = row.checkout_token ?? `token-${row.order_ref}`;
    paidAtGateway[token] = {
      success: true, status: 'success', orderRef: row.order_ref, transactionId: `tx-${row.order_ref}`,
      raw: { payment: { amount: String(row.amount_cents), action: '101' }, card: { brand: 'visa', suffix: '1234', expMonth: expires[0], expYear: expires[1] }, ...(card ? { payToken: { id: card, status: '1' } } : {}) },
    };
  };
  /** O caminho normal de qualquer quota: o webhook confirma e no fim chama o sync. */
  const confirm = async (payment: Row) => {
    await handleMembershipSuccess({
      supabaseServer: store.db, amountCents: Math.round(payment.valor * 100), currency: 'EUR', paymentReference: payment.payment_intent_id,
      externalReference: payment.external_reference, method: 'reduniq', metadata: { type: 'membership', userId: USER },
    });
    await syncQuotaAutopay(store.db, USER);
  };
  const payPage = async (card: string | null = '77', expires?: string[]) => {
    const checkout = charges().filter((row) => row.kind === 'checkout').at(-1)!;
    pay(checkout, card, expires);
    await confirm(payments().find((row) => row.external_reference === checkout.order_ref)!);
  };
  const activate = async (expires?: string[]) => { await startQuotaAutopay(store.db, USER, 'pt'); await payPage('77', expires); };
  /** Uma quota paga por PIX, no site. */
  const payByPix = async () => {
    const payment = { id: `pix-${payments().length}`, user_id: USER, valor: 25.6, estado: 'pendente', payment_intent_id: `pix-token-${payments().length}`, external_reference: `pix-ref-${payments().length}`, notes: '[renewal]' };
    payments().push(payment);
    await confirm(payment);
  };

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    go('2027-01-05');
    vi.stubEnv('QUOTA_AUTOPAY_ENABLED', '1');
    vi.stubEnv('MEMBERSHIP_AMOUNT_EUR', '25');
    vi.resetAllMocks();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    store = memoryDb();
    mocks.db = store.db;
    paidAtGateway = {};
    refused = false;
    store.tables.membros.push({
      id: USER, nome: 'Maria Teste', email: 'maria@example.test', country: 'PT', nif: null, is_membro: true, estado_quota: 'pago',
      proxima_quota: '2027-01-31', tipo_subscricao: 'regulares', numero_socio: 12, diploma_enviado_at: '2026-01-01',
    });
    mocks.email.mockResolvedValue(true);
    let recurring = 7000;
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

  it('calcula os dias a partir do fim da quota', () => {
    expect(chargeDay('2028-01-31')).toBe('2028-01-15');
    expect(chargeDayFrom('2028-01-31', '2028-01-14')).toBe('2028-01-15');
    expect(chargeDayFrom('2028-01-31', '2028-01-20')).toBe('2028-01-23');
    expect(chargeDayFrom('2028-01-31', '2028-01-30')).toBeNull();
    const current = { is_membro: true, estado_quota: 'pago', proxima_quota: '2028-01-31' };
    expect(nextChargeAfterPaying(null, new Date('2027-06-10'))).toBe('2028-01-15');
    expect(nextChargeAfterPaying(null, new Date('2027-12-10'))).toBe('2028-01-15');
    expect(nextChargeAfterPaying(current, new Date('2027-12-10'))).toBe('2029-01-15');
    expect(nextChargeAfterPaying(current, new Date('2028-01-10'))).toBe('2029-01-15');
  });

  it('abre só a página do cartão, com a taxa, e deixa o pagamento registado como qualquer quota', async () => {
    await expect(startQuotaAutopay(store.db, USER, 'pt')).resolves.toBe('https://pagamentos.reduniq.pt/pagar');
    expect(gateway.initiatePayment).toHaveBeenCalledWith(expect.objectContaining({ amount: 25.6, tokenizeCard: true, solution: 117 }));
    expect(payments()).toEqual([expect.objectContaining({ valor: 25.6, estado: 'pendente', metodo_pagamento: 'reduniq_card', external_reference: charges()[0].order_ref })]);
    expect(plan()).toMatchObject({ status: 'pending', consent_version: 'quota-annual-v1', consented_at: expect.any(String) });
    expect(gateway.createRecurringPayment).not.toHaveBeenCalled();
  });

  it('se a página do cartão não abrir, não usa a lista geral nem deixa nada registado', async () => {
    gateway.initiatePayment.mockResolvedValue({ success: false, resultCode: '00300001', error: 'invalid payment solution' });
    await expect(startQuotaAutopay(store.db, USER, 'pt')).rejects.toMatchObject({ code: 'unavailable' });
    expect(gateway.initiatePayment).toHaveBeenCalledTimes(1);
    expect(payments()).toHaveLength(0);
    expect(store.tables.quota_autopay).toHaveLength(0);
  });

  it('depois de pago guarda o cartão, diz a data e não marca nada na Reduniq durante o ano', async () => {
    await activate();
    expect(member().proxima_quota).toBe('2028-01-31');
    expect(plan()).toMatchObject({ status: 'active', payment_token_id: '77', card: { brand: 'visa', suffix: '1234', expires: '12/35' } });
    expect(mocks.email).toHaveBeenCalledWith(expect.objectContaining({ kind: 'started', chargeOn: '2028-01-15', amount: 25.6 }));
    go('2027-12-20');
    await cron();
    expect(gateway.createRecurringPayment).not.toHaveBeenCalled();
    expect(emails()).toEqual(['started']);
    expect(await quotaAutopayView(store.db, USER)).toMatchObject({ status: 'active', chargeOn: '2028-01-15', amountCents: 2560, confirming: false, changeFrom: null });
    expect(await membersOnAutopay(store.db)).toEqual(new Set([USER]));
  });

  it('quinze dias antes marca uma só cobrança e avisa, mesmo com o cron repetido', async () => {
    await activate();
    go('2027-12-30');
    await cron();
    expect(gateway.createRecurringPayment).not.toHaveBeenCalled();
    go('2027-12-31');
    await cron();
    await Promise.all([cron(), syncQuotaAutopay(store.db, USER)]);
    expect(gateway.createRecurringPayment).toHaveBeenCalledTimes(1);
    expect(gateway.createRecurringPayment).toHaveBeenCalledWith(expect.objectContaining({ amountCents: 2560, startDate: '2028-01-15', tokenId: '77' }));
    expect(emails()).toEqual(['started', 'notice']);
  });

  it('dois pedidos ao mesmo tempo nunca marcam duas cobranças', async () => {
    await activate();
    go('2027-12-31');
    await Promise.all([cron(), cron(), syncQuotaAutopay(store.db, USER)]);
    expect(gateway.createRecurringPayment).toHaveBeenCalledTimes(1);
    expect(renewals()).toHaveLength(1);
  });

  it('cobra todos os anos, uma vez, e lança cada uma como uma quota normal', async () => {
    await activate();
    for (const year of [2028, 2029, 2030]) {
      go(`${year}-01-02`);
      await cron();
      const charge = open()!;
      expect(charge).toMatchObject({ due_on: `${year}-01-15`, renews_from: `${year}-01-31` });
      go(`${year}-01-15`);
      pay(charge);
      await cron();
      await cron();
      expect(payments().filter((row) => row.external_reference === charge.order_ref)).toEqual([
        expect.objectContaining({ id: charge.id, user_id: USER, valor: 25.6, estado: 'pago', metodo_pagamento: 'reduniq_card', factpt_review_required: false }),
      ]);
      expect(member().proxima_quota).toBe(`${year + 1}-01-31`);
    }
    expect(paid()).toHaveLength(4);
    expect(gateway.createRecurringPayment).toHaveBeenCalledTimes(3);
    expect(mocks.receipt).toHaveBeenCalledTimes(4);
    // Só o «Renovação» de sempre, um por quota.
    expect(adminSaid()).toBe(Array(4).fill('Renovação').join(' | '));
  });

  it('regista a cobrança mesmo quando a Reduniq não diz a referência', async () => {
    await activate();
    go('2028-01-02');
    await cron();
    go('2028-01-15');
    pay(open()!);
    delete paidAtGateway[`token-${open()!.order_ref}`].orderRef;
    const ref = open()!.order_ref;
    gateway.searchTransactions.mockImplementation(async ({ orderRef }: Row) => ok({ transactions: orderRef === ref ? [{ token: `token-${ref}`, transaction: { status: '4' } }] : [] }));
    await cron();
    expect(member().proxima_quota).toBe('2029-01-31');
  });

  it('quem paga por PIX antes do dia não é cobrado, e a renovação continua no ano seguinte', async () => {
    await activate();
    go('2028-01-02');
    await cron();
    await payByPix();
    expect(gateway.disableRecurringPayment).toHaveBeenCalledWith('7001');
    expect(open()).toBeUndefined();
    go('2028-01-20');
    await cron();
    expect(gateway.createRecurringPayment).toHaveBeenCalledTimes(1);
    go('2029-01-02');
    await cron();
    expect(open()).toMatchObject({ due_on: '2029-01-15' });
  });

  it('se as duas entrarem, regista as duas e avisa o admin para devolver', async () => {
    await activate();
    go('2028-01-02');
    await cron();
    const charge = open()!;
    go('2028-01-15');
    pay(charge);
    member().proxima_quota = '2029-01-31';
    await cron();
    expect(payments().find((row) => row.id === charge.id)).toMatchObject({ estado: 'pago' });
    expect(member().proxima_quota).toBe('2029-01-31');
    expect(adminSaid()).toContain('paga duas vezes');
  });

  it('se a Reduniq não confirmar o cancelamento, não marca outra e avisa o admin', async () => {
    await activate();
    go('2028-01-02');
    await cron();
    gateway.disableRecurringPayment.mockResolvedValue({ ok: false, status: 0 });
    await payByPix();
    expect(gateway.createRecurringPayment).toHaveBeenCalledTimes(1);
    expect(open()).toMatchObject({ state: 'scheduled' });
    expect(adminSaid()).toContain('não foi possível cancelá-la');
  });

  it('cartão recusado: desliga, apaga o cartão, avisa uma vez e não tenta de novo', async () => {
    await activate();
    go('2028-01-02');
    await cron();
    refused = true;
    gateway.getRecurringPayment.mockImplementation(async (id: string) => ok({ recurring: { id, status: '3' } }));
    go('2028-01-16');
    await cron();
    expect(emails()).toEqual(['started', 'notice']);
    go('2028-01-17');
    await cron();
    await cron();
    expect(plan()).toMatchObject({ status: 'stopped', stop_reason: 'card_declined', payment_token_id: null });
    expect(gateway.disablePaymentToken.mock.calls).toEqual([['77']]);
    expect(emails()).toEqual(['started', 'notice', 'failed']);
    expect(gateway.createRecurringPayment).toHaveBeenCalledTimes(1);
    expect(member()).toMatchObject({ is_membro: true, proxima_quota: '2028-01-31' });
    expect(await quotaAutopayView(store.db, USER)).toEqual({ status: 'available', problem: 'card_declined' });
    await payByPix();
    expect(await quotaAutopayView(store.db, USER)).toEqual({ status: 'available', problem: null });
  });

  it('sem ver a recusa na Reduniq, nunca diz à pessoa que falhou', async () => {
    await activate();
    go('2028-01-02');
    await cron();
    gateway.getRecurringPayment.mockImplementation(async (id: string) => ok({ recurring: { id, status: '3' } }));
    go('2028-01-18');
    await cron();
    expect(emails()).not.toContain('failed');
    expect(adminSaid()).toContain('por confirmar');
  });

  it('cartão que caduca antes do dia: não tenta, desliga e avisa', async () => {
    await activate(['11', '27']);
    expect(await quotaAutopayView(store.db, USER)).toMatchObject({ cardExpiresEarly: true });
    go('2027-12-31');
    await cron();
    expect(gateway.createRecurringPayment).not.toHaveBeenCalled();
    expect(plan()).toMatchObject({ status: 'stopped', stop_reason: 'card_expired' });
    expect(emails()).toEqual(['started', 'expired']);
  });

  it('marcação sem resposta fica por rever e nunca é repetida', async () => {
    await activate();
    gateway.createRecurringPayment.mockResolvedValue({ ok: false, status: 0 });
    go('2028-01-02');
    await cron();
    await cron();
    expect(gateway.createRecurringPayment).toHaveBeenCalledTimes(1);
    expect(open()).toMatchObject({ state: 'review' });
    expect(adminSaid()).toContain('por rever');
  });

  it('desliga logo, apaga o cartão e não volta a cobrar', async () => {
    await activate();
    await expect(stopQuotaAutopay(store.db, USER, 'member')).resolves.toBe(true);
    expect(plan()).toMatchObject({ status: 'stopped', stop_reason: 'member', payment_token_id: null, retired_tokens: [] });
    expect(gateway.disablePaymentToken).toHaveBeenCalledWith('77');
    expect(emails()).toEqual(['started', 'stopped']);
    go('2028-01-02');
    await cron();
    expect(gateway.createRecurringPayment).not.toHaveBeenCalled();
    expect(member().proxima_quota).toBe('2028-01-31');
  });

  it('desligar com a cobrança marcada espera pela Reduniq, e o cron insiste', async () => {
    await activate();
    go('2028-01-02');
    await cron();
    gateway.disableRecurringPayment.mockResolvedValueOnce({ ok: false, status: 0 });
    await expect(stopQuotaAutopay(store.db, USER, 'member')).resolves.toBe(false);
    expect(await quotaAutopayView(store.db, USER)).toEqual({ status: 'stopping' });
    await cron();
    expect(plan().status).toBe('stopped');
    expect(renewals().at(-1)!.state).toBe('cancelled');
  });

  it('dinheiro que entra depois de desligar fica registado e o admin sabe', async () => {
    await activate();
    go('2028-01-02');
    await cron();
    const charge = open()!;
    await stopQuotaAutopay(store.db, USER, 'member');
    go('2028-01-15');
    pay(charge);
    await cron();
    expect(payments().find((row) => row.id === charge.id)).toMatchObject({ estado: 'pago' });
    expect(adminSaid()).toContain('depois de desligada');
  });

  it('se deixar de ser membro não cobra, e dinheiro já cobrado não o volta a pôr como membro', async () => {
    await activate();
    go('2028-01-02');
    await cron();
    const charge = open()!;
    go('2028-01-15');
    pay(charge);
    Object.assign(member(), { is_membro: false, estado_quota: 'revogado' });
    await cron();
    expect(member()).toMatchObject({ is_membro: false, estado_quota: 'revogado' });
    expect(payments().find((row) => row.id === charge.id)).toMatchObject({ estado: 'pago' });
    expect(adminSaid()).toContain('já não é membro');
    expect(plan()).toMatchObject({ status: 'stopped', stop_reason: 'membership_ended' });
  });

  it('conta eliminada: avisa o admin para devolver, sem falhar', async () => {
    await activate();
    go('2028-01-02');
    await cron();
    const charge = open()!;
    go('2028-01-15');
    pay(charge);
    store.tables.membros.length = 0;
    plan().user_id = null;
    await cron();
    await cron();
    expect(charge).toMatchObject({ state: 'paid', payment_id: null, recorded_at: expect.any(String) });
    expect(adminSaid()).toContain('depois de eliminada a conta');
  });

  it('se a quota já acabou, não cobra de surpresa: desliga e avisa', async () => {
    await activate();
    go('2028-02-03');
    await cron();
    expect(gateway.createRecurringPayment).not.toHaveBeenCalled();
    expect(plan()).toMatchObject({ status: 'stopped', stop_reason: 'lapsed' });
    expect(emails()).toEqual(['started', 'stopped']);
  });

  it('se o dia normal passou com o site parado, cobra 3 dias depois de avisar', async () => {
    await activate();
    go('2028-01-20');
    await cron();
    expect(open()).toMatchObject({ due_on: '2028-01-23' });
    expect(emails()).toEqual(['started', 'notice']);
  });

  it('trocar de cartão paga a próxima quota com o novo e apaga o antigo', async () => {
    await activate();
    await expect(changeQuotaCard(store.db, USER, 'pt')).rejects.toMatchObject({ code: 'up_to_date' });
    go('2028-01-02');
    await cron();
    await changeQuotaCard(store.db, USER, 'pt');
    await payPage('88');
    expect(plan()).toMatchObject({ status: 'active', payment_token_id: '88', retired_tokens: [] });
    expect(member().proxima_quota).toBe('2029-01-31');
    expect(renewals()).toEqual([expect.objectContaining({ state: 'cancelled' })]);
    expect(gateway.disablePaymentToken.mock.calls).toEqual([['77']]);
  });

  it('no dia da cobrança não deixa pagar outra vez', async () => {
    await activate();
    go('2028-01-02');
    await cron();
    go('2028-01-15');
    await expect(changeQuotaCard(store.db, USER, 'pt')).rejects.toMatchObject({ code: 'busy' });
    expect(await quotaAutopayView(store.db, USER)).toMatchObject({ status: 'active', confirming: true });
  });

  it('não apaga um cartão que ainda paga outra coisa', async () => {
    store.tables.donation_subscriptions.push({ id: 'd1', payment_token_id: '77', status: 'active' });
    await activate();
    await stopQuotaAutopay(store.db, USER, 'member');
    expect(gateway.disablePaymentToken).not.toHaveBeenCalled();
  });

  it('se o banco não deixar guardar o cartão, a quota fica paga e a pessoa sabe', async () => {
    await startQuotaAutopay(store.db, USER, 'pt');
    await payPage(null);
    expect(member().proxima_quota).toBe('2028-01-31');
    expect(plan()).toMatchObject({ status: 'stopped', stop_reason: 'no_card' });
    expect(emails()).toEqual(['not_saved']);
  });

  it('uma página por pagar não deixa nada ligado', async () => {
    await startQuotaAutopay(store.db, USER, 'pt');
    go('2027-01-08');
    await cron();
    expect(plan()).toMatchObject({ status: 'stopped', stop_reason: 'checkout_failed' });
    expect(emails()).toEqual([]);
  });

  it('não deixa ligar a quem não pode, nem com a função desligada', async () => {
    member().tipo_subscricao = 'Fundador';
    await expect(startQuotaAutopay(store.db, USER, 'pt')).rejects.toMatchObject({ code: 'not_allowed' });
    member().tipo_subscricao = 'regulares';
    vi.stubEnv('QUOTA_AUTOPAY_ENABLED', '');
    await expect(startQuotaAutopay(store.db, USER, 'pt')).rejects.toMatchObject({ code: 'not_allowed' });
    expect(await quotaAutopayView(store.db, USER)).toBeNull();
    vi.stubEnv('QUOTA_AUTOPAY_PILOT_USERS', `outro, ${USER}`);
    expect(await quotaAutopayView(store.db, USER)).toEqual({ status: 'available', problem: null });
  });

  it('antes da migração, é como se não existisse', async () => {
    const missing: Row = {};
    for (const key of ['select', 'eq', 'neq', 'in', 'is', 'order', 'limit', 'gte', 'lte']) missing[key] = () => missing;
    const answer = { data: null, error: { code: 'PGRST205' } };
    missing.maybeSingle = async () => answer;
    missing.then = (resolve: (value: unknown) => unknown) => Promise.resolve(answer).then(resolve);
    const db = { from: () => missing } as unknown as SupabaseClient;
    expect(await quotaAutopayView(db, USER)).toBeNull();
    expect(await reconcileQuotaAutopayBatch(db)).toEqual({ checked: 0, failed: 0 });
    expect(await membersOnAutopay(db)).toEqual(new Set());
    await expect(stopQuotaAutopay(db, USER, 'member')).resolves.toBe(true);
  });

  it('a app recebe os estados que já conhece', async () => {
    expect(await mobileQuotaAutopay(store.db, USER)).toEqual({ state: 'off', version: 'quota-annual-v1', dueOn: '2028-01-15', amountCents: 2560, canCancel: false });
    await activate();
    expect(await mobileQuotaAutopay(store.db, USER)).toMatchObject({ state: 'scheduled', dueOn: '2028-01-15', canCancel: true });
  });

  it.each(['pt', 'en', 'es'] as const)('os emails em %s dizem o dia e o valor', (locale) => {
    const base = { recipientName: 'Maria <b>', locale, cardSuffix: '1234', amount: 25.6, chargeOn: '2028-01-15', endsOn: '2028-01-31' };
    const notice = renderQuotaAutopayEmail({ ...base, kind: 'notice' });
    expect(notice.subject).toContain({ pt: '15 de janeiro de 2028', en: '15 January 2028', es: '15 de enero de 2028' }[locale]);
    expect(notice.html).toMatch(/25[.,]60/);
    expect(notice.html).toContain('1234');
    for (const kind of ['started', 'not_saved', 'notice', 'failed', 'expired', 'stopped'] as const) {
      const { html, subject } = renderQuotaAutopayEmail({ ...base, kind });
      expect(subject).toBeTruthy();
      expect(html).not.toMatch(/undefined|Invalid Date|Maria <b>/);
      expect(html).toContain(`${{ pt: '', en: '/en', es: '/es' }[locale]}/member/quota`);
      expect(html).not.toMatch(/sócio/i);
    }
  });
});
