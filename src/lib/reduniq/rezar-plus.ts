import type { SupabaseClient } from '@supabase/supabase-js';
import { reduniqClient } from './client';

export const SUBSCRIPTION_PATH = '/api/mobile/rezar-plus-subscription';
export const CONSENT_VERSION = 'rezar-plus-monthly-v1';
const TABLE = 'rezar_plus_reduniq_attempts';
const RENEWALS = 'rezar_plus_reduniq_renewals';
const PURPOSE = 'subscription_live';
const FIELDS = 'id, user_id, amount_cents, status, checkout_token, checkout_url, payment_token_id, created_at, renewal_starts_on, paid_through, cancel_requested_at, cancelled_at, ended_at';
const CYCLE_FIELDS = 'id, attempt_id, due_on, gateway_id, state, created_at';
const ID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const REFERENCE = new RegExp(`^(rp-live|rp-renew)-(${ID})$`);

type Subscription = {
  id: string; user_id: string; amount_cents: number; status: 'starting' | 'pending' | 'paid' | 'failed';
  checkout_token: string | null; checkout_url: string | null; payment_token_id: string | null;
  created_at: string; renewal_starts_on: string; paid_through: string | null;
  cancel_requested_at: string | null; cancelled_at: string | null; ended_at: string | null;
};
type Cycle = { id: string; attempt_id: string; due_on: string; gateway_id: string | null; state: 'creating' | 'scheduled' | 'paid' | 'cancelled' | 'review'; created_at: string };
type Proof = Awaited<ReturnType<typeof reduniqClient.getOrderStatus>>;
type SubscriptionConfig = NonNullable<ReturnType<typeof getRezarPlusConfig>>;

export function billingQuote(date = new Date()) {
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Lisbon', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
  const [year, month, day] = today.split('-').map(Number);
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return { today, anchor: day, renewalOn: new Date(Date.UTC(year, month, Math.min(lastDay, day))).toISOString().slice(0, 10) };
}

export function getRezarPlusConfig() {
  try {
    const gateway = new URL(process.env.REDUNIQ_API_ENDPOINT ?? '');
    const origin = new URL(process.env.REZAR_PLUS_REDUNIQ_LIVE_ORIGIN || process.env.NEXT_PUBLIC_SITE_URL || 'https://apostoladodegarabandal.com');
    const loopback = process.env.NODE_ENV === 'development' && origin.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(origin.hostname);
    if (gateway.origin !== 'https://pagamentos.reduniq.pt' || gateway.username || gateway.password || origin.username || origin.password
        || (!loopback && origin.protocol !== 'https:') || !process.env.REDUNIQ_API_USER || !process.env.REDUNIQ_API_PASSWORD) return null;
    const price = Number(process.env.REZAR_PLUS_REDUNIQ_LIVE_AMOUNT_CENTS);
    const amountCents = Number.isSafeInteger(price) && price > 0 && price <= 100_000 ? price : null;
    return {
      amountCents,
      enabled: process.env.REZAR_PLUS_REDUNIQ_LIVE_ENABLED === '1' && amountCents !== null,
      testUser: loopback ? process.env.REZAR_PLUS_REDUNIQ_PILOT_USER_ID ?? '' : null,
      returnUrl: new URL(`${SUBSCRIPTION_PATH}/return`, origin.origin).href,
      notificationUrl: loopback ? undefined : new URL(`${SUBSCRIPTION_PATH}/notify`, origin.origin).href,
    };
  } catch { return null; }
}

const initialRef = (id: string) => `rp-live-${id}`;
const renewalRef = (id: string) => `rp-renew-${id}`;

export async function readRezarPlus(db: SupabaseClient, userId: string) {
  const { data, error } = await db.from(TABLE).select(FIELDS).eq('purpose', PURPOSE).eq('user_id', userId)
    .is('ended_at', null).in('status', ['starting', 'pending', 'paid']).maybeSingle<Subscription>();
  if (error) throw error;
  return data;
}

async function readSubscription(db: SupabaseClient, id: string) {
  const { data, error } = await db.from(TABLE).select(FIELDS).eq('purpose', PURPOSE).eq('id', id).maybeSingle<Subscription>();
  if (error) throw error;
  return data;
}

async function updateSubscription(db: SupabaseClient, row: Subscription, values: Record<string, unknown>, expectedStatus = row.status) {
  const { error } = await db.from(TABLE).update(values).eq('id', row.id).eq('purpose', PURPOSE).eq('status', expectedStatus);
  if (error) throw error;
}

async function readCycle(db: SupabaseClient, attemptId: string, dueOn: string) {
  const { data, error } = await db.from(RENEWALS).select(CYCLE_FIELDS).eq('attempt_id', attemptId).eq('due_on', dueOn).maybeSingle<Cycle>();
  if (error) throw error;
  return data;
}

async function updateCycle(db: SupabaseClient, cycle: Cycle, values: Record<string, unknown>) {
  const { error } = await db.from(RENEWALS).update(values).eq('id', cycle.id).eq('state', cycle.state);
  if (error) throw error;
}

export function verifiedCharge(proof: Proof, reference: string, amountCents: number) {
  const amount = Number(proof.raw?.payment?.amount ?? proof.raw?.transaction?.amount);
  const action = proof.raw?.payment?.action;
  const currency = proof.raw?.payment?.currency ?? proof.raw?.transaction?.currency;
  const transactionId = String(proof.transactionId ?? '').trim();
  const fraud = String(proof.raw?.transaction?.isFraud ?? '').toLowerCase();
  if (!proof.success || proof.status !== 'success' || proof.orderRef !== reference || amount !== amountCents
      || (action != null && String(action) !== '101') || (currency != null && !['EUR', '978'].includes(String(currency).toUpperCase()))
      || fraud === '1' || fraud === 'true' || !transactionId || transactionId.length > 100) return null;
  const token = String(proof.raw?.payToken?.id ?? '').trim();
  const status = proof.raw?.payToken?.status;
  return { transactionId, card: /^\d{1,20}$/.test(token) && (status == null || String(status) === '1') ? token : null };
}

async function recordCharge(db: SupabaseClient, row: Subscription, proof: Proof, cycle?: Cycle) {
  const charge = verifiedCharge(proof, cycle ? renewalRef(cycle.id) : initialRef(row.id), row.amount_cents);
  if (!charge) return false;
  const date = String(proof.raw?.transaction?.date ?? '').slice(0, 10);
  if (cycle && (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date < cycle.due_on || (charge.card && charge.card !== row.payment_token_id))) return false;
  const { data, error } = await db.rpc('rezar_plus_reduniq_record_charge', {
    p_attempt_id: row.id, p_renewal_id: cycle?.id ?? null,
    p_transaction_id: charge.transactionId, p_payment_token_id: charge.card,
  });
  if (error) throw error;
  return data === true;
}

async function searchPaid(reference: string) {
  const result = await reduniqClient.searchTransactions({ orderRef: reference, status: 4, limit: 10 });
  if (!result.ok || result.data?.result?.code !== '00000000' || !Array.isArray(result.data.transactions)) return undefined;
  for (const transaction of result.data.transactions) {
    if (String(transaction?.transaction?.status) !== '4' || typeof transaction.token !== 'string') continue;
    const proof = await reduniqClient.getOrderStatus(transaction.token);
    if (proof.success && proof.status === 'success' && proof.orderRef === reference) return proof;
  }
  return result.data.transactions.length ? undefined : null;
}

async function verifyInitial(db: SupabaseClient, row: Subscription, token = row.checkout_token) {
  if (!token || (row.status !== 'pending' && (row.status !== 'paid' || row.payment_token_id))) return row;
  const proof = await reduniqClient.getOrderStatus(token);
  if (proof.success && proof.status === 'success') {
    if (!await recordCharge(db, row, proof)) throw Error('unmatched_initial_payment');
  } else if (row.status === 'pending' && proof.success && proof.status === 'failed' && proof.orderRef === initialRef(row.id)) {
    await updateSubscription(db, row, { status: 'failed', checkout_url: null });
  } else if (row.status === 'pending' && proof.resultCode === '00100007' && Date.now() - Date.parse(row.created_at) > 2 * 60 * 60 * 1000) {
    const recovered = await searchPaid(initialRef(row.id));
    if (recovered && !await recordCharge(db, row, recovered)) throw Error('unmatched_initial_payment');
    // Um resultado perdido requer reconciliação. Manter a tentativa bloqueia uma segunda cobrança.
  }
  return await readSubscription(db, row.id) ?? row;
}

async function disableCycle(db: SupabaseClient, cycle: Cycle, today: string) {
  if (!cycle.gateway_id) return false;
  const result = await reduniqClient.disableRecurringPayment(cycle.gateway_id);
  const status = String(result.data?.recurring?.status ?? '');
  const accepted = result.ok && result.data?.result?.code === '00000000' && String(result.data?.recurring?.id) === cycle.gateway_id
    && (status === '2' || status === '');
  // O Reduniq deixa de devolver o ID de um agendamento já desativado. Antes do vencimento esse registo ainda não pode ter terminado por cobrança.
  const alreadyInactive = result.ok && result.data?.result?.code === '00300048' && cycle.due_on > today;
  if (!accepted && !alreadyInactive) return false;
  await updateCycle(db, cycle, { state: 'cancelled' });
  return true;
}

async function scheduleNext(db: SupabaseClient, config: SubscriptionConfig, row: Subscription) {
  const { data, error } = await db.rpc('rezar_plus_reduniq_claim_renewal', { p_attempt_id: row.id });
  if (error) throw error;
  const cycle = (data as Cycle[] | null)?.[0];
  if (!cycle || !row.payment_token_id) return;
  const current = await readSubscription(db, row.id);
  if (!current || current.cancel_requested_at) {
    await updateCycle(db, cycle, { state: 'cancelled' });
    return;
  }
  const response = await reduniqClient.createRecurringPayment({
    amountCents: row.amount_cents, orderRef: renewalRef(cycle.id), tokenId: row.payment_token_id,
    startDate: cycle.due_on, description: 'Rezar+ - renovação mensal', notificationUrl: config.notificationUrl,
  }).catch(() => null);
  const id = String(response?.data?.recurring?.id ?? '');
  if (!response?.ok || response.data?.result?.code !== '00000000' || !/^\d{1,20}$/.test(id)) {
    await updateCycle(db, cycle, { state: 'review' });
    console.warn('[rezar-plus] renewal requires review', cycle.id);
    return;
  }
  const saved = { ...cycle, state: 'scheduled' as const, gateway_id: id };
  try {
    await updateCycle(db, cycle, { state: saved.state, gateway_id: id });
  } catch (error) {
    await reduniqClient.disableRecurringPayment(id).catch(() => null);
    throw error;
  }
  const details = await reduniqClient.getRecurringPayment(id);
  const recurring = details.data?.recurring;
  if (details.ok && details.data?.result?.code === '00000000' && String(recurring?.id) === id && (
    String(recurring?.status) !== '1' || (recurring.startDate != null && recurring.startDate !== cycle.due_on)
    || (recurring.endDate != null && recurring.endDate !== cycle.due_on)
    || (recurring.intervalCount != null && Number(recurring.intervalCount) !== 1)
    || (recurring.intervalUnit != null && recurring.intervalUnit !== 'month')
    || (details.data.payment?.amount != null && Number(details.data.payment.amount) !== row.amount_cents)
  )) {
    if (!await disableCycle(db, saved, billingQuote().today)) await updateCycle(db, saved, { state: 'review' });
    return;
  }
  if ((await readSubscription(db, row.id))?.cancel_requested_at) await disableCycle(db, saved, billingQuote().today);
}

async function reconcileCycle(db: SupabaseClient, row: Subscription, cycle: Cycle, today: string) {
  if (cycle.due_on > today || cycle.state === 'paid') return;
  const proof = await searchPaid(renewalRef(cycle.id));
  if (proof && !await recordCharge(db, row, proof, cycle)) throw Error('unmatched_renewal_payment');
  if (proof !== null || !cycle.gateway_id || cycle.state !== 'scheduled' || cycle.due_on === today) return;
  const status = await reduniqClient.getRecurringPayment(cycle.gateway_id);
  const details = status.data?.recurring;
  if (status.ok && status.data?.result?.code === '00000000' && String(details?.id) === cycle.gateway_id && ['2', '3'].includes(String(details.status))) {
    await updateCycle(db, cycle, { state: 'cancelled' });
  }
}

export async function reconcileRezarPlus(db: SupabaseClient, config: SubscriptionConfig, row: Subscription) {
  if (row.status === 'starting' && Date.now() - Date.parse(row.created_at) > 120_000) {
    await updateSubscription(db, row, { status: 'failed' });
    return await readSubscription(db, row.id) ?? row;
  }
  let current = await verifyInitial(db, row);
  if (current.status !== 'paid' || !current.paid_through) return current;
  const { today } = billingQuote();
  const cycle = await readCycle(db, current.id, current.paid_through);
  if (cycle) {
    await reconcileCycle(db, current, cycle, today);
    current = await readSubscription(db, current.id) ?? current;
  }
  if (current.cancel_requested_at && !current.cancelled_at) return cancelRezarPlus(db, current);
  if (!current.cancel_requested_at) {
    if (current.paid_through && current.paid_through < today && current.paid_through === row.paid_through) {
      const currentCycle = await readCycle(db, current.id, current.paid_through);
      if (!currentCycle || currentCycle.state === 'cancelled') {
        const closedAt = new Date().toISOString();
        await updateSubscription(db, current, { cancel_requested_at: closedAt, cancelled_at: closedAt, ended_at: closedAt });
        return await readSubscription(db, current.id) ?? current;
      }
    } else await scheduleNext(db, config, current);
  }
  if (current.cancelled_at && current.paid_through && current.paid_through < today && !current.ended_at) {
    await updateSubscription(db, current, { ended_at: new Date().toISOString() });
  }
  return current;
}

export async function cancelRezarPlus(db: SupabaseClient, row: Subscription) {
  if (row.status !== 'paid' || row.cancelled_at || !row.paid_through) return row;
  const requested = row.cancel_requested_at ?? new Date().toISOString();
  const { error } = await db.from(TABLE).update({ cancel_requested_at: requested }).eq('id', row.id).eq('purpose', PURPOSE).is('cancel_requested_at', null);
  if (error) throw error;
  const { data, error: cycleError } = await db.from(RENEWALS).select(CYCLE_FIELDS).eq('attempt_id', row.id).in('state', ['creating', 'scheduled', 'review']);
  if (cycleError) throw cycleError;
  const today = billingQuote().today;
  const results = await Promise.all((data as Cycle[]).map((cycle) => disableCycle(db, cycle, today)));
  if (results.every(Boolean)) await updateSubscription(db, row, { cancelled_at: new Date().toISOString() });
  return await readSubscription(db, row.id) ?? row;
}

export async function startRezarPlus(db: SupabaseClient, config: SubscriptionConfig, userId: string, existing: Subscription | null) {
  const quote = billingQuote();
  if (existing?.status === 'pending' && Date.now() - Date.parse(existing.created_at) < 60 * 60 * 1000) return existing;
  if (existing?.status === 'starting' && Date.now() - Date.parse(existing.created_at) > 120_000) {
    await updateSubscription(db, existing, { status: 'failed' });
  } else if (existing?.status === 'paid' && existing.cancelled_at && existing.paid_through && existing.paid_through <= quote.today) {
    await updateSubscription(db, existing, { ended_at: new Date().toISOString() });
  } else if (existing && existing.status !== 'failed') return existing;

  const access = await db.rpc('digital_access', { p_user: userId });
  if (access.error) throw access.error;
  if (access.data) throw Error('already_has_access');
  const { data: row, error } = await db.from(TABLE).insert({
    user_id: userId, amount_cents: config.amountCents, purpose: PURPOSE, billing_anchor_day: quote.anchor,
    consent_version: CONSENT_VERSION, consented_at: new Date().toISOString(), renewal_starts_on: quote.renewalOn,
  }).select(FIELDS).single<Subscription>();
  if (error?.code === '23505') return readRezarPlus(db, userId);
  if (error || !row) throw error ?? Error('missing_subscription');
  const checkout = await reduniqClient.initiatePayment({ amount: row.amount_cents / 100, orderRef: initialRef(row.id),
    description: 'Rezar+ - subscrição mensal', tokenizeCard: true, languageCode: 'por', notificationUrl: config.notificationUrl,
    returnUrlOk: config.returnUrl, returnUrlError: config.returnUrl });
  if (!checkout.success || !checkout.token || !checkout.url || !isCheckoutUrl(checkout.url)) {
    await updateSubscription(db, row, { status: 'failed' });
    throw Error('checkout_unavailable');
  }
  const pending = { status: 'pending' as const, checkout_token: checkout.token, checkout_url: checkout.url };
  const saved = await db.from(TABLE).update(pending).eq('id', row.id).eq('status', 'starting').select(FIELDS).maybeSingle<Subscription>();
  if (saved.error) throw saved.error;
  return saved.data;
}

function isCheckoutUrl(url: string) {
  try { const parsed = new URL(url); return parsed.origin === 'https://pagamentos.reduniq.pt' && !parsed.username && !parsed.password; }
  catch { return false; }
}

export async function rezarPlusSnapshot(db: SupabaseClient, config: SubscriptionConfig, row: Subscription | null, includeCheckout = false) {
  const quote = billingQuote();
  const expired = Boolean(row?.cancelled_at && row.paid_through && row.paid_through <= quote.today);
  const paidThrough = expired ? null : row?.paid_through ?? null;
  const cycle = row && paidThrough ? await readCycle(db, row.id, paidThrough) : null;
  const canResume = includeCheckout && row?.status === 'pending' && Date.now() - Date.parse(row.created_at) < 60 * 60 * 1000 && row.checkout_url;
  return {
    amountCents: !expired && row ? row.amount_cents : config.amountCents,
    status: expired ? 'ready' : row?.status ?? 'ready',
    consentVersion: CONSENT_VERSION,
    renewalOn: expired || !row ? quote.renewalOn : row.paid_through ?? row.renewal_starts_on,
    paidThrough,
    active: Boolean(paidThrough && paidThrough > quote.today),
    cancellation: expired || !row?.cancel_requested_at ? null : row.cancelled_at ? 'cancelled' : 'pending',
    renewalStatus: cycle?.state ?? null,
    checkoutAvailable: config.enabled,
    ...(canResume ? { checkoutUrl: row.checkout_url } : {}),
  };
}

export async function acceptRezarPlusNotification(db: SupabaseClient, config: SubscriptionConfig, token: string) {
  const proof = await reduniqClient.getOrderStatus(token);
  const ref = proof.orderRef?.match(REFERENCE);
  if (!proof.success) throw Error('notification_unverified');
  if (!ref) return;
  if (ref[1] === 'rp-live') {
    const row = await readSubscription(db, ref[2]);
    if (row && row.checkout_token === token) await reconcileRezarPlus(db, config, await verifyInitial(db, row, token));
    return;
  }
  const { data: cycle, error } = await db.from(RENEWALS).select(CYCLE_FIELDS).eq('id', ref[2]).maybeSingle<Cycle>();
  if (error) throw error;
  if (!cycle || proof.status !== 'success') return;
  const row = await readSubscription(db, cycle.attempt_id);
  if (!row || !await recordCharge(db, row, proof, cycle)) throw Error('unmatched_renewal_payment');
  const current = await readSubscription(db, row.id);
  if (current) await reconcileRezarPlus(db, config, current);
}

export async function reconcileRezarPlusBatch(db: SupabaseClient) {
  const config = getRezarPlusConfig();
  if (!config || config.testUser !== null) return { checked: 0, failed: 0 };
  const { data, error } = await db.from(TABLE).select(FIELDS).eq('purpose', PURPOSE).is('ended_at', null).in('status', ['starting', 'pending', 'paid'])
    .order('reconciled_at', { nullsFirst: true }).order('id').limit(24);
  if (error) throw error;
  const rows = data as Subscription[];
  let failed = 0;
  for (let offset = 0; offset < rows.length; offset += 6) {
    const results = await Promise.allSettled(rows.slice(offset, offset + 6).map(async (row) => {
      await updateSubscription(db, row, { reconciled_at: new Date().toISOString() });
      await reconcileRezarPlus(db, config, row);
    }));
    failed += results.filter((result) => result.status === 'rejected').length;
  }
  return { checked: rows.length, failed };
}
