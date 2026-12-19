import type { SupabaseClient } from '@supabase/supabase-js';
import { createAdminNotification } from '../admin-notifications';
import type { AppDonationAttribution } from '../app-donation-attribution';
import { APP_URL } from '../config';
import { MONTHLY_CONSENT_VERSION } from '../donation-monthly';
import { createMonthlyToken, monthlyManageUrl } from '../donation-monthly-link';
import { sendDonationMonthlyEmail } from '../email';
import { ensureNotificationRecord, markNotificationSent, type NotificationType } from '../email-notifications';
import type { FiscalBillingDetails } from '../fiscal-billing';
import { handleDonationSuccess } from '../payment-handlers';
import { canAutoIssueReconciledFactPt, type ReconcileRow } from '../reduniq-reconcile';
import { reduniqClient } from './client';
import { billingQuote, verifiedCharge } from './rezar-plus';

/**
 * Donativos mensais por cartão.
 *
 * 1. A pessoa paga o primeiro mês na página da Reduniq, que guarda o cartão.
 * 2. Marcamos na Reduniq UMA cobrança: a do mês seguinte. Só depois de essa ser
 *    confirmada é que se marca outra. Cancelar é desmarcar essa cobrança.
 * 3. Cada cobrança confirmada cria um donativo normal (meta, fatura, contas).
 *
 * `reconcileMonthly` põe um donativo mensal no estado certo e pode correr as
 * vezes que for preciso. Tudo o resto (avisos da Reduniq, cron, botões da
 * página) só muda a intenção e chama essa função.
 */

const SUBSCRIPTIONS = 'donation_subscriptions';
const CHARGES = 'donation_subscription_charges';
const OPEN = ['creating', 'pending', 'scheduled', 'review'];
const REFERENCE = /^dm-([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/;
const CARD_SOLUTION = 117;
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
/** Dias à espera de uma cobrança que não aparece, antes de a dar como falhada. */
const LOST_AFTER_DAYS = 5;
/** Dias em que ainda se confirma uma página de pagamento já substituída ou dada como falhada. */
const LATE_CHECKOUT_DAYS = 2;
/** Dias com pagamento em falta antes de encerrar o donativo mensal. */
const GIVE_UP_AFTER_DAYS = 30;

export type MonthlyStatus = 'pending' | 'active' | 'past_due' | 'cancelled' | 'failed';
type Card = { brand: string | null; suffix: string | null; expires: string | null };

export type Subscription = {
  id: string; user_id: string | null; status: MonthlyStatus; amount_cents: number; locale: 'pt' | 'en';
  donor_name: string; donor_email: string; donor_address: string; donor_city: string; donor_zip: string;
  donor_country: string; donor_nif: string | null; tax_id_requested: boolean;
  payment_token_id: string | null; card: Card | null; test_interval_days: number | null; next_charge_on: string | null;
  past_due_since: string | null; cancel_requested_at: string | null; cancelled_at: string | null;
  cancelled_by: 'donor' | 'admin' | 'unpaid' | null; last_error: string | null;
  metadata: { app?: AppDonationAttribution | null } | null; created_at: string;
};

type Charge = {
  id: string; subscription_id: string; kind: 'checkout' | 'renewal';
  state: 'creating' | 'pending' | 'scheduled' | 'review' | 'paid' | 'failed' | 'cancelled';
  amount_cents: number; due_on: string; checkout_token: string | null; checkout_url: string | null;
  gateway_id: string | null; payment_token: string | null; donation_id: string | null; paid_at: string | null; created_at: string;
};

type Proof = Awaited<ReturnType<typeof reduniqClient.getOrderStatus>>;

/** Erro com um código que a página sabe explicar à pessoa. */
export class MonthlyError extends Error {
  constructor(readonly code: 'unavailable' | 'busy' | 'not_found' | 'not_allowed') {
    super(code);
  }
}

const reference = (chargeId: string) => `dm-${chargeId}`;
const today = () => billingQuote().today;
const daysSince = (date: string) => Math.round((Date.parse(today()) - Date.parse(date)) / DAY);
const age = (timestamp: string) => Date.now() - Date.parse(timestamp);
const accepted = (result: { ok: boolean; data?: { result?: { code?: string } } }) => Boolean(result.ok && result.data?.result?.code === '00000000');

/** Começar donativos mensais: ligado no site por variável; em desenvolvimento, sempre. */
export const monthlyStartEnabled = () =>
  process.env.NEXT_PUBLIC_DONATION_MONTHLY_ENABLED === '1' || process.env.NODE_ENV === 'development';

/** Piloto: `DONATION_MONTHLY_TEST_DAYS=2` cobra de 2 em 2 dias. Nunca em produção. */
const testIntervalDays = () => {
  const days = Number(process.env.DONATION_MONTHLY_TEST_DAYS);
  return process.env.NODE_ENV === 'development' && Number.isInteger(days) && days >= 1 && days <= 28 ? days : null;
};

/** A Reduniq não consegue avisar um computador local; aí a página e o cron confirmam. */
const notificationUrl = () =>
  APP_URL.startsWith('https://') ? `${APP_URL}/api/donations/monthly/notify` : undefined;

/* ------------------------------- base de dados ------------------------------ */

async function readSubscription(db: SupabaseClient, id: string) {
  const { data, error } = await db.from(SUBSCRIPTIONS).select('*').eq('id', id).maybeSingle<Subscription>();
  if (error) throw error;
  return data;
}

async function readCharge(db: SupabaseClient, id: string) {
  const { data, error } = await db.from(CHARGES).select('*').eq('id', id).maybeSingle<Charge>();
  if (error) throw error;
  return data;
}

async function readOpenCharge(db: SupabaseClient, subscriptionId: string) {
  const { data, error } = await db.from(CHARGES).select('*').eq('subscription_id', subscriptionId).in('state', OPEN).maybeSingle<Charge>();
  if (error) throw error;
  return data;
}

async function updateSubscription(db: SupabaseClient, id: string, values: Partial<Subscription> & Record<string, unknown>) {
  const { error } = await db.from(SUBSCRIPTIONS).update(values).eq('id', id);
  if (error) throw error;
}

/** Só muda a cobrança se ninguém a tiver mudado entretanto. Devolve se mudou. */
async function moveCharge(db: SupabaseClient, charge: Charge, values: Partial<Charge>) {
  const { data, error } = await db.from(CHARGES).update(values).eq('id', charge.id).eq('state', charge.state).select('id');
  if (error) throw error;
  return Boolean(data?.length);
}

/* ----------------------------------- avisos --------------------------------- */

async function notifyDonor(db: SupabaseClient, sub: Subscription, kind: 'started' | 'paid' | 'failed' | 'cancelled', ref: string, amountCents = sub.amount_cents) {
  try {
    const record = await ensureNotificationRecord(db, {
      type: `donation_monthly_${kind}` as NotificationType, reference: ref, userId: sub.user_id, email: sub.donor_email,
    });
    if (!record.shouldSend) return;
    const sent = await sendDonationMonthlyEmail({
      kind, toEmail: sub.donor_email, donorName: sub.donor_name, amount: amountCents / 100, locale: sub.locale,
      nextChargeOn: sub.next_charge_on, cardSuffix: sub.card?.suffix, manageUrl: monthlyManageUrl(APP_URL, sub.id, sub.locale),
    });
    if (sent) await markNotificationSent(db, record.recordId);
  } catch (error) {
    // Um email falhado nunca pode desfazer nem repetir uma cobrança.
    console.error(`[monthly-donations] email ${kind} failed`, sub.id, error instanceof Error ? error.message : '');
  }
}

const notifyAdmin = (title: string, sub: Subscription, key: string) =>
  createAdminNotification('donation', title, `${sub.donor_name} - EUR ${(sub.amount_cents / 100).toFixed(2)}`, '/admin/doacoes?ver=mensais', key);

/* --------------------------------- pagamentos ------------------------------- */

/** Pagamento confirmado desta referência; `null` se não houver; `undefined` se não deu para saber. */
async function searchPaid(ref: string) {
  const result = await reduniqClient.searchTransactions({ orderRef: ref, status: 4, limit: 10 });
  if (!accepted(result) || !Array.isArray(result.data.transactions)) return undefined;
  for (const item of result.data.transactions) {
    if (String(item?.transaction?.status) !== '4' || typeof item.token !== 'string') continue;
    const proof = await reduniqClient.getOrderStatus(item.token);
    if (proof.success && proof.status === 'success' && proof.orderRef === ref) return { proof, token: item.token };
  }
  return result.data.transactions.length ? undefined : null;
}

const cardLabel = (card?: Record<string, unknown>): Card | null => {
  const suffix = String(card?.suffix ?? '');
  if (!card || !/^\d{4}$/.test(suffix)) return null;
  const month = String(card.expMonth ?? '').padStart(2, '0');
  const year = String(card.expYear ?? '').slice(-2);
  return {
    brand: String(card.brand ?? '').slice(0, 20) || null,
    suffix,
    expires: /^(0[1-9]|1[0-2])$/.test(month) && /^\d{2}$/.test(year) ? `${month}/${year}` : null,
  };
};

async function settle(db: SupabaseClient, charge: Charge, proof: Proof, token: string) {
  const payment = verifiedCharge(proof, reference(charge.id), charge.amount_cents);
  if (!payment) throw new Error('unmatched_payment');
  const { data, error } = await db.rpc('donation_subscription_record_charge', {
    p_charge_id: charge.id, p_transaction_id: payment.transactionId, p_payment_token: token, p_card_id: payment.card,
  });
  if (error) throw error;
  if (data !== 'recorded' && data !== 'already') throw new Error('unmatched_payment');
  const card = charge.kind === 'checkout' ? cardLabel(proof.raw?.card) : null;
  if (card) await updateSubscription(db, charge.subscription_id, { card });
  await recordDonation(db, charge.id);
  // Pedimos um só mês. Encerrar a marcação já paga garante que a Reduniq nunca a repete.
  if (data === 'recorded' && charge.gateway_id) {
    await reduniqClient.disableRecurringPayment(charge.gateway_id)
      .catch((problem) => console.warn('[monthly-donations] close paid schedule', charge.id, problem instanceof Error ? problem.message : ''));
  }
}

/** Cria o donativo normal. Se parar a meio, a reconciliação volta a chamar. */
async function recordDonation(db: SupabaseClient, chargeId: string) {
  const charge = await readCharge(db, chargeId);
  const sub = charge && await readSubscription(db, charge.subscription_id);
  if (!charge || !sub || charge.state !== 'paid' || charge.donation_id) return;
  const ref = reference(charge.id);
  const recurring = Boolean(sub.payment_token_id) && sub.status !== 'cancelled';
  const needsReview = !await canAutoIssueReconciledFactPt(db, { kind: 'donation' } as ReconcileRow);

  const { error } = await db.from('donations').insert({
    user_id: sub.user_id, amount_cents: charge.amount_cents, currency: 'EUR', method: 'stripe_card', status: 'pending',
    payment_intent_id: charge.payment_token, external_reference: ref, factpt_review_required: needsReview,
    description: 'Doação mensal - Associação do Apostolado de Garabandal', receipt_required: sub.tax_id_requested,
    donor_name: sub.donor_name, donor_email: sub.donor_email, donor_address: sub.donor_address, donor_city: sub.donor_city,
    donor_zip: sub.donor_zip, donor_country: sub.donor_country, donor_nif: sub.donor_nif,
    metadata: {
      provider: 'reduniq', locale: sub.locale, reduniq_method: 'reduniq_card', recurring, donation_subscription_id: sub.id,
      receiptRequired: sub.tax_id_requested, taxIdRequested: sub.tax_id_requested,
      ...(sub.metadata?.app ? { app: sub.metadata.app } : {}),
    },
  });
  if (error && error.code !== '23505') throw error;

  await handleDonationSuccess({
    supabaseServer: db, amountCents: charge.amount_cents, currency: 'EUR', paymentReference: charge.payment_token || ref,
    externalReference: ref, method: 'reduniq', paymentDate: charge.paid_at ? new Date(charge.paid_at) : undefined,
    metadata: {
      type: 'donation', userId: sub.user_id, locale: sub.locale, reduniq_method: 'reduniq_card',
      donorName: sub.donor_name, donorEmail: sub.donor_email, donorAddress: sub.donor_address, donorCity: sub.donor_city,
      donorZip: sub.donor_zip, donorCountry: sub.donor_country, donorNif: sub.donor_nif, receiptRequired: sub.tax_id_requested,
    },
  });
  const donation = await db.from('donations').select('id').eq('external_reference', ref).single<{ id: string }>();
  if (donation.error) throw donation.error;
  const { error: linkError } = await db.from(CHARGES).update({ donation_id: donation.data.id }).eq('id', charge.id);
  if (linkError) throw linkError;

  if (!recurring) {
    await notifyAdmin(sub.status === 'cancelled' ? 'Donativo recebido depois de cancelada a mensalidade' : 'Donativo recebido, mas o cartão não ficou guardado', sub, `dm-single-${charge.id}`);
    return;
  }
  const { count } = await db.from(CHARGES).select('id', { count: 'exact', head: true }).eq('subscription_id', sub.id).eq('state', 'paid');
  const first = count === 1;
  await notifyDonor(db, sub, first ? 'started' : 'paid', ref, charge.amount_cents);
  await notifyAdmin(first ? 'Novo donativo mensal' : 'Donativo mensal recebido', sub, `dm-paid-${charge.id}`);
}

/* ------------------------------ primeira cobrança --------------------------- */

async function failCheckout(db: SupabaseClient, sub: Subscription, charge: Charge) {
  if (!await moveCharge(db, charge, { state: 'failed', checkout_url: null })) return;
  if (sub.status === 'pending') await updateSubscription(db, sub.id, { status: 'failed' });
}

async function checkCheckout(db: SupabaseClient, sub: Subscription, charge: Charge) {
  if (charge.state === 'creating') {
    // A página de pagamento nunca chegou a ser entregue à pessoa.
    if (age(charge.created_at) > 2 * MINUTE) await failCheckout(db, sub, charge);
    return;
  }
  const proof = await reduniqClient.getOrderStatus(charge.checkout_token!);
  if (proof.success && proof.status === 'success') return settle(db, charge, proof, charge.checkout_token!);
  if (proof.success && proof.status === 'failed' && proof.orderRef === reference(charge.id)) return failCheckout(db, sub, charge);
  if (age(charge.created_at) < DAY) return;
  const paid = await searchPaid(reference(charge.id));
  if (paid) return settle(db, charge, paid.proof, paid.token);
  if (paid === null) await failCheckout(db, sub, charge);
}

/** Alguém pode pagar numa página antiga e o aviso da Reduniq perder-se: o dinheiro tem de ficar registado. */
const lateCheckouts = (db: SupabaseClient) => db.from(CHARGES).select('*').eq('kind', 'checkout').in('state', ['cancelled', 'failed'])
  .gte('created_at', new Date(Date.now() - LATE_CHECKOUT_DAYS * DAY).toISOString());

async function settleLateCheckouts(db: SupabaseClient, subscriptionId: string) {
  const { data, error } = await lateCheckouts(db).eq('subscription_id', subscriptionId);
  if (error) throw error;
  for (const charge of data as Charge[]) {
    if (!charge.checkout_token) continue;
    const proof = await reduniqClient.getOrderStatus(charge.checkout_token);
    if (proof.success && proof.status === 'success') await settle(db, charge, proof, charge.checkout_token);
  }
}

/** Abre a página da Reduniq que cobra este mês e guarda o cartão. */
async function openCheckout(db: SupabaseClient, sub: Subscription): Promise<string> {
  const open = await readOpenCharge(db, sub.id);
  if (open?.kind === 'checkout' && open.state === 'pending' && open.checkout_url && open.amount_cents === sub.amount_cents
      && age(open.created_at) < 30 * MINUTE) return open.checkout_url;
  // Uma página de pagamento antiga dá lugar à nova. Se ainda assim for paga, o donativo fica registado.
  const replaced = open?.kind === 'checkout' && open.state === 'pending' && await moveCharge(db, open, { state: 'cancelled', checkout_url: null });
  if (open && !replaced) throw new MonthlyError('busy');

  const { data: charge, error } = await db.from(CHARGES)
    .insert({ subscription_id: sub.id, kind: 'checkout', amount_cents: sub.amount_cents, due_on: today() }).select('*').single<Charge>();
  if (error?.code === '23505') throw new MonthlyError('busy');
  if (error) throw error;

  const returnUrl = `${APP_URL}/api/donations/monthly/return?s=${createMonthlyToken(sub.id, sub.locale)}`;
  const start = (solution?: number) => reduniqClient.initiatePayment({
    amount: charge.amount_cents / 100, orderRef: reference(charge.id), customerName: sub.donor_name, customerEmail: sub.donor_email,
    description: sub.locale === 'en' ? 'Monthly donation' : 'Donativo mensal', languageCode: sub.locale === 'en' ? 'eng' : 'por',
    tokenizeCard: true, solution, notificationUrl: notificationUrl(), returnUrlOk: returnUrl, returnUrlError: returnUrl,
  });
  let checkout = await start(CARD_SOLUTION);
  if (!checkout.success && checkout.resultCode?.startsWith('003')) checkout = await start();
  if (!checkout.success || !checkout.token || !checkout.url?.startsWith('https://pagamentos.reduniq.pt/')) {
    console.warn('[monthly-donations] checkout failed', checkout.resultCode ?? checkout.error);
    await failCheckout(db, sub, charge);
    throw new MonthlyError('unavailable');
  }
  if (!await moveCharge(db, charge, { state: 'pending', checkout_token: checkout.token, checkout_url: checkout.url })) throw new MonthlyError('busy');
  return checkout.url;
}

export async function startMonthlyDonation(db: SupabaseClient, input: {
  userId: string | null; amountCents: number; locale: 'pt' | 'en'; billing: FiscalBillingDetails; app: AppDonationAttribution | null;
}) {
  const { billing } = input;
  const { data: sub, error } = await db.from(SUBSCRIPTIONS).insert({
    user_id: input.userId, amount_cents: input.amountCents, locale: input.locale, donor_name: billing.name, donor_email: billing.email,
    donor_address: billing.address, donor_city: billing.city, donor_zip: billing.postalCode, donor_country: billing.country,
    donor_nif: billing.taxIdRequested ? billing.nif : null, tax_id_requested: billing.taxIdRequested,
    billing_anchor_day: billingQuote().anchor, test_interval_days: testIntervalDays(), consent_version: MONTHLY_CONSENT_VERSION,
    metadata: input.app ? { app: input.app } : {},
  }).select('*').single<Subscription>();
  if (error) throw error;
  return openCheckout(db, sub);
}

/* ---------------------------- cobranças automáticas ------------------------- */

async function scheduleNext(db: SupabaseClient, sub: Subscription) {
  const { data, error } = await db.rpc('donation_subscription_claim_charge', { p_subscription_id: sub.id });
  if (error) throw error;
  const charge = (data as Charge[] | null)?.[0];
  if (!charge || !sub.payment_token_id) return;

  const created = await reduniqClient.createRecurringPayment({
    amountCents: charge.amount_cents, orderRef: reference(charge.id), tokenId: sub.payment_token_id, startDate: charge.due_on,
    description: 'Donativo mensal', notificationUrl: notificationUrl(),
  });
  const id = String(created.data?.recurring?.id ?? '');
  if (!accepted(created) || !/^\d{1,20}$/.test(id)) {
    // O pedido pode ter chegado à Reduniq. Nunca repetir: fica por rever.
    await moveCharge(db, charge, { state: 'review' });
    await updateSubscription(db, sub.id, { last_error: `schedule:${created.data?.result?.code ?? 'no_answer'}` });
    await notifyAdmin('Donativo mensal por rever: a próxima cobrança não ficou confirmada', sub, `dm-review-${charge.id}`);
    return;
  }
  const scheduled: Charge = { ...charge, state: 'scheduled', gateway_id: id };
  let saved = false;
  try { saved = await moveCharge(db, charge, { state: 'scheduled', gateway_id: id }); } finally {
    if (!saved) await reduniqClient.disableRecurringPayment(id);
  }
  if (!saved) return;

  // Confirmar que a Reduniq marcou só um mês, no dia e no valor certos.
  const details = await reduniqClient.getRecurringPayment(id);
  const recurring = details.data?.recurring;
  const amount = details.data?.payment?.amount;
  if (accepted(details) && String(recurring?.id) === id && (
    (recurring.startDate && recurring.startDate !== charge.due_on) || (recurring.endDate && recurring.endDate !== charge.due_on)
    || (recurring.intervalCount != null && Number(recurring.intervalCount) !== 1) || (amount != null && Number(amount) !== charge.amount_cents)
  )) {
    if (!await unschedule(db, scheduled)) await moveCharge(db, scheduled, { state: 'review' });
    await updateSubscription(db, sub.id, { last_error: 'schedule:unexpected' });
    throw new Error('unexpected_schedule');
  }
}

/** Pede à Reduniq para não cobrar. Só devolve `true` com a certeza de que não cobra. */
async function stopAtGateway(charge: Charge) {
  if (!charge.gateway_id) return false;
  const result = await reduniqClient.disableRecurringPayment(charge.gateway_id);
  const status = String(result.data?.recurring?.status ?? '');
  if (accepted(result) && (status === '2' || status === '')) return true;
  // Já não existe na Reduniq e ainda não chegou o dia: não pode ter sido cobrada.
  return result.ok && result.data?.result?.code === '00300048' && charge.due_on > today();
}

const unschedule = async (db: SupabaseClient, charge: Charge) =>
  await stopAtGateway(charge) && await moveCharge(db, charge, { state: 'cancelled' });

async function failRenewal(db: SupabaseClient, sub: Subscription, charge: Charge) {
  if (!await moveCharge(db, charge, { state: 'failed' })) return;
  if (sub.cancel_requested_at || sub.status !== 'active') return;
  await updateSubscription(db, sub.id, { status: 'past_due', past_due_since: new Date().toISOString() });
  await notifyDonor(db, sub, 'failed', reference(charge.id), charge.amount_cents);
  await notifyAdmin('Donativo mensal não cobrado', sub, `dm-failed-${charge.id}`);
}

async function checkRenewal(db: SupabaseClient, sub: Subscription, charge: Charge) {
  if (charge.state === 'creating') {
    if (age(charge.created_at) > 2 * MINUTE && await moveCharge(db, charge, { state: 'review' })) {
      await notifyAdmin('Donativo mensal por rever: a próxima cobrança não ficou confirmada', sub, `dm-review-${charge.id}`);
    }
    return;
  }
  const late = daysSince(charge.due_on);
  if (late < 0) return;
  const paid = await searchPaid(reference(charge.id));
  if (paid) return settle(db, charge, paid.proof, paid.token);
  // Dar um dia de folga à Reduniq antes de dizer a alguém que o cartão falhou.
  if (paid === undefined || late < 2) return;
  if (!charge.gateway_id) {
    if (late >= LOST_AFTER_DAYS) await failRenewal(db, sub, charge);
    return;
  }
  const details = await reduniqClient.getRecurringPayment(charge.gateway_id);
  const ended = accepted(details) && ['2', '3'].includes(String(details.data?.recurring?.status));
  if (ended || (late >= LOST_AFTER_DAYS && await stopAtGateway(charge))) await failRenewal(db, sub, charge);
}

async function finishCancel(db: SupabaseClient, sub: Subscription) {
  const open = await readOpenCharge(db, sub.id);
  if (open?.kind === 'checkout') {
    if (!await moveCharge(db, open, { state: 'cancelled', checkout_url: null })) return;
  } else if (open && !await unschedule(db, open)) return;

  const { data, error } = await db.from(SUBSCRIPTIONS).update({ status: 'cancelled', cancelled_at: new Date().toISOString(), last_error: null })
    .eq('id', sub.id).neq('status', 'cancelled').select('id');
  if (error) throw error;
  if (!data?.length) return;
  if (sub.payment_token_id) await reduniqClient.disablePaymentToken(sub.payment_token_id);
  await notifyDonor(db, sub, 'cancelled', sub.id);
  await notifyAdmin('Donativo mensal cancelado', sub, `dm-cancelled-${sub.id}`);
}

/* -------------------------------- reconciliação ----------------------------- */

export async function reconcileMonthly(db: SupabaseClient, id: string): Promise<Subscription | null> {
  let sub = await readSubscription(db, id);
  if (!sub) return null;
  const open = await readOpenCharge(db, id);
  if (open) await (open.kind === 'checkout' ? checkCheckout : checkRenewal)(db, sub, open);
  await settleLateCheckouts(db, id);

  const missing = await db.from(CHARGES).select('id').eq('subscription_id', id).eq('state', 'paid').is('donation_id', null);
  if (missing.error) throw missing.error;
  for (const { id: chargeId } of missing.data as { id: string }[]) await recordDonation(db, chargeId);

  sub = await readSubscription(db, id);
  if (!sub || sub.status === 'cancelled' || sub.status === 'failed') return sub;
  if (sub.status === 'past_due' && sub.past_due_since && age(sub.past_due_since) > GIVE_UP_AFTER_DAYS * DAY && !sub.cancel_requested_at) {
    sub = { ...sub, cancel_requested_at: new Date().toISOString(), cancelled_by: 'unpaid' };
    await updateSubscription(db, id, { cancel_requested_at: sub.cancel_requested_at, cancelled_by: 'unpaid' });
  }
  if (!sub.cancel_requested_at && sub.status === 'active') {
    const current = await readOpenCharge(db, id);
    const outdated = current?.state === 'scheduled' && current.amount_cents !== sub.amount_cents && current.due_on > today();
    if (!current || (outdated && await unschedule(db, current))) {
      await scheduleNext(db, sub);
      sub = await readSubscription(db, id) ?? sub;
    }
  }
  // Lido outra vez acima: um cancelamento a meio da marcação também é apanhado.
  if (sub.cancel_requested_at) await finishCancel(db, sub);
  return readSubscription(db, id);
}

export async function reconcileMonthlyBatch(db: SupabaseClient, limit = 60) {
  const { data, error } = await db.from(SUBSCRIPTIONS).select('id').in('status', ['pending', 'active', 'past_due'])
    .order('reconciled_at', { nullsFirst: true }).limit(limit);
  if (error) throw error;
  const orphans = await db.from(CHARGES).select('subscription_id').eq('state', 'paid').is('donation_id', null).limit(limit);
  if (orphans.error) throw orphans.error;
  const late = await lateCheckouts(db).limit(limit);
  if (late.error) throw late.error;
  const ids = [...new Set([...data.map((row) => row.id as string), ...[...orphans.data, ...late.data].map((row) => row.subscription_id as string)])];
  let failed = 0;
  for (let offset = 0; offset < ids.length; offset += 5) {
    await Promise.all(ids.slice(offset, offset + 5).map(async (id) => {
      const done: Record<string, unknown> = { reconciled_at: new Date().toISOString() };
      try {
        const sub = await reconcileMonthly(db, id);
        // `schedule:` e `no_card` ficam à vista até se resolverem por si.
        if (sub?.last_error?.startsWith('check:')) done.last_error = null;
      } catch (problem) {
        failed += 1;
        done.last_error = `check:${problem instanceof Error ? problem.message : 'failed'}`.slice(0, 200);
      }
      await updateSubscription(db, id, done).catch(() => undefined);
    }));
  }
  return { checked: ids.length, failed };
}

/** Aviso da Reduniq. O conteúdo não conta: o pagamento é sempre confirmado junto dela. */
export async function acceptMonthlyNotification(db: SupabaseClient, token: string) {
  const proof = await reduniqClient.getOrderStatus(token);
  if (!proof.success) throw new Error('notification_unverified');
  const chargeId = proof.orderRef?.match(REFERENCE)?.[1];
  const charge = chargeId ? await readCharge(db, chargeId) : null;
  if (!charge) return;
  if (proof.status === 'success') await settle(db, charge, proof, token);
  await reconcileMonthly(db, charge.subscription_id);
}

/** Reenvia as ligações de gestão a quem perdeu o email. Nunca diz se o email existe. */
export async function sendMonthlyLinks(db: SupabaseClient, email: string) {
  const { data, error } = await db.from(SUBSCRIPTIONS).select('*').eq('donor_email', email).in('status', ['active', 'past_due'])
    .order('created_at', { ascending: false }).limit(5);
  if (error) throw error;
  for (const sub of data as Subscription[]) {
    await sendDonationMonthlyEmail({
      kind: 'link', toEmail: sub.donor_email, donorName: sub.donor_name, amount: sub.amount_cents / 100, locale: sub.locale,
      manageUrl: monthlyManageUrl(APP_URL, sub.id, sub.locale),
    });
  }
}

/* ------------------------------ ações da pessoa ----------------------------- */

export async function cancelMonthly(db: SupabaseClient, id: string, by: 'donor' | 'admin') {
  const { error } = await db.from(SUBSCRIPTIONS).update({ cancel_requested_at: new Date().toISOString(), cancelled_by: by })
    .eq('id', id).is('cancel_requested_at', null).in('status', ['pending', 'active', 'past_due']);
  if (error) throw error;
  // O pedido já está guardado: se a Reduniq falhar agora, o cron insiste.
  await reconcileMonthly(db, id).catch((problem) => console.error('[monthly-donations] cancel pending', id, problem instanceof Error ? problem.message : ''));
}

export async function changeMonthlyAmount(db: SupabaseClient, id: string, amountCents: number) {
  const { data, error } = await db.from(SUBSCRIPTIONS).update({ amount_cents: amountCents })
    .eq('id', id).eq('status', 'active').is('cancel_requested_at', null).select('id');
  if (error) throw error;
  if (!data?.length) throw new MonthlyError('not_allowed');
  await reconcileMonthly(db, id).catch((problem) => console.error('[monthly-donations] amount pending', id, problem instanceof Error ? problem.message : ''));
}

/** Pagar com outro cartão depois de uma falha, ou voltar a tentar o primeiro pagamento. */
export async function retryMonthlyCheckout(db: SupabaseClient, id: string) {
  const sub = await reconcileMonthly(db, id);
  if (!sub) throw new MonthlyError('not_found');
  if (sub.cancel_requested_at || !['pending', 'failed', 'past_due'].includes(sub.status) || sub.last_error === 'no_card') throw new MonthlyError('not_allowed');
  if (sub.status === 'failed') await updateSubscription(db, id, { status: 'pending', billing_anchor_day: billingQuote().anchor });
  return openCheckout(db, { ...sub, status: sub.status === 'failed' ? 'pending' : sub.status });
}

const maskEmail = (email: string) => email.replace(/^(.)[^@]*(@.+)$/, '$1•••$2');

/** O que a página mostra. Nada de morada, NIF ou referências da Reduniq. */
export async function monthlySnapshot(db: SupabaseClient, id: string) {
  const sub = await readSubscription(db, id);
  if (!sub) throw new MonthlyError('not_found');
  const { data, error } = await db.from(CHARGES).select('*').eq('subscription_id', id).order('created_at', { ascending: false }).limit(60);
  if (error) throw error;
  const charges = data as Charge[];
  const open = charges.find((charge) => OPEN.includes(charge.state) && charge.kind === 'renewal');
  const live = sub.status === 'active' && !sub.cancel_requested_at;
  return {
    status: sub.status,
    cancelling: Boolean(sub.cancel_requested_at) && sub.status !== 'cancelled',
    cardMissing: sub.last_error === 'no_card',
    locale: sub.locale,
    firstName: sub.donor_name.split(/\s+/)[0],
    email: maskEmail(sub.donor_email),
    amountCents: sub.amount_cents,
    card: sub.card,
    nextChargeOn: live ? open?.due_on ?? sub.next_charge_on : null,
    nextAmountCents: live ? open?.amount_cents ?? sub.amount_cents : null,
    testIntervalDays: sub.test_interval_days,
    payments: charges.filter((charge) => charge.state === 'paid')
      .map((charge) => ({ id: charge.id, paidOn: charge.paid_at!, amountCents: charge.amount_cents })),
  };
}

export type MonthlySnapshot = Awaited<ReturnType<typeof monthlySnapshot>>;
