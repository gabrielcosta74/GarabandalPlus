import type { SupabaseClient } from '@supabase/supabase-js';
import { createAdminNotification } from '../admin-notifications';
import { bookingInstallments, isCancelled, nextInstallment, paidCents, type AutopayBooking } from '../booking-autopay-plan';
import { buildBookingAccessUrl } from '../booking-email-access';
import { APP_URL } from '../config';
import { sendBookingAutopayEmail } from '../email';
import type { BookingAutopayEmailKind } from '../email/types';
import { ensureNotificationRecord, markNotificationSent, type NotificationType } from '../email-notifications';
import type { FiscalBillingDetails } from '../fiscal-billing';
import { handlePilgrimageSuccess } from '../payment-handlers';
import { REDUNIQ_SOLUTIONS } from '../payment-options';
import { loadPilgrimageBillingProfile, pilgrimageBillingSnapshot } from '../pilgrimage-billing';
import { buildPilgrimageReduniqFeeNote, calculatePilgrimageReduniqCharge } from '../pilgrimage-reduniq-fees';
import { canAutoIssueReconciledFactPt, type ReconcileRow } from '../reduniq-reconcile';
import { reduniqClient } from './client';
import { findPaid, wasRefused } from './find-transaction';
import { billingQuote, verifiedCharge } from './rezar-plus';

/**
 * Prestações automáticas das peregrinações, no cartão guardado na Reduniq.
 *
 * 1. A pessoa paga uma prestação na página da Reduniq, que guarda o cartão. Esse
 *    dinheiro segue o caminho normal dos pagamentos; aqui só se guarda o cartão.
 * 2. Marcamos na Reduniq UMA cobrança: a prestação seguinte do plano. Só depois de
 *    essa estar resolvida se marca outra.
 * 3. Cada cobrança confirmada cria um pagamento normal da inscrição.
 * 4. Sem nada em falta, desliga-se sozinho e o cartão é apagado.
 *
 * `reconcileAutopay` põe tudo no estado certo e pode correr as vezes que for
 * preciso. Botões, avisos da Reduniq, pagamentos à mão e o cron só a chamam.
 * O desenho e os casos difíceis estão em docs/PRESTACOES_AUTOMATICAS.md.
 */

const AUTOPAY = 'booking_autopay';
const CHARGES = 'booking_autopay_charges';
const LIVE = ['pending', 'active', 'past_due'];
const OPEN = ['creating', 'pending', 'scheduled', 'review'];
const PAID = ['verified', 'succeeded', 'paid', 'manual'];
const REFERENCE = /^pa-([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/;
/** Muda quando mudar o texto que a pessoa aceita ao marcar «Guardar cartão». */
export const AUTOPAY_CONSENT_VERSION = 'peregrinacao-prestacoes-v1';
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
/** Dias à espera de uma cobrança que não aparece, antes de a dar como falhada. */
const LOST_AFTER_DAYS = 5;
/** Uma página de pagamento por pagar deixa de contar ao fim destes dias. */
const CHECKOUT_DAYS = 2;
/** Dias em que ainda se procura dinheiro de uma cobrança cancelada ou dada como falhada. */
const LATE_MONEY_DAYS = 3;
/** Antecedência do aviso, e prazo mínimo quando a data da prestação já passou. */
const NOTICE_DAYS = 3;

type Card = { brand: string | null; suffix: string; expires: string | null };
type StopReason = 'pilgrim' | 'admin' | 'paid' | 'booking_cancelled' | 'plan_ended' | 'no_card' | 'checkout_failed';

type Plan = {
  id: string; booking_id: string | null; user_id: string | null; status: 'pending' | 'active' | 'past_due' | 'stopped' | 'finished';
  locale: 'pt' | 'en'; contact_name: string; contact_email: string; trip_title: string;
  payment_token_id: string | null; card: Card | null; retired_tokens: string[]; failed_installment_on: string | null;
  stop_requested_at: string | null; stop_reason: StopReason | null; stopped_at: string | null; last_error: string | null; created_at: string;
};

type Charge = {
  id: string; autopay_id: string; kind: 'checkout' | 'scheduled' | 'now';
  state: 'creating' | 'pending' | 'scheduled' | 'review' | 'paid' | 'failed' | 'cancelled';
  order_ref: string; base_cents: number; fee_cents: number; installment_on: string | null; due_on: string; card_token_id: string | null;
  checkout_token: string | null; gateway_id: string | null; payment_token: string | null; transaction_id: string | null;
  payment_id: string | null; paid_at: string | null; recorded_at: string | null; created_at: string;
};

type Booking = Omit<AutopayBooking, 'pilgrimage' | 'pilgrims'> & {
  pilgrimage: { title: string | null; deposit_value: number | string | null; start_date: string | null } | null;
  user_id: string; view_token: string | null;
  pilgrims: Array<Record<string, unknown> & { birth_date?: string | null }>;
};

type Proof = Awaited<ReturnType<typeof reduniqClient.getOrderStatus>>;
type Gateway = Awaited<ReturnType<typeof reduniqClient.getRecurringPayment>>;

/** Erro com um código que as rotas sabem explicar à pessoa. */
export class AutopayError extends Error {
  constructor(readonly code: 'unavailable' | 'busy' | 'not_allowed' | 'declined' | 'invalid_amount') {
    super(code);
  }
}

const today = () => billingQuote().today;
const addDays = (date: string, days: number) => new Date(Date.parse(date) + days * DAY).toISOString().slice(0, 10);
const daysUntil = (date: string) => Math.round((Date.parse(date) - Date.parse(today())) / DAY);
const age = (timestamp: string) => Date.now() - Date.parse(timestamp);
const accepted = (result: Gateway) => Boolean(result.ok && result.data?.result?.code === '00000000');
const gross = (charge: Charge) => charge.base_cents + charge.fee_cents;
const message = (problem: unknown) => problem instanceof Error ? problem.message : String((problem as { message?: string })?.message ?? '');
/** Antes de a migração ser aplicada, tudo isto se comporta como se não existisse. */
const missingTable = (error: { code?: string } | null) => ['42P01', 'PGRST205'].includes(String(error?.code));
const union = (a: string[], b: string[]) => [...new Set([...a, ...b])];
const withFee = (baseCents: number) => {
  const { feeAmount } = calculatePilgrimageReduniqCharge(baseCents / 100);
  return { baseCents, feeCents: Math.round(feeAmount * 100) };
};

/**
 * Quem pode ligar: toda a gente com `BOOKING_AUTOPAY_ENABLED=1`, ou só as inscrições
 * em `BOOKING_AUTOPAY_PILOT_BOOKINGS`. Quem já tem ligado continua sempre a funcionar.
 */
export const autopayEnabled = (bookingId: string) =>
  process.env.BOOKING_AUTOPAY_ENABLED === '1'
  || (process.env.BOOKING_AUTOPAY_PILOT_BOOKINGS ?? '').split(',').map((id) => id.trim()).includes(bookingId);

/** A Reduniq não consegue avisar um computador local; aí o cron confirma. */
const notificationUrl = (path: string) => APP_URL.startsWith('https://') ? `${APP_URL}${path}` : undefined;

/* ------------------------------- base de dados ------------------------------ */

async function readPlan(db: SupabaseClient, id: string) {
  const { data, error } = await db.from(AUTOPAY).select('*').eq('id', id).maybeSingle<Plan>();
  if (error) throw error;
  return data;
}

/** `undefined` quando as tabelas ainda não existem. */
async function readLivePlan(db: SupabaseClient, bookingId: string) {
  const { data, error } = await db.from(AUTOPAY).select('*').eq('booking_id', bookingId).in('status', LIVE).maybeSingle<Plan>();
  if (missingTable(error)) return undefined;
  if (error) throw error;
  return data;
}

async function readBooking(db: SupabaseClient, id: string) {
  const { data, error } = await db.from('bookings').select(`
    id, user_id, status, total_amount, paid_amount, notes, payment_plan, view_token,
    pilgrimage:pilgrimages(title, deposit_value, start_date),
    pilgrims(id, full_name, email, address, postal_code, city, country, cpf_nif, birth_date, created_at),
    payments:pilgrimage_payments(amount, status, deleted)
  `).eq('id', id).maybeSingle();
  if (error) throw error;
  return data as unknown as Booking | null;
}

async function readOpenCharge(db: SupabaseClient, planId: string) {
  const { data, error } = await db.from(CHARGES).select('*').eq('autopay_id', planId).neq('kind', 'checkout').in('state', OPEN).maybeSingle<Charge>();
  if (error) throw error;
  return data;
}

async function updatePlan(db: SupabaseClient, id: string, values: Partial<Plan> & Record<string, unknown>) {
  const { error } = await db.from(AUTOPAY).update(values).eq('id', id);
  if (error) throw error;
}

/** Só muda a cobrança se ninguém a tiver mudado entretanto. Devolve se mudou. */
async function moveCharge(db: SupabaseClient, charge: Charge, values: Partial<Charge>) {
  const { data, error } = await db.from(CHARGES).update(values).eq('id', charge.id).eq('state', charge.state).select('id');
  if (error) throw error;
  return Boolean(data?.length);
}

async function claimCharge(db: SupabaseClient, plan: Plan, kind: 'scheduled' | 'now', baseCents: number, installmentOn: string | null, dueOn: string) {
  const amount = withFee(baseCents);
  const { data, error } = await db.rpc('booking_autopay_claim_charge', {
    p_autopay_id: plan.id, p_kind: kind, p_base_cents: amount.baseCents, p_fee_cents: amount.feeCents,
    p_installment_on: installmentOn, p_due_on: dueOn,
  });
  if (error) throw error;
  return (data as Charge[] | null)?.[0] ?? null;
}

/* ----------------------------------- avisos --------------------------------- */

/** O cartão deixa de servir antes desta data? `expires` vem como MM/AA. */
export const cardExpiresBefore = (card: Card | null, date: string | undefined) => {
  const [, month, year] = card?.expires?.match(/^(\d{2})\/(\d{2})$/) ?? [];
  return Boolean(month && date && `20${year}-${month}` < date.slice(0, 7));
};

async function notifyPilgrim(db: SupabaseClient, plan: Plan, kind: BookingAutopayEmailKind, ref: string, charge?: Charge | null) {
  try {
    const record = await ensureNotificationRecord(db, {
      type: `booking_autopay_${kind}` as NotificationType, reference: ref, userId: plan.user_id, email: plan.contact_email,
    });
    if (!record.shouldSend) return;
    const booking = plan.booking_id ? await readBooking(db, plan.booking_id) : null;
    const upcoming = booking ? bookingInstallments(booking) : [];
    const sent = await sendBookingAutopayEmail({
      kind, toEmail: plan.contact_email, recipientName: plan.contact_name, pilgrimageName: plan.trip_title, locale: plan.locale,
      cardSuffix: plan.card?.suffix ?? null,
      amount: charge ? gross(charge) / 100 : null,
      chargeOn: charge?.due_on ?? null,
      upcoming: upcoming.map((step) => ({ date: step.date, amount: calculatePilgrimageReduniqCharge(step.amountCents / 100).chargedAmount })),
      cardExpires: cardExpiresBefore(plan.card, upcoming.at(-1)?.date) ? plan.card!.expires : null,
      bookingUrl: booking ? buildBookingAccessUrl(APP_URL, booking.id, booking.view_token, plan.locale) : null,
    });
    if (sent) await markNotificationSent(db, record.recordId);
  } catch (error) {
    // Um email falhado nunca pode desfazer nem repetir uma cobrança.
    console.error(`[booking-autopay] email ${kind} failed`, plan.id, message(error));
  }
}

const notifyAdmin = (title: string, plan: Plan, key: string, cents?: number) => createAdminNotification(
  'booking', title, `${plan.contact_name} · ${plan.trip_title}${cents ? ` · €${(cents / 100).toFixed(2)}` : ''}`,
  '/admin/peregrinacoes', `autopay-${key}`,
);

/* --------------------------------- pagamentos ------------------------------- */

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
  const payment = verifiedCharge(proof, charge.order_ref, gross(charge));
  if (!payment) throw new Error('unmatched_payment');
  const { data, error } = await db.rpc('booking_autopay_record_charge', {
    p_charge_id: charge.id, p_transaction_id: payment.transactionId, p_payment_token: token,
  });
  if (error) throw error;
  if (data !== 'recorded' && data !== 'already') throw new Error('unmatched_payment');
  await recordPayment(db, charge.id);
  // Pedimos uma só cobrança. Encerrar a marcação já paga garante que a Reduniq nunca a repete.
  if (data === 'recorded' && charge.gateway_id) {
    await reduniqClient.disableRecurringPayment(charge.gateway_id)
      .catch((problem) => console.warn('[booking-autopay] close paid schedule', charge.id, message(problem)));
  }
}

/** Lança o pagamento na inscrição, pelo caminho de sempre. Se parar a meio, a reconciliação volta a chamar. */
async function recordPayment(db: SupabaseClient, chargeId: string) {
  const { data: charge, error } = await db.from(CHARGES).select('*').eq('id', chargeId).maybeSingle<Charge>();
  if (error) throw error;
  const plan = charge && await readPlan(db, charge.autopay_id);
  if (!charge || !plan || charge.state !== 'paid' || charge.recorded_at) return;
  const recorded = async (paymentId: string | null) => {
    const { error: linkError } = await db.from(CHARGES).update({ payment_id: paymentId, recorded_at: new Date().toISOString() }).eq('id', charge.id);
    if (linkError) throw linkError;
  };

  const booking = plan.booking_id ? await readBooking(db, plan.booking_id) : null;
  if (!booking) {
    // A inscrição foi eliminada: o dinheiro entrou e alguém tem de o devolver.
    await notifyAdmin('Prestação cobrada depois de eliminada a inscrição: é preciso devolver', plan, `orphan-${charge.id}`, gross(charge));
    return recorded(null);
  }

  const base = charge.base_cents / 100;
  const { error: insertError } = await db.from('pilgrimage_payments').insert({
    booking_id: booking.id, user_id: booking.user_id, amount: base, processing_fee_amount: charge.fee_cents / 100,
    method: 'reduniq_card', status: 'pending', payment_intent_id: charge.payment_token, external_reference: charge.order_ref,
    factpt_review_required: !await canAutoIssueReconciledFactPt(db, { kind: 'pilgrimage' } as ReconcileRow),
    notes: `${buildPilgrimageReduniqFeeNote(base)} | Tipo: installment | Prestação automática`,
    ...pilgrimageBillingSnapshot(await loadPilgrimageBillingProfile(db, booking)),
  });
  if (insertError && insertError.code !== '23505') throw insertError;
  const payment = await db.from('pilgrimage_payments').select('id, notes').eq('external_reference', charge.order_ref).single<{ id: string; notes: string | null }>();
  if (payment.error) throw payment.error;
  await handlePilgrimageSuccess({
    supabaseServer: db, amountCents: charge.base_cents, currency: 'EUR', paymentReference: charge.payment_token || charge.order_ref,
    externalReference: charge.order_ref, method: 'reduniq', paymentDate: charge.paid_at ? new Date(charge.paid_at) : undefined,
    metadata: {
      type: 'pilgrimage_payment', booking_id: booking.id, userId: booking.user_id, existingNotes: payment.data.notes,
      reduniqTransactionId: charge.transaction_id, reduniqSolution: String(REDUNIQ_SOLUTIONS.reduniq_card),
    },
  });
  if (isCancelled(booking)) {
    // Confirmar o pagamento reativa a inscrição. Cancelada, tem de continuar cancelada.
    const { error: statusError } = await db.from('bookings').update({ status: booking.status }).eq('id', booking.id);
    if (statusError) throw statusError;
    await notifyAdmin('Prestação cobrada numa inscrição cancelada: é preciso devolver', plan, `cancelled-${charge.id}`, gross(charge));
  }
  await recorded(payment.data.id);

  const after = await readBooking(db, booking.id) ?? booking;
  const total = Math.round(Number(after.total_amount) * 100);
  if (!LIVE.includes(plan.status)) await notifyAdmin('Prestação cobrada depois de desligado o pagamento automático', plan, `after-stop-${charge.id}`, gross(charge));
  if (paidCents(after) > total) await notifyAdmin('Inscrição paga a mais: é preciso devolver a diferença', plan, `overpaid-${charge.id}`, paidCents(after) - total);
  // Na última, o email «Está tudo pago» diz tudo.
  if (paidCents(after) < total || !LIVE.includes(plan.status)) await notifyPilgrim(db, plan, 'paid', charge.order_ref, charge);
}

/* ------------------------------- guardar o cartão --------------------------- */

/** Abre a página da Reduniq que cobra `baseCents` e guarda o cartão. O pagamento fica registado como qualquer outro. */
export async function openAutopayCheckout(db: SupabaseClient, input: {
  booking: { id: string; user_id: string; pilgrimage?: { title?: string | null } | null };
  baseCents: number; locale: 'pt' | 'en'; billing: FiscalBillingDetails;
}) {
  const { booking, billing, locale } = input;
  const { baseCents, feeCents } = withFee(input.baseCents);
  const prefix = booking.id.slice(0, 8);
  const orderRef = `pil${prefix}${Date.now().toString().slice(-8)}`;
  const page = `${APP_URL}${locale === 'en' ? '/en/pilgrimages/registration' : '/peregrinacoes/inscricao'}/${booking.id}?provider=reduniq&orderRef=${orderRef}`;
  const checkout = await reduniqClient.initiatePayment({
    amount: (baseCents + feeCents) / 100, orderRef, description: `Peregrinacao ${prefix}`, languageCode: locale === 'en' ? 'eng' : 'por',
    action: 101, tokenizeCard: true,
    // Nunca a lista geral: ali podia pagar-se com um método que não fica guardado.
    solution: REDUNIQ_SOLUTIONS.reduniq_card,
    returnUrlOk: `${page}&status=success`, returnUrlError: `${page}&status=failed&canceled=true`,
    notificationUrl: notificationUrl('/api/webhooks/reduniq'),
  });
  if (!checkout.success || !checkout.token || !checkout.url?.startsWith('https://pagamentos.reduniq.pt/')) {
    console.warn('[booking-autopay] checkout failed', checkout.resultCode ?? checkout.error);
    throw new AutopayError('unavailable');
  }

  // A página só é entregue à pessoa depois de tudo isto estar guardado.
  let plan = await readLivePlan(db, booking.id);
  if (plan === undefined) throw new AutopayError('unavailable');
  const consent = { consent_version: AUTOPAY_CONSENT_VERSION, consented_at: new Date().toISOString(), locale, contact_name: billing.name, contact_email: billing.email };
  if (!plan) {
    const created = await db.from(AUTOPAY).insert({
      booking_id: booking.id, user_id: booking.user_id, trip_title: booking.pilgrimage?.title || 'Peregrinação', ...consent,
    }).select('*').single<Plan>();
    if (created.error?.code === '23505') throw new AutopayError('busy');
    if (created.error) throw created.error;
    plan = created.data;
  } else if (plan.stop_requested_at) {
    throw new AutopayError('busy');
  } else if (plan.status === 'pending') {
    await updatePlan(db, plan.id, consent);
  }
  const { error: chargeError } = await db.from(CHARGES).insert({
    autopay_id: plan.id, kind: 'checkout', state: 'pending', order_ref: orderRef, base_cents: baseCents, fee_cents: feeCents,
    due_on: today(), checkout_token: checkout.token,
  });
  if (chargeError) throw chargeError;
  const { error: paymentError } = await db.from('pilgrimage_payments').insert({
    booking_id: booking.id, user_id: booking.user_id, amount: baseCents / 100, processing_fee_amount: feeCents / 100,
    method: 'reduniq_card', status: 'pending', payment_intent_id: checkout.token, external_reference: orderRef,
    notes: `${buildPilgrimageReduniqFeeNote(baseCents / 100)} | Tipo: installment | Guardar cartão`,
    ...pilgrimageBillingSnapshot(billing),
  });
  if (paymentError) throw paymentError;
  return checkout.url;
}

/** O pagamento foi feito? Então o cartão novo passa a ser o das próximas prestações. */
async function checkCheckout(db: SupabaseClient, charge: Charge) {
  const proof = await reduniqClient.getOrderStatus(charge.checkout_token!);
  const paid = proof.success && proof.status === 'success';
  if (!paid) {
    const failed = proof.success && proof.status === 'failed' && proof.orderRef === charge.order_ref;
    if (failed || age(charge.created_at) > CHECKOUT_DAYS * DAY) await moveCharge(db, charge, { state: 'failed' });
    return;
  }
  const verified = verifiedCharge(proof, charge.order_ref, gross(charge));
  if (!verified) throw new Error('unmatched_payment');
  // Sem o dinheiro lançado na inscrição, a conta do que falta estaria errada: esperar pelo caminho normal.
  const payment = await db.from('pilgrimage_payments').select('id, status').eq('external_reference', charge.order_ref).maybeSingle<{ id: string; status: string }>();
  if (payment.error) throw payment.error;
  if (!payment.data || !PAID.includes(String(payment.data.status).toLowerCase())) return;
  const now = new Date().toISOString();
  // Primeiro guarda-se o cartão. Se isto parar a meio, repete-se sem estragar nada.
  await adoptCard(db, charge, verified.card, cardLabel(proof.raw?.card), now);
  await moveCharge(db, charge, {
    state: 'paid', transaction_id: verified.transactionId, payment_token: charge.checkout_token, payment_id: payment.data.id,
    card_token_id: verified.card, paid_at: now, recorded_at: now,
  });
}

async function adoptCard(db: SupabaseClient, charge: Charge, token: string | null, card: Card | null, now: string) {
  const plan = (await readPlan(db, charge.autopay_id))!;
  const usable = LIVE.includes(plan.status) && !plan.stop_requested_at;
  if (!token) {
    // Pagou, mas a Reduniq não guardou o cartão. O que já estava ligado continua como estava.
    if (plan.status === 'pending') await updatePlan(db, plan.id, { status: 'stopped', stop_reason: 'no_card', stopped_at: now });
    await notifyPilgrim(db, plan, 'not_saved', charge.order_ref);
    await notifyAdmin('Prestação paga, mas o cartão não ficou guardado', plan, `no-card-${charge.id}`);
    return;
  }
  if (!usable) {
    // Pago numa página antiga, já com isto desligado: o cartão não fica connosco.
    await updatePlan(db, plan.id, { retired_tokens: union(plan.retired_tokens, [token]) });
    if (plan.stop_reason === 'checkout_failed') await notifyPilgrim(db, plan, 'not_saved', charge.order_ref);
    return;
  }
  const old = plan.payment_token_id && plan.payment_token_id !== token ? [plan.payment_token_id] : [];
  await updatePlan(db, plan.id, {
    status: 'active', payment_token_id: token, card, failed_installment_on: null, last_error: null, stop_reason: null, stopped_at: null,
    retired_tokens: union(plan.retired_tokens, old),
  });
}

/* ---------------------------- cobranças automáticas ------------------------- */

async function scheduleNext(db: SupabaseClient, plan: Plan, baseCents: number, installmentOn: string) {
  // Data já passada (plano mudado, comprovativo recusado): dar tempo de avisar antes de cobrar.
  const dueOn = daysUntil(installmentOn) > 0 ? installmentOn : addDays(today(), NOTICE_DAYS);
  const charge = await claimCharge(db, plan, 'scheduled', baseCents, installmentOn, dueOn);
  if (!charge?.card_token_id) return;

  const created = await reduniqClient.createRecurringPayment({
    amountCents: gross(charge), orderRef: charge.order_ref, tokenId: charge.card_token_id, startDate: charge.due_on,
    description: 'Prestacao da peregrinacao', notificationUrl: notificationUrl('/api/booking/autopay/notify'),
  });
  const id = String(created.data?.recurring?.id ?? '');
  if (!accepted(created) || !/^\d{1,20}$/.test(id)) {
    // O pedido pode ter chegado à Reduniq. Nunca repetir: fica por rever.
    await moveCharge(db, charge, { state: 'review' });
    await updatePlan(db, plan.id, { last_error: `schedule:${created.data?.result?.code ?? 'no_answer'}` });
    await notifyAdmin('Prestação automática por rever: a próxima cobrança não ficou confirmada', plan, `review-${charge.id}`, gross(charge));
    return;
  }
  const scheduled: Charge = { ...charge, state: 'scheduled', gateway_id: id };
  let saved = false;
  try { saved = await moveCharge(db, charge, { state: 'scheduled', gateway_id: id }); } finally {
    if (!saved) await reduniqClient.disableRecurringPayment(id);
  }
  if (!saved) return;

  // Confirmar que a Reduniq marcou uma só cobrança, no dia e no valor certos.
  const details = await reduniqClient.getRecurringPayment(id);
  const recurring = details.data?.recurring;
  const amount = details.data?.payment?.amount;
  if (accepted(details) && String(recurring?.id) === id && (
    (recurring.startDate && recurring.startDate !== charge.due_on) || (recurring.endDate && recurring.endDate !== charge.due_on)
    || (recurring.intervalCount != null && Number(recurring.intervalCount) !== 1) || (amount != null && Number(amount) !== gross(charge))
  )) {
    if (!await unschedule(db, scheduled)) await moveCharge(db, scheduled, { state: 'review' });
    await updatePlan(db, plan.id, { last_error: 'schedule:unexpected' });
    await notifyAdmin('Prestação automática por rever: a Reduniq marcou outra data ou valor', plan, `unexpected-${plan.id}-${charge.installment_on}`, gross(charge));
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
  return result.ok && result.data?.result?.code === '00300048' && daysUntil(charge.due_on) > 0;
}

const unschedule = async (db: SupabaseClient, charge: Charge) =>
  await stopAtGateway(charge) && await moveCharge(db, charge, { state: 'cancelled' });

async function failCharge(db: SupabaseClient, plan: Plan, charge: Charge) {
  if (!await moveCharge(db, charge, { state: 'failed' })) return;
  // «Pagar já» recusado não mexe na prestação: ela continua marcada para o seu dia.
  if (charge.kind === 'now' || plan.stop_requested_at || plan.status !== 'active') return;
  await updatePlan(db, plan.id, { status: 'past_due', failed_installment_on: charge.installment_on });
  await notifyPilgrim(db, plan, 'failed', charge.order_ref, charge);
  await notifyAdmin('Prestação automática não cobrada', plan, `failed-${charge.id}`, gross(charge));
}

async function checkCharge(db: SupabaseClient, plan: Plan, charge: Charge) {
  if (charge.state === 'creating') {
    if (age(charge.created_at) > 2 * MINUTE && await moveCharge(db, charge, { state: 'review' })) {
      await notifyAdmin('Prestação automática por rever: não sabemos se a cobrança ficou feita', plan, `review-${charge.id}`, gross(charge));
    }
    return;
  }
  const late = -daysUntil(charge.due_on);
  if (late < 0) return;
  const paid = await findPaid(charge.order_ref);
  if (paid) return settle(db, charge, paid.proof, paid.token);
  if (paid === undefined) return;
  if (charge.kind === 'now') {
    if (age(charge.created_at) > 60 * MINUTE) await failCharge(db, plan, charge);
    return;
  }
  // Dar um dia de folga à Reduniq antes de dizer a alguém que o cartão falhou.
  if (late < 2) return;
  if (!charge.gateway_id) {
    if (late >= LOST_AFTER_DAYS) await failCharge(db, plan, charge);
    return;
  }
  const details = await reduniqClient.getRecurringPayment(charge.gateway_id);
  const status = accepted(details) ? String(details.data?.recurring?.status) : '';
  // «Concluída» tanto pode ser cobrada como recusada. Sem ver a recusa, nunca dizer à pessoa que falhou.
  if (status === '3' && !await wasRefused(charge.order_ref)) {
    await notifyAdmin('Prestação automática por confirmar: a Reduniq deu-a como concluída, mas não encontramos o pagamento', plan, `unknown-${charge.id}`, gross(charge));
    return;
  }
  if (status === '2' || status === '3' || (late >= LOST_AFTER_DAYS && await stopAtGateway(charge))) await failCharge(db, plan, charge);
}

const lateMoney = (db: SupabaseClient) => db.from(CHARGES).select('*').neq('kind', 'checkout').in('state', ['cancelled', 'failed'])
  .gte('due_on', addDays(today(), -LATE_MONEY_DAYS)).lte('due_on', today());

/* ---------------------------------- desligar -------------------------------- */

async function requestStop(db: SupabaseClient, plan: Plan, reason: StopReason): Promise<Plan> {
  if (plan.stop_requested_at) return plan;
  const values = { stop_requested_at: new Date().toISOString(), stop_reason: reason };
  const { error } = await db.from(AUTOPAY).update(values).eq('id', plan.id).is('stop_requested_at', null);
  if (error) throw error;
  return { ...plan, ...values };
}

/** Só fica desligado depois de a Reduniq confirmar que não cobra. Até lá o cron insiste. */
async function finishStop(db: SupabaseClient, plan: Plan) {
  const open = await readOpenCharge(db, plan.id);
  if (open && !(open.state === 'scheduled' && await unschedule(db, open))) {
    await updatePlan(db, plan.id, { last_error: 'stop:waiting' });
    if (open.state !== 'creating') await notifyAdmin('Pagamento automático por desligar: a Reduniq ainda não confirmou', plan, `stop-waiting-${plan.id}`, gross(open));
    return;
  }
  const { data, error } = await db.from(AUTOPAY).update({
    status: plan.stop_reason === 'paid' ? 'finished' : 'stopped', stopped_at: new Date().toISOString(), last_error: null, payment_token_id: null,
    retired_tokens: union(plan.retired_tokens, plan.payment_token_id ? [plan.payment_token_id] : []),
  }).eq('id', plan.id).in('status', LIVE).select('id');
  if (error) throw error;
  // Quem nunca chegou a guardar um cartão não tem nada para saber.
  if (!data?.length || plan.status === 'pending') return;
  await notifyPilgrim(db, plan, plan.stop_reason === 'paid' ? 'finished' : 'stopped', plan.id);
  if (plan.stop_reason !== 'paid') await notifyAdmin('Pagamento automático desligado', plan, `stopped-${plan.id}`);
}

/** A mesma pessoa pode ter o mesmo cartão noutra inscrição ou num donativo mensal: esse não se apaga. */
async function cardUsedElsewhere(db: SupabaseClient, planId: string, token: string) {
  const [plans, donations] = await Promise.all([
    db.from(AUTOPAY).select('id').eq('payment_token_id', token).neq('id', planId).in('status', LIVE).limit(1),
    db.from('donation_subscriptions').select('id').eq('payment_token_id', token).in('status', LIVE).limit(1),
  ]);
  if (plans.error || donations.error) throw plans.error ?? donations.error;
  return Boolean(plans.data?.length || donations.data?.length);
}

/** Apaga na Reduniq os cartões que já não servem, quando nenhuma cobrança os usa. */
async function deleteRetiredCards(db: SupabaseClient, planId: string) {
  const plan = await readPlan(db, planId);
  if (!plan?.retired_tokens.length) return;
  const open = await readOpenCharge(db, planId);
  const left: string[] = [];
  for (const token of plan.retired_tokens) {
    if (token === plan.payment_token_id) continue;
    if (open?.card_token_id === token) { left.push(token); continue; }
    if (await cardUsedElsewhere(db, planId, token)) continue;
    const result = await reduniqClient.disablePaymentToken(token);
    if (accepted(result)) continue;
    // Uma recusa clara não muda por insistir; sem resposta, tenta-se outra vez.
    if (result.ok && result.data?.result?.code) await notifyAdmin(`Confirmar na Reduniq que o cartão guardado n.º ${token} foi apagado`, plan, `card-${token}`);
    else left.push(token);
  }
  if (left.length !== plan.retired_tokens.length) await updatePlan(db, planId, { retired_tokens: left });
}

/* -------------------------------- reconciliação ----------------------------- */

export async function reconcileAutopay(db: SupabaseClient, id: string): Promise<Plan | null> {
  const first = await readPlan(db, id);
  if (!first) return null;

  // 1. O que já aconteceu na Reduniq.
  const checkouts = await db.from(CHARGES).select('*').eq('autopay_id', id).eq('kind', 'checkout').eq('state', 'pending');
  if (checkouts.error) throw checkouts.error;
  for (const checkout of checkouts.data as Charge[]) await checkCheckout(db, checkout);
  const open = await readOpenCharge(db, id);
  if (open) await checkCharge(db, first, open);
  const late = await lateMoney(db).eq('autopay_id', id);
  if (late.error) throw late.error;
  for (const charge of late.data as Charge[]) {
    const paid = await findPaid(charge.order_ref);
    if (paid) await settle(db, charge, paid.proof, paid.token);
  }
  const unrecorded = await db.from(CHARGES).select('id').eq('autopay_id', id).eq('state', 'paid').is('recorded_at', null);
  if (unrecorded.error) throw unrecorded.error;
  for (const charge of unrecorded.data as { id: string }[]) await recordPayment(db, charge.id);

  // 2. O que falta agora na inscrição.
  let plan = (await readPlan(db, id))!;
  if (LIVE.includes(plan.status)) {
    const booking = plan.booking_id ? await readBooking(db, plan.booking_id) : null;
    const next = booking ? nextInstallment(booking, today()) : { kind: 'cancelled' as const };
    if (next.kind === 'cancelled') plan = await requestStop(db, plan, 'booking_cancelled');
    else if (plan.status !== 'pending' && next.kind === 'paid') plan = await requestStop(db, plan, 'paid');
    else if (plan.status !== 'pending' && next.kind === 'ended') plan = await requestStop(db, plan, 'plan_ended');
    else if (plan.status === 'pending' && !plan.stop_requested_at) await closeUnpaidCheckout(db, plan);

    // A prestação recusada já foi paga de outra forma: as seguintes voltam a sair do cartão.
    if (plan.status === 'past_due' && !plan.stop_requested_at && next.kind === 'due' && next.installment.date !== plan.failed_installment_on) {
      await updatePlan(db, id, { status: 'active', failed_installment_on: null });
      plan = { ...plan, status: 'active', failed_installment_on: null };
    }

    // 3. Uma só cobrança marcada, e a certa.
    if (plan.status === 'active' && !plan.stop_requested_at) {
      let current = await readOpenCharge(db, id);
      const wanted = next.kind === 'due' ? next.installment : null;
      const { payment_token_id: card } = plan;
      const right = (charge: Charge | null) => Boolean(charge?.state === 'scheduled' && wanted && charge.base_cents === wanted.amountCents
        && charge.installment_on === wanted.date && charge.card_token_id === card);
      if (current?.state === 'scheduled' && !right(current)) {
        if (await unschedule(db, current)) current = null;
        else {
          await updatePlan(db, id, { last_error: 'unschedule:waiting' });
          await notifyAdmin('Prestação automática por rever: a cobrança marcada já não é a certa e não foi possível cancelá-la', plan, `outdated-${current.id}`, gross(current));
        }
      }
      if (!current && wanted) {
        await scheduleNext(db, plan, wanted.amountCents, wanted.date);
        current = await readOpenCharge(db, id);
        if (current && right(current)) await notifyStarted(db, plan, current);
      }
      if (current && right(current) && daysUntil(current.due_on) <= NOTICE_DAYS && daysUntil(current.due_on) >= 0) {
        await notifyPilgrim(db, plan, 'notice', current.order_ref, current);
      }
      // Um pedido para desligar a meio da marcação também é apanhado.
      plan = (await readPlan(db, id))!;
    }
    if (plan.stop_requested_at && LIVE.includes(plan.status)) await finishStop(db, plan);
  }
  await deleteRetiredCards(db, id);
  return readPlan(db, id);
}

/** O primeiro email só sai com a primeira cobrança já marcada, e uma vez por cartão. */
const notifyStarted = (db: SupabaseClient, plan: Plan, charge: Charge) =>
  notifyPilgrim(db, plan, 'started', `${plan.id}:${plan.payment_token_id}`, charge);

async function closeUnpaidCheckout(db: SupabaseClient, plan: Plan) {
  const pending = await db.from(CHARGES).select('id').eq('autopay_id', plan.id).eq('kind', 'checkout').eq('state', 'pending').limit(1);
  if (pending.error) throw pending.error;
  if (pending.data.length || age(plan.created_at) < 5 * MINUTE) return;
  const { error } = await db.from(AUTOPAY).update({ status: 'stopped', stop_reason: 'checkout_failed', stopped_at: new Date().toISOString() })
    .eq('id', plan.id).eq('status', 'pending');
  if (error) throw error;
}

/**
 * Chamar sempre que muda alguma coisa numa inscrição (pagamento, comprovativo, plano).
 * Nunca falha nem atrasa quem chama por causa disto: o cron volta a passar.
 */
export async function syncBookingAutopay(db: SupabaseClient, bookingId: string | null | undefined) {
  if (!bookingId) return;
  try {
    const plan = await readLivePlan(db, bookingId);
    if (plan) await reconcileAutopay(db, plan.id);
  } catch (problem) {
    console.error('[booking-autopay] sync', bookingId, message(problem));
  }
}

/** O que estiver ligado nesta inscrição. Pede-se antes de a eliminar, para depois desligar. */
export async function liveAutopayId(db: SupabaseClient, bookingId: string) {
  return (await readLivePlan(db, bookingId))?.id ?? null;
}

export async function reconcileAutopayBatch(db: SupabaseClient, limit = 60) {
  const live = await db.from(AUTOPAY).select('id').in('status', LIVE).order('reconciled_at', { nullsFirst: true }).limit(limit);
  if (missingTable(live.error)) return { checked: 0, failed: 0 };
  const others = await Promise.all([
    db.from(AUTOPAY).select('id').neq('retired_tokens', '{}').limit(limit),
    db.from(CHARGES).select('autopay_id').eq('kind', 'checkout').eq('state', 'pending').limit(limit),
    db.from(CHARGES).select('autopay_id').eq('state', 'paid').is('recorded_at', null).limit(limit),
    lateMoney(db).limit(limit),
  ]);
  const problem = [live, ...others].find((result) => result.error)?.error;
  if (problem) throw problem;
  const ids = [...new Set([live, ...others].flatMap((result) => (result.data as { id?: string; autopay_id?: string }[]).map((row) => row.autopay_id ?? row.id!)))];
  let failed = 0;
  for (let offset = 0; offset < ids.length; offset += 5) {
    await Promise.all(ids.slice(offset, offset + 5).map(async (id) => {
      const done: Record<string, unknown> = { reconciled_at: new Date().toISOString() };
      try {
        const plan = await reconcileAutopay(db, id);
        if (plan?.last_error?.startsWith('check:')) done.last_error = null;
      } catch (error) {
        failed += 1;
        done.last_error = `check:${message(error) || 'failed'}`.slice(0, 200);
      }
      await updatePlan(db, id, done).catch(() => undefined);
    }));
  }
  return { checked: ids.length, failed };
}

/** Aviso da Reduniq. O conteúdo não conta: o pagamento é sempre confirmado junto dela. */
export async function acceptAutopayNotification(db: SupabaseClient, token: string) {
  const proof = await reduniqClient.getOrderStatus(token);
  if (!proof.success) throw new Error('notification_unverified');
  const id = proof.orderRef?.match(REFERENCE)?.[1];
  if (!id) return;
  const { data: charge, error } = await db.from(CHARGES).select('*').eq('id', id).maybeSingle<Charge>();
  if (error) throw error;
  if (!charge) return;
  if (proof.status === 'success') await settle(db, charge, proof, token);
  await reconcileAutopay(db, charge.autopay_id);
}

/* ------------------------------ ações da pessoa ----------------------------- */

/** Desliga. Devolve `false` enquanto a Reduniq não confirmar. */
export async function stopAutopay(db: SupabaseClient, bookingId: string, reason: 'pilgrim' | 'admin' | 'booking_cancelled') {
  const plan = await readLivePlan(db, bookingId);
  if (!plan) return true;
  await requestStop(db, plan, reason);
  // O pedido já está guardado: se a Reduniq falhar agora, o cron insiste.
  const after = await reconcileAutopay(db, plan.id).catch((problem) => {
    console.error('[booking-autopay] stop pending', plan.id, message(problem));
    return null;
  });
  return Boolean(after && !LIVE.includes(after.status));
}

/** Guardar outro cartão obriga a pagar com ele: paga-se a próxima prestação. */
export async function changeAutopayCard(db: SupabaseClient, bookingId: string, locale: 'pt' | 'en') {
  const live = await readLivePlan(db, bookingId);
  const plan = live && await reconcileAutopay(db, live.id);
  const booking = await readBooking(db, bookingId);
  if (!plan || !booking || plan.stop_requested_at || !['active', 'past_due'].includes(plan.status)) throw new AutopayError('not_allowed');
  const next = nextInstallment(booking, today());
  if (next.kind !== 'due') throw new AutopayError('not_allowed');
  const open = await readOpenCharge(db, plan.id);
  // No dia da cobrança, ou com uma por confirmar, pagar outra vez podia sair a dobrar.
  if (open && (open.state !== 'scheduled' || daysUntil(open.due_on) <= 0)) throw new AutopayError('busy');
  return openAutopayCheckout(db, { booking, baseCents: next.installment.amountCents, locale, billing: await loadPilgrimageBillingProfile(db, booking) });
}

/** «Pagar já» com o cartão guardado. Devolve `false` se a Reduniq não respondeu e ficou por confirmar. */
export async function payWithSavedCard(db: SupabaseClient, bookingId: string, amount: number) {
  const live = await readLivePlan(db, bookingId);
  const plan = live && await reconcileAutopay(db, live.id);
  const booking = await readBooking(db, bookingId);
  if (!plan || !booking || plan.status !== 'active' || plan.stop_requested_at || !plan.payment_token_id) throw new AutopayError('not_allowed');
  const baseCents = Math.round(amount * 100);
  const left = Math.round(Number(booking.total_amount) * 100) - paidCents(booking);
  if (!Number.isSafeInteger(baseCents) || baseCents <= 0 || baseCents > left) throw new AutopayError('invalid_amount');

  // Primeiro sai a cobrança marcada: nunca há duas em aberto ao mesmo tempo.
  const open = await readOpenCharge(db, plan.id);
  if (open) {
    if (open.state !== 'scheduled' || daysUntil(open.due_on) <= 0 || !await unschedule(db, open)) throw new AutopayError('busy');
  }
  const charge = await claimCharge(db, plan, 'now', baseCents, null, today());
  if (!charge?.card_token_id) {
    await syncBookingAutopay(db, bookingId);
    throw new AutopayError('busy');
  }

  const result = await reduniqClient.doPaymentToken({
    amountCents: gross(charge), orderRef: charge.order_ref, tokenId: charge.card_token_id, description: 'Prestacao da peregrinacao',
    languageCode: plan.locale === 'en' ? 'eng' : 'por',
  });
  const token = typeof result.data?.token === 'string' && result.data.token ? result.data.token : null;
  let refused = result.ok && String(result.data?.transaction?.status ?? '') === '3';
  let done = false;
  try {
    const proof = !refused && token ? await reduniqClient.getOrderStatus(token) : null;
    if (proof?.success && proof.status === 'success') {
      await settle(db, charge, proof, token!);
      done = true;
    }
    refused ||= Boolean(proof?.success && proof.status === 'failed' && proof.orderRef === charge.order_ref);
  } catch (problem) {
    console.error('[booking-autopay] pay now', charge.id, message(problem));
  }
  if (refused) await moveCharge(db, charge, { state: 'failed' });
  // Sem um sim nem um não, fica por confirmar. O cron procura pela referência; nunca se repete o pedido.
  else if (!done && await moveCharge(db, charge, { state: 'review' })) {
    await updatePlan(db, plan.id, { last_error: `now:${result.data?.result?.code ?? 'no_answer'}` });
  }
  await syncBookingAutopay(db, bookingId);
  if (refused) throw new AutopayError('declined');
  return done;
}

/* --------------------------------- o que se vê ------------------------------ */

/** O campo `autopay` da inscrição. `undefined` esconde tudo da página. */
export async function autopayView(db: SupabaseClient, booking: AutopayBooking) {
  try {
    const plan = await readLivePlan(db, booking.id);
    if (plan === undefined) return undefined;
    if (!plan || plan.status === 'pending') {
      return autopayEnabled(booking.id) && nextInstallment(booking, today()).kind === 'due' ? { status: 'available' as const } : undefined;
    }
    if (plan.stop_requested_at) return { status: 'stopping' as const };
    const charges = await db.from(CHARGES).select('*').eq('autopay_id', plan.id).neq('kind', 'checkout')
      .order('created_at', { ascending: false }).limit(20);
    if (charges.error) throw charges.error;
    const rows = charges.data as Charge[];
    const open = rows.find((charge) => OPEN.includes(charge.state));
    const failed = plan.status === 'past_due' ? rows.find((charge) => charge.state === 'failed' && charge.kind === 'scheduled') : undefined;
    const upcoming = bookingInstallments(booking);
    const marked = failed ?? (open?.kind === 'scheduled' ? open : undefined);
    const [following] = upcoming;
    return {
      status: failed ? 'failed' as const : 'active' as const,
      card: plan.card ?? { brand: null, suffix: null, expires: null },
      cardExpiresEarly: cardExpiresBefore(plan.card, upcoming.at(-1)?.date),
      /** Uma cobrança pedida agora que a Reduniq ainda não confirmou. */
      confirming: open?.kind === 'now',
      next: marked
        ? { date: failed ? marked.installment_on ?? marked.due_on : marked.due_on, amount: gross(marked) / 100 }
        : following
          ? { date: following.date, amount: calculatePilgrimageReduniqCharge(following.amountCents / 100).chargedAmount }
          : null,
    };
  } catch (problem) {
    // A inscrição tem de abrir sempre, mesmo que isto falhe.
    console.error('[booking-autopay] view', booking.id, message(problem));
    return undefined;
  }
}

/** Para o admin: os mesmos dados, com o histórico e o que está por rever. */
export async function adminAutopay(db: SupabaseClient, bookingIds: string[]) {
  const empty: Record<string, AdminAutopay> = {};
  if (!bookingIds.length) return empty;
  const { data, error } = await db.from(AUTOPAY).select('*').in('booking_id', bookingIds).neq('status', 'pending').order('created_at', { ascending: true });
  if (error) {
    if (!missingTable(error)) console.error('[booking-autopay] admin', message(error));
    return empty;
  }
  const plans = data as Plan[];
  if (!plans.length) return empty;
  const charges = await db.from(CHARGES).select('*').in('autopay_id', plans.map((plan) => plan.id)).neq('kind', 'checkout').order('created_at', { ascending: false });
  if (charges.error) return empty;
  return Object.fromEntries(plans.filter((plan) => plan.stop_reason !== 'checkout_failed').map((plan) => {
    const own = (charges.data as Charge[]).filter((charge) => charge.autopay_id === plan.id);
    const open = own.find((charge) => OPEN.includes(charge.state));
    return [plan.booking_id!, {
      status: plan.stop_requested_at && LIVE.includes(plan.status) ? 'stopping' : plan.status,
      card: plan.card,
      review: open?.state === 'review' || Boolean(plan.last_error?.match(/^(stop|unschedule|schedule):/)),
      next: open ? { date: open.due_on, amount: gross(open) / 100 } : null,
      failedOn: plan.failed_installment_on,
    } satisfies AdminAutopay];
  }));
}

export type AdminAutopay = {
  status: 'active' | 'past_due' | 'stopping' | 'stopped' | 'finished' | 'pending';
  card: Card | null; review: boolean; next: { date: string; amount: number } | null; failedOn: string | null;
};

/** Inscrições em que as prestações saem sozinhas: não precisam de lembretes. */
export async function bookingsOnAutopay(db: SupabaseClient) {
  const { data, error } = await db.from(AUTOPAY).select('booking_id').eq('status', 'active').is('stop_requested_at', null);
  if (error && !missingTable(error)) throw error;
  return new Set((data ?? []).map((row) => row.booking_id as string));
}
