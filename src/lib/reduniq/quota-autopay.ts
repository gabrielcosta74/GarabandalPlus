import type { SupabaseClient } from '@supabase/supabase-js';
import { createAdminNotification } from '../admin-notifications';
import { resolveCountryMeta } from '../country-utils';
import { sendQuotaAutopayEmail } from '../email';
import type { QuotaAutopayEmailKind } from '../email/types';
import { ensureNotificationRecord, markNotificationSent, type NotificationType } from '../email-notifications';
import { calculateNextQuotaDate } from '../membership-logic';
import { calculateMembershipReduniqCharge, getMembershipAmountServer } from '../membership-pricing';
import { isPaidStatus, isRevokedStatus } from '../membership-status';
import { handleMembershipSuccess } from '../payment-handlers';
import { REDUNIQ_SOLUTIONS } from '../payment-options';
import { createCheckoutSession, isWithinRenewWindow } from '../payments';
import { buildPilgrimageReduniqFeeNote } from '../pilgrimage-reduniq-fees';
import { addDays, chargeDay, chargeDayFrom, daysBetween, nextChargeAfterPaying, NOTICE_DAYS, renewalOpensOn } from '../quota-autopay-dates';
import type { QuotaAutopayView } from '../quota-autopay-view';
import { canAutoIssueReconciledFactPt, type ReconcileRow } from '../reduniq-reconcile';
import { reduniqClient } from './client';
import { findPaid, wasRefused } from './find-transaction';
import { billingQuote, verifiedCharge } from './rezar-plus';
import { accepted, cardExpiresBefore, cardLabel, cardUsedElsewhere, missingTable, stopAtGateway, wrongSchedule, type Card } from './saved-card';

/**
 * Renovação automática da quota anual, no cartão guardado na Reduniq.
 *
 * 1. A pessoa paga a quota na página da Reduniq, que guarda o cartão. Esse dinheiro segue
 *    o caminho normal da quota; aqui só se guarda o cartão.
 * 2. Durante o ano não há nada marcado. Quinze dias antes reserva-se e marca-se UMA
 *    cobrança na Reduniq, e a pessoa recebe um email com o dia e o valor.
 * 3. Confirmada, cria um pagamento normal da quota: recibo, data nova e fatura são os de sempre.
 * 4. Cartão recusado: desliga-se, avisa-se a pessoa e não se tenta outra vez.
 *
 * `reconcileQuotaAutopay` põe tudo no estado certo e pode correr as vezes que for preciso.
 * O desenho e os casos difíceis estão em docs/QUOTA_AUTOMATICA.md.
 */

const AUTOPAY = 'quota_autopay';
const CHARGES = 'quota_autopay_charges';
const LIVE = ['pending', 'active'];
const OPEN = ['creating', 'scheduled', 'review'];
/** Muda quando mudar o texto que a pessoa aceita ao ligar a renovação automática. */
export const QUOTA_CONSENT_VERSION = 'quota-annual-v1';
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
/** Dias à espera de uma cobrança que não aparece, antes de a dar como falhada. */
const LOST_AFTER_DAYS = 5;
/** Uma página de pagamento por pagar deixa de contar ao fim destes dias. */
const CHECKOUT_DAYS = 2;
/** Dias em que ainda se procura dinheiro de uma cobrança cancelada ou dada como falhada. */
const LATE_MONEY_DAYS = 3;

type Locale = 'pt' | 'en' | 'es';
type StopReason = 'member' | 'admin' | 'card_declined' | 'card_expired' | 'membership_ended' | 'lapsed' | 'no_card' | 'checkout_failed';

type Plan = {
  id: string; user_id: string | null; status: 'pending' | 'active' | 'stopped'; locale: Locale;
  payment_token_id: string | null; card: Card | null; retired_tokens: string[]; consented_at: string;
  stop_requested_at: string | null; stop_reason: StopReason | null; stopped_at: string | null; last_error: string | null; created_at: string;
};

type Charge = {
  id: string; autopay_id: string; kind: 'checkout' | 'renewal';
  state: 'creating' | 'pending' | 'scheduled' | 'review' | 'paid' | 'failed' | 'cancelled';
  order_ref: string; amount_cents: number; renews_from: string | null; due_on: string; card_token_id: string | null;
  checkout_token: string | null; gateway_id: string | null; payment_token: string | null; transaction_id: string | null;
  payment_id: string | null; paid_at: string | null; recorded_at: string | null; created_at: string;
};

type Member = {
  id: string; nome: string | null; email: string | null; country: string | null; nif: string | null; is_membro: boolean | null;
  estado_quota: string | null; proxima_quota: string | null; tipo_subscricao: string | null;
};

type Proof = Awaited<ReturnType<typeof reduniqClient.getOrderStatus>>;

/** Erro com um código que as rotas sabem explicar à pessoa. */
export class QuotaAutopayError extends Error {
  constructor(readonly code: 'unavailable' | 'busy' | 'not_allowed' | 'up_to_date') {
    super(code);
  }
}

const today = () => billingQuote().today;
const daysUntil = (date: string) => daysBetween(today(), date);
const age = (timestamp: string) => Date.now() - Date.parse(timestamp);
const message = (problem: unknown) => problem instanceof Error ? problem.message : String((problem as { message?: string })?.message ?? '');
const union = (a: string[], b: string[]) => [...new Set([...a, ...b])];
const isFounder = (member: Member) => (member.tipo_subscricao || '').toLowerCase().includes('fundador');
const endOf = (member: Member | null) => member?.proxima_quota?.slice(0, 10) ?? null;
/** O preço de hoje, com a taxa: é sempre calculado aqui, nunca vem do ecrã. */
const price = () => Math.round(calculateMembershipReduniqCharge(getMembershipAmountServer()).chargedAmount * 100);

/**
 * Quem pode ligar: toda a gente com `QUOTA_AUTOPAY_ENABLED=1`, ou só as contas em
 * `QUOTA_AUTOPAY_PILOT_USERS`. Quem já tem ligado continua sempre a funcionar.
 */
export const quotaAutopayEnabled = (userId: string) =>
  process.env.QUOTA_AUTOPAY_ENABLED === '1'
  || (process.env.QUOTA_AUTOPAY_PILOT_USERS ?? '').split(',').map((id) => id.trim()).includes(userId);

/* ------------------------------- base de dados ------------------------------ */

async function readPlan(db: SupabaseClient, id: string) {
  const { data, error } = await db.from(AUTOPAY).select('*').eq('id', id).maybeSingle<Plan>();
  if (error) throw error;
  return data;
}

/** `undefined` quando as tabelas ainda não existem. */
async function readLivePlan(db: SupabaseClient, userId: string) {
  const { data, error } = await db.from(AUTOPAY).select('*').eq('user_id', userId).in('status', LIVE).maybeSingle<Plan>();
  if (missingTable(error)) return undefined;
  if (error) throw error;
  return data;
}

async function readMember(db: SupabaseClient, id: string | null) {
  if (!id) return null;
  const { data, error } = await db.from('membros')
    .select('id, nome, email, country, nif, is_membro, estado_quota, proxima_quota, tipo_subscricao').eq('id', id).maybeSingle<Member>();
  if (error) throw error;
  return data;
}

async function readOpenCharge(db: SupabaseClient, planId: string) {
  const { data, error } = await db.from(CHARGES).select('*').eq('autopay_id', planId).eq('kind', 'renewal').in('state', OPEN).maybeSingle<Charge>();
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

/* ----------------------------------- avisos --------------------------------- */

async function notifyMember(db: SupabaseClient, plan: Plan, kind: QuotaAutopayEmailKind, ref: string, charge?: Charge | null) {
  try {
    const member = await readMember(db, plan.user_id);
    if (!member?.email) return;
    const record = await ensureNotificationRecord(db, {
      type: `quota_autopay_${kind}` as NotificationType, reference: ref, userId: member.id, email: member.email,
    });
    if (!record.shouldSend) return;
    const endsOn = endOf(member);
    const sent = await sendQuotaAutopayEmail({
      kind, toEmail: member.email, recipientName: member.nome, locale: plan.locale, cardSuffix: plan.card?.suffix ?? null,
      amount: (charge?.amount_cents ?? price()) / 100,
      chargeOn: charge?.due_on ?? (endsOn ? chargeDay(endsOn) : null),
      endsOn,
    });
    if (sent) await markNotificationSent(db, record.recordId);
  } catch (error) {
    // Um email falhado nunca pode desfazer nem repetir uma cobrança.
    console.error(`[quota-autopay] email ${kind} failed`, plan.id, message(error));
  }
}

async function notifyAdmin(db: SupabaseClient, title: string, plan: Plan, key: string, cents?: number) {
  const member = await readMember(db, plan.user_id).catch(() => null);
  await createAdminNotification(
    'member', title, `${member?.nome || 'Conta eliminada'}${cents ? ` · €${(cents / 100).toFixed(2)}` : ''}`,
    member ? `/admin/membros/${member.id}` : '/admin/membros', `quota-autopay-${key}`,
  );
}

/* --------------------------------- pagamentos ------------------------------- */

async function settle(db: SupabaseClient, charge: Charge, proof: Proof, token: string) {
  const payment = verifiedCharge(proof, charge.order_ref, charge.amount_cents);
  if (!payment) throw new Error('unmatched_payment');
  const { data, error } = await db.rpc('quota_autopay_record_charge', {
    p_charge_id: charge.id, p_transaction_id: payment.transactionId, p_payment_token: token,
  });
  if (error) throw error;
  if (data !== 'recorded' && data !== 'already') throw new Error('unmatched_payment');
  await recordPayment(db, charge.id);
  // Pedimos uma só cobrança. Encerrar a marcação já paga garante que a Reduniq nunca a repete.
  if (data === 'recorded' && charge.gateway_id) {
    await reduniqClient.disableRecurringPayment(charge.gateway_id)
      .catch((problem) => console.warn('[quota-autopay] close paid schedule', charge.id, message(problem)));
  }
}

/** Lança o pagamento na quota, pelo caminho de sempre. Se parar a meio, a reconciliação volta a chamar. */
async function recordPayment(db: SupabaseClient, chargeId: string) {
  const { data: charge, error } = await db.from(CHARGES).select('*').eq('id', chargeId).maybeSingle<Charge>();
  if (error) throw error;
  const plan = charge && await readPlan(db, charge.autopay_id);
  if (!charge || !plan || charge.state !== 'paid' || charge.recorded_at) return;
  const recorded = async (paymentId: string | null) => {
    const { error: linkError } = await db.from(CHARGES).update({ payment_id: paymentId, recorded_at: new Date().toISOString() }).eq('id', charge.id);
    if (linkError) throw linkError;
  };

  const member = await readMember(db, plan.user_id);
  if (!member) {
    // A conta foi eliminada: o dinheiro entrou e alguém tem de o devolver.
    await notifyAdmin(db, 'Quota cobrada depois de eliminada a conta: é preciso devolver', plan, `orphan-${charge.id}`, charge.amount_cents);
    return recorded(null);
  }

  const notes = [
    plan.locale === 'en' ? '[locale:en]' : '', buildPilgrimageReduniqFeeNote(getBase(charge.amount_cents)), 'Renovação automática',
  ].filter(Boolean).join(' ');
  // O número do pagamento é o da cobrança: repetir isto nunca cria um segundo.
  const { error: insertError } = await db.from('pagamentos_quotas').insert({
    id: charge.id, user_id: member.id, valor: charge.amount_cents / 100, metodo_pagamento: 'reduniq_card', estado: 'pendente',
    payment_intent_id: charge.payment_token || charge.order_ref, external_reference: charge.order_ref,
    data_pagamento: String(charge.paid_at ?? new Date().toISOString()).slice(0, 10), notes,
    factpt_review_required: !await canAutoIssueReconciledFactPt(db, { kind: 'quota' } as ReconcileRow),
  });
  if (insertError && insertError.code !== '23505') throw insertError;
  const payment = await db.from('pagamentos_quotas').select('id, estado').eq('id', charge.id).single<{ id: string; estado: string | null }>();
  if (payment.error) throw payment.error;

  if (!isPaidStatus(payment.data.estado)) {
    if (endOf(member) !== charge.renews_from) {
      await notifyAdmin(db, 'Quota paga duas vezes: é preciso devolver uma', plan, `double-${charge.id}`, charge.amount_cents);
    }
    if (!LIVE.includes(plan.status) || plan.stop_requested_at) {
      await notifyAdmin(db, 'Quota cobrada depois de desligada a renovação automática', plan, `after-stop-${charge.id}`, charge.amount_cents);
    }
  }
  if (isRevokedStatus(member.estado_quota)) {
    // Confirmar pelo caminho normal voltava a pôr a pessoa como membro. Só se regista o dinheiro.
    const { error: paidError } = await db.from('pagamentos_quotas').update({ estado: 'pago' }).eq('id', charge.id);
    if (paidError) throw paidError;
    await notifyAdmin(db, 'Quota cobrada a quem já não é membro: é preciso devolver', plan, `revoked-${charge.id}`, charge.amount_cents);
  } else {
    await handleMembershipSuccess({
      supabaseServer: db, amountCents: charge.amount_cents, currency: 'EUR', paymentReference: charge.payment_token || charge.order_ref,
      externalReference: charge.order_ref, method: 'reduniq', paymentDate: charge.paid_at ? new Date(charge.paid_at) : undefined,
      metadata: {
        type: 'membership', userId: member.id, locale: plan.locale === 'en' ? 'en' : 'pt',
        reduniqTransactionId: charge.transaction_id, reduniqSolution: String(REDUNIQ_SOLUTIONS.reduniq_card),
      },
    });
  }
  await recorded(payment.data.id);
}

/** O valor sem taxa. Se o preço mudou depois de marcada a cobrança, volta-se atrás pela percentagem. */
function getBase(totalCents: number) {
  const now = getMembershipAmountServer();
  if (price() === totalCents) return now;
  const { chargedAmount } = calculateMembershipReduniqCharge(now);
  return Math.round(totalCents * (now / chargedAmount)) / 100;
}

/* ------------------------------- guardar o cartão --------------------------- */

/** Abre a página da Reduniq que cobra a quota e guarda o cartão. O pagamento fica registado como qualquer outro. */
async function openCheckout(db: SupabaseClient, member: Member, locale: Locale, fromApp: boolean) {
  let plan = await readLivePlan(db, member.id);
  if (plan === undefined) throw new QuotaAutopayError('unavailable');
  if (plan?.stop_requested_at) throw new QuotaAutopayError('busy');

  const orderRef = `reduniq_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  const url = await createCheckoutSession({
    amount: getMembershipAmountServer(), type: 'membership', locale: locale === 'en' ? 'en' : 'pt', userId: member.id, provider: 'reduniq', orderRef, saveCard: true,
    paymentOptionId: 'reduniq_card', reduniqSolution: REDUNIQ_SOLUTIONS.reduniq_card, fromApp,
    donorName: member.nome || undefined, donorEmail: member.email || undefined,
    donorCountry: resolveCountryMeta(member.country || null)?.code, donorNif: member.nif || undefined,
  }).catch((problem) => {
    console.warn('[quota-autopay] checkout failed', message(problem));
    throw new QuotaAutopayError('unavailable');
  });
  if (!url?.startsWith('https://pagamentos.reduniq.pt/')) throw new QuotaAutopayError('unavailable');

  // A página só é entregue à pessoa depois de tudo isto estar guardado.
  const payment = await db.from('pagamentos_quotas').select('id, valor, payment_intent_id').eq('external_reference', orderRef)
    .single<{ id: string; valor: number | string; payment_intent_id: string }>();
  if (payment.error) throw payment.error;
  const consent = { consent_version: QUOTA_CONSENT_VERSION, consented_at: new Date().toISOString(), locale };
  if (!plan) {
    const created = await db.from(AUTOPAY).insert({ user_id: member.id, ...consent }).select('*').single<Plan>();
    if (created.error?.code === '23505') throw new QuotaAutopayError('busy');
    if (created.error) throw created.error;
    plan = created.data;
  } else if (plan.status === 'pending') {
    await updatePlan(db, plan.id, consent);
  }
  const { error } = await db.from(CHARGES).insert({
    autopay_id: plan.id, kind: 'checkout', state: 'pending', order_ref: orderRef, amount_cents: Math.round(Number(payment.data.valor) * 100),
    due_on: today(), checkout_token: payment.data.payment_intent_id, payment_id: payment.data.id,
  });
  if (error) throw error;
  return url;
}

/** O pagamento foi feito? Então o cartão novo passa a ser o da próxima renovação. */
async function checkCheckout(db: SupabaseClient, charge: Charge) {
  const proof = await reduniqClient.getOrderStatus(charge.checkout_token!);
  if (!(proof.success && proof.status === 'success')) {
    const failed = proof.success && proof.status === 'failed' && proof.orderRef === charge.order_ref;
    if (failed || age(charge.created_at) > CHECKOUT_DAYS * DAY) await moveCharge(db, charge, { state: 'failed' });
    return;
  }
  const verified = verifiedCharge(proof, charge.order_ref, charge.amount_cents);
  if (!verified) throw new Error('unmatched_payment');
  // Sem a quota lançada não se sabe a data da próxima: esperar pelo caminho normal.
  const payment = await db.from('pagamentos_quotas').select('id, estado').eq('external_reference', charge.order_ref).maybeSingle<{ id: string; estado: string }>();
  if (payment.error) throw payment.error;
  if (!payment.data || !isPaidStatus(payment.data.estado)) return;
  const plan = (await readPlan(db, charge.autopay_id))!;
  const member = await readMember(db, plan.user_id);
  const atLeast = calculateNextQuotaDate(new Date(charge.created_at)).toISOString().slice(0, 10);
  if (member && !isRevokedStatus(member.estado_quota) && (endOf(member) ?? '') < atLeast) return;
  const now = new Date().toISOString();
  // Primeiro guarda-se o cartão. Se isto parar a meio, repete-se sem estragar nada.
  await adoptCard(db, plan, charge, verified.card, cardLabel(proof.raw?.card), now);
  await moveCharge(db, charge, {
    state: 'paid', transaction_id: verified.transactionId, payment_token: charge.checkout_token, payment_id: payment.data.id,
    card_token_id: verified.card, paid_at: now, recorded_at: now,
  });
}

async function adoptCard(db: SupabaseClient, plan: Plan, charge: Charge, token: string | null, card: Card | null, now: string) {
  if (!token) {
    // Pagou, mas a Reduniq não guardou o cartão. O que já estava ligado continua como estava.
    if (plan.status === 'pending') await updatePlan(db, plan.id, { status: 'stopped', stop_reason: 'no_card', stopped_at: now });
    await notifyMember(db, plan, 'not_saved', charge.order_ref);
    return;
  }
  if (!LIVE.includes(plan.status) || plan.stop_requested_at) {
    // Pago numa página antiga, já com isto desligado: o cartão não fica connosco.
    await updatePlan(db, plan.id, { retired_tokens: union(plan.retired_tokens, [token]) });
    if (plan.stop_reason === 'checkout_failed') await notifyMember(db, plan, 'not_saved', charge.order_ref);
    return;
  }
  const old = plan.payment_token_id && plan.payment_token_id !== token ? [plan.payment_token_id] : [];
  const values = { status: 'active' as const, payment_token_id: token, card, last_error: null, retired_tokens: union(plan.retired_tokens, old) };
  await updatePlan(db, plan.id, values);
  await notifyMember(db, { ...plan, ...values }, 'started', `${plan.id}:${token}`);
}

/* ---------------------------- cobrança automática --------------------------- */

async function schedule(db: SupabaseClient, plan: Plan, endsOn: string, dueOn: string) {
  const claimed = await db.rpc('quota_autopay_claim_charge', {
    p_autopay_id: plan.id, p_renews_from: endsOn, p_amount_cents: price(), p_due_on: dueOn,
  });
  if (claimed.error) throw claimed.error;
  const charge = (claimed.data as Charge[] | null)?.[0];
  if (!charge?.card_token_id) return;

  const created = await reduniqClient.createRecurringPayment({
    amountCents: charge.amount_cents, orderRef: charge.order_ref, tokenId: charge.card_token_id, startDate: charge.due_on,
    description: 'Quota anual',
  });
  const id = String(created.data?.recurring?.id ?? '');
  if (!accepted(created) || !/^\d{1,20}$/.test(id)) {
    // O pedido pode ter chegado à Reduniq. Nunca repetir: fica por rever.
    await moveCharge(db, charge, { state: 'review' });
    await updatePlan(db, plan.id, { last_error: `schedule:${created.data?.result?.code ?? 'no_answer'}` });
    await notifyAdmin(db, 'Quota automática por rever: a cobrança não ficou confirmada', plan, `review-${charge.id}`, charge.amount_cents);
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
  if (wrongSchedule(details, { id, dueOn: charge.due_on, amountCents: charge.amount_cents })) {
    if (!await unschedule(db, scheduled)) await moveCharge(db, scheduled, { state: 'review' });
    await updatePlan(db, plan.id, { last_error: 'schedule:unexpected' });
    await notifyAdmin(db, 'Quota automática por rever: a Reduniq marcou outra data ou valor', plan, `unexpected-${plan.id}-${endsOn}`, charge.amount_cents);
    throw new Error('unexpected_schedule');
  }
}

const unschedule = async (db: SupabaseClient, charge: Charge) =>
  await stopAtGateway(charge) && await moveCharge(db, charge, { state: 'cancelled' });

async function failCharge(db: SupabaseClient, plan: Plan, charge: Charge) {
  if (!await moveCharge(db, charge, { state: 'failed' })) return;
  // Já pagou de outra forma ou já pediu para desligar: a recusa não lhe interessa.
  const member = await readMember(db, plan.user_id);
  if (plan.stop_requested_at || plan.status !== 'active' || !member || endOf(member) !== charge.renews_from) return;
  await requestStop(db, plan, 'card_declined');
  await notifyMember(db, plan, 'failed', charge.order_ref, charge);
  await notifyAdmin(db, 'Quota automática não cobrada', plan, `failed-${charge.id}`, charge.amount_cents);
}

async function checkCharge(db: SupabaseClient, plan: Plan, charge: Charge) {
  if (charge.state === 'creating') {
    if (age(charge.created_at) > 2 * MINUTE && await moveCharge(db, charge, { state: 'review' })) {
      await notifyAdmin(db, 'Quota automática por rever: não sabemos se a cobrança ficou marcada', plan, `review-${charge.id}`, charge.amount_cents);
    }
    return;
  }
  const late = -daysUntil(charge.due_on);
  if (late < 0) return;
  const paid = await findPaid(charge.order_ref);
  if (paid) return settle(db, charge, paid.proof, paid.token);
  // Dar um dia de folga à Reduniq antes de dizer a alguém que o cartão falhou.
  if (paid === undefined || late < 2) return;
  if (!charge.gateway_id) {
    if (late >= LOST_AFTER_DAYS) await failCharge(db, plan, charge);
    return;
  }
  const details = await reduniqClient.getRecurringPayment(charge.gateway_id);
  const status = accepted(details) ? String(details.data?.recurring?.status) : '';
  // «Concluída» tanto pode ser cobrada como recusada. Sem ver a recusa, nunca dizer à pessoa que falhou.
  if (status === '3' && !await wasRefused(charge.order_ref)) {
    await notifyAdmin(db, 'Quota automática por confirmar: a Reduniq deu-a como concluída, mas não encontramos o pagamento', plan, `unknown-${charge.id}`, charge.amount_cents);
    return;
  }
  if (status === '2' || status === '3' || (late >= LOST_AFTER_DAYS && await stopAtGateway(charge))) await failCharge(db, plan, charge);
}

const lateMoney = (db: SupabaseClient) => db.from(CHARGES).select('*').eq('kind', 'renewal').in('state', ['cancelled', 'failed'])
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
    if (open.state !== 'creating') await notifyAdmin(db, 'Renovação automática por desligar: a Reduniq ainda não confirmou', plan, `stop-waiting-${plan.id}`, open.amount_cents);
    return;
  }
  const { data, error } = await db.from(AUTOPAY).update({
    status: 'stopped', stopped_at: new Date().toISOString(), last_error: null, payment_token_id: null,
    retired_tokens: union(plan.retired_tokens, plan.payment_token_id ? [plan.payment_token_id] : []),
  }).eq('id', plan.id).in('status', LIVE).select('id');
  if (error) throw error;
  // Quem nunca chegou a guardar um cartão não tem nada para saber.
  if (!data?.length || plan.status === 'pending') return;
  // O cartão recusado já teve o seu email, e a quem deixou de ser membro não se fala da quota.
  if (plan.stop_reason === 'card_expired') await notifyMember(db, plan, 'expired', plan.id);
  else if (['member', 'admin', 'lapsed'].includes(plan.stop_reason ?? '')) await notifyMember(db, plan, 'stopped', plan.id);
  if (plan.stop_reason === 'lapsed') await notifyAdmin(db, 'Quota automática não cobrada a tempo', plan, `lapsed-${plan.id}`);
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
    if (await cardUsedElsewhere(db, token, planId)) continue;
    const result = await reduniqClient.disablePaymentToken(token);
    if (accepted(result)) continue;
    // Uma recusa clara não muda por insistir; sem resposta, tenta-se outra vez.
    if (result.ok && result.data?.result?.code) await notifyAdmin(db, `Confirmar na Reduniq que o cartão guardado n.º ${token} foi apagado`, plan, `card-${token}`);
    else left.push(token);
  }
  if (left.length !== plan.retired_tokens.length) await updatePlan(db, planId, { retired_tokens: left });
}

/* -------------------------------- reconciliação ----------------------------- */

export async function reconcileQuotaAutopay(db: SupabaseClient, id: string): Promise<Plan | null> {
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

  // 2. O que falta agora.
  let plan = (await readPlan(db, id))!;
  if (LIVE.includes(plan.status)) {
    const member = await readMember(db, plan.user_id);
    if (!member || isRevokedStatus(member.estado_quota) || isFounder(member)) plan = await requestStop(db, plan, 'membership_ended');
    else if (plan.status === 'pending') { if (!plan.stop_requested_at) await closeUnpaidCheckout(db, plan); }
    else if (!plan.stop_requested_at) plan = await keepOneCharge(db, plan, endOf(member));
    if (plan.stop_requested_at && LIVE.includes(plan.status)) await finishStop(db, plan);
  }
  await deleteRetiredCards(db, id);
  return readPlan(db, id);
}

/** Uma só cobrança marcada, e a certa: para a quota que acaba em `endsOn`, no cartão atual. */
async function keepOneCharge(db: SupabaseClient, plan: Plan, endsOn: string | null): Promise<Plan> {
  let current = await readOpenCharge(db, plan.id);
  const right = (charge: Charge) => charge.renews_from === endsOn && charge.card_token_id === plan.payment_token_id;
  if (current?.state === 'scheduled' && !right(current)) {
    // Pagou de outra forma ou trocou de cartão.
    if (await unschedule(db, current)) current = null;
    else {
      await updatePlan(db, plan.id, { last_error: 'unschedule:waiting' });
      await notifyAdmin(db, 'Quota automática por rever: a cobrança marcada já não é precisa e não foi possível cancelá-la', plan, `outdated-${current.id}`, current.amount_cents);
    }
  }
  if (!current && endsOn && daysUntil(chargeDay(endsOn)) <= NOTICE_DAYS) {
    const dueOn = chargeDayFrom(endsOn, today());
    if (!dueOn) return requestStop(db, plan, 'lapsed');
    if (cardExpiresBefore(plan.card, dueOn)) return requestStop(db, plan, 'card_expired');
    await schedule(db, plan, endsOn, dueOn);
    current = await readOpenCharge(db, plan.id);
  }
  if (current?.state === 'scheduled' && right(current) && daysUntil(current.due_on) >= 0) {
    await notifyMember(db, plan, 'notice', current.order_ref, current);
  }
  // Um pedido para desligar a meio da marcação também é apanhado.
  return (await readPlan(db, plan.id))!;
}

async function closeUnpaidCheckout(db: SupabaseClient, plan: Plan) {
  const pending = await db.from(CHARGES).select('id').eq('autopay_id', plan.id).eq('kind', 'checkout').eq('state', 'pending').limit(1);
  if (pending.error) throw pending.error;
  if (pending.data.length || age(plan.created_at) < 5 * MINUTE) return;
  const { error } = await db.from(AUTOPAY).update({ status: 'stopped', stop_reason: 'checkout_failed', stopped_at: new Date().toISOString() })
    .eq('id', plan.id).eq('status', 'pending');
  if (error) throw error;
}

/**
 * Chamar sempre que uma quota é paga, seja como for.
 * Nunca falha nem atrasa quem chama por causa disto: o cron volta a passar.
 */
export async function syncQuotaAutopay(db: SupabaseClient, userId: string | null | undefined) {
  if (!userId) return;
  try {
    const plan = await readLivePlan(db, userId);
    if (plan) await reconcileQuotaAutopay(db, plan.id);
  } catch (problem) {
    console.error('[quota-autopay] sync', userId, message(problem));
  }
}

export async function reconcileQuotaAutopayBatch(db: SupabaseClient, limit = 60) {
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
        const plan = await reconcileQuotaAutopay(db, id);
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

/* ------------------------------ ações da pessoa ----------------------------- */

async function payingMember(db: SupabaseClient, userId: string) {
  const member = await readMember(db, userId);
  if (!member || isRevokedStatus(member.estado_quota) || isFounder(member)) throw new QuotaAutopayError('not_allowed');
  if (member.is_membro && isPaidStatus(member.estado_quota) && !isWithinRenewWindow(member.proxima_quota)) throw new QuotaAutopayError('up_to_date');
  return member;
}

/** Pagar a quota agora e deixar as próximas no mesmo cartão. Devolve a página da Reduniq. */
export async function startQuotaAutopay(db: SupabaseClient, userId: string, locale: Locale, fromApp = false) {
  if (!quotaAutopayEnabled(userId)) throw new QuotaAutopayError('not_allowed');
  const live = await readLivePlan(db, userId);
  const plan = live && await reconcileQuotaAutopay(db, live.id);
  if (plan?.status === 'active') throw new QuotaAutopayError('busy');
  return openCheckout(db, await payingMember(db, userId), locale, fromApp);
}

/** Guardar outro cartão obriga a pagar com ele: paga-se já a próxima quota. */
export async function changeQuotaCard(db: SupabaseClient, userId: string, locale: Locale) {
  const live = await readLivePlan(db, userId);
  const plan = live && await reconcileQuotaAutopay(db, live.id);
  if (!plan || plan.status !== 'active' || plan.stop_requested_at) throw new QuotaAutopayError('not_allowed');
  const open = await readOpenCharge(db, plan.id);
  // No dia da cobrança, ou com uma por confirmar, pagar outra vez podia sair a dobrar.
  if (open && (open.state !== 'scheduled' || daysUntil(open.due_on) <= 0)) throw new QuotaAutopayError('busy');
  return openCheckout(db, await payingMember(db, userId), locale, false);
}

/** Desliga. Devolve `false` enquanto a Reduniq não confirmar. */
export async function stopQuotaAutopay(db: SupabaseClient, userId: string, reason: 'member' | 'admin') {
  const plan = await readLivePlan(db, userId);
  if (!plan) return true;
  await requestStop(db, plan, reason);
  // O pedido já está guardado: se a Reduniq falhar agora, o cron insiste.
  const after = await reconcileQuotaAutopay(db, plan.id).catch((problem) => {
    console.error('[quota-autopay] stop pending', plan.id, message(problem));
    return null;
  });
  return Boolean(after && !LIVE.includes(after.status));
}

/* ----------------------------------- leitura -------------------------------- */

/** O que os ecrãs mostram. `null`: esta conta não tem nem pode ligar a renovação automática. */
export async function quotaAutopayView(db: SupabaseClient, userId: string): Promise<QuotaAutopayView | null> {
  const plans = await db.from(AUTOPAY).select('*').eq('user_id', userId).order('created_at', { ascending: false }).limit(5);
  if (missingTable(plans.error)) return null;
  if (plans.error) throw plans.error;
  const rows = plans.data as Plan[];
  const live = rows.find((row) => LIVE.includes(row.status));
  const member = await readMember(db, userId);
  const endsOn = endOf(member);

  if (live?.status === 'active' && member) {
    if (live.stop_requested_at) return { status: 'stopping' };
    const open = await readOpenCharge(db, live.id);
    const charge = open?.renews_from === endsOn ? open : null;
    const dueOn = charge?.due_on ?? (endsOn ? chargeDay(endsOn) : null);
    const opensOn = endsOn ? renewalOpensOn(endsOn) : null;
    return {
      status: 'active', card: live.card, chargeOn: dueOn, amountCents: charge?.amount_cents ?? price(),
      // A partir do dia da cobrança só resta esperar pela resposta do banco.
      confirming: Boolean(charge && (charge.state !== 'scheduled' || daysUntil(charge.due_on) <= 0)),
      cardExpiresEarly: Boolean(dueOn && cardExpiresBefore(live.card, dueOn)),
      changeFrom: opensOn && opensOn > today() ? opensOn : null,
    };
  }
  if (!quotaAutopayEnabled(userId)) return null;
  // O cartão falhou e a quota continua por pagar: dizer porquê, até a pessoa a pagar.
  const last = rows[0];
  const failed = last?.status === 'stopped' && (last.stop_reason === 'card_declined' || last.stop_reason === 'card_expired')
    && endsOn && last.stopped_at && daysBetween(last.stopped_at.slice(0, 10), endsOn) <= NOTICE_DAYS + 16 ? last.stop_reason : null;
  return { status: 'available', problem: failed };
}

/** O mesmo estado, com os nomes que a app já conhece. `null`: a app não mostra nada sobre isto. */
export async function mobileQuotaAutopay(db: SupabaseClient, userId: string) {
  const view = await quotaAutopayView(db, userId);
  if (!view) return null;
  if (view.status === 'active') {
    return {
      state: view.confirming ? 'processing' as const : 'scheduled' as const, version: QUOTA_CONSENT_VERSION,
      dueOn: view.chargeOn, amountCents: view.amountCents, canCancel: !view.confirming,
    };
  }
  const dueOn = nextChargeAfterPaying(await readMember(db, userId));
  return { state: view.status === 'stopping' ? 'processing' as const : 'off' as const, version: QUOTA_CONSENT_VERSION, dueOn, amountCents: price(), canCancel: false };
}

/** Para a ficha do membro no admin. */
export async function quotaAutopayForAdmin(db: SupabaseClient, userId: string) {
  const { data, error } = await db.from(AUTOPAY).select('status, card, stop_requested_at, stop_reason, stopped_at, consented_at')
    .eq('user_id', userId).neq('status', 'pending').order('created_at', { ascending: false }).limit(1).maybeSingle<Plan>();
  if (missingTable(error)) return null;
  if (error) throw error;
  if (!data) return null;
  const endsOn = endOf(await readMember(db, userId));
  return {
    status: data.status === 'active' && data.stop_requested_at ? 'stopping' as const : data.status as 'active' | 'stopped',
    card: data.card, since: data.consented_at, stoppedAt: data.stopped_at, stopReason: data.stop_reason,
    chargeOn: data.status === 'active' && endsOn ? chargeDay(endsOn) : null, amountCents: price(),
  };
}

/** Quem não precisa de lembretes para renovar. Sem certeza, devolve vazio e os lembretes saem. */
export async function membersOnAutopay(db: SupabaseClient) {
  try {
    const { data, error } = await db.from(AUTOPAY).select('user_id').eq('status', 'active').is('stop_requested_at', null);
    if (error && !missingTable(error)) throw error;
    return new Set((data ?? []).map((row) => row.user_id as string));
  } catch (problem) {
    console.error('[quota-autopay] members', message(problem));
    return new Set<string>();
  }
}
