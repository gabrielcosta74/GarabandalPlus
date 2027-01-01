import type { AppDonationAttribution } from './app-donation-attribution';
import Stripe from 'stripe';
import { supabaseServer } from './supabase';
import { getAppUrl } from './config';
import { hasPaidCurrentFee, RENEWAL_NOTE } from './membership-logic';
import { isPaidStatus, normalizeQuotaStatus } from './membership-status';
import { reduniqClient } from './reduniq/client';
import { resolveCountryMeta } from './country-utils';
import {
  isValidDonationEmail,
} from './donation-fiscal';
import {
  fiscalBillingErrorMessage,
  fiscalBillingMissingFields,
  normalizeFiscalBilling,
} from './fiscal-billing';
import { calculateMembershipReduniqCharge, getMembershipAmountServer } from './membership-pricing';
import { buildPilgrimageReduniqFeeNote } from './pilgrimage-reduniq-fees';
import { type AppLocale, withLocalePrefix } from './locale-routing';

const stripeSecretKey = process.env.STRIPE_SECRET_KEY;
const siteUrl = getAppUrl();
const MEMBERSHIP_RENEW_START_MONTH = 11; // December (0-based)
const MEMBERSHIP_RENEW_START_DAY = 1;

if (!stripeSecretKey) {
  console.warn('⚠️ STRIPE_SECRET_KEY não definido. A criação de checkout falhará.');
}

export const stripe = stripeSecretKey
  ? new Stripe(stripeSecretKey)
  : null;

export type CheckoutPayload = {
  amount: number;
  type: 'donation' | 'membership';
  locale?: AppLocale;
  userId?: string;
  provider?: 'stripe' | 'reduniq';
  orderRef?: string;
  reduniqSolution?: number;
  reduniqAction?: 100 | 101;
  paymentOptionId?: string;
  donorName?: string;
  donorEmail?: string;
  donorAddress?: string;
  donorCity?: string;
  donorZip?: string;
  donorCountry?: string;
  donorNif?: string | null;
  donorMessage?: string | null;
  receiptRequired?: boolean;
  /** Pedido da app que levou a este donativo (ver app-donation-attribution.ts). */
  appAttribution?: AppDonationAttribution | null;
  /** Opened from the mobile app: the return page leads back to it. */
  fromApp?: boolean;
  /** Guarda o cartão na Reduniq para as próximas cobranças (ver reduniq/quota-autopay.ts). */
  saveCard?: boolean;
};

type MemberSnapshot = {
  id: string;
  is_membro?: boolean;
  estado_quota?: string | null;
  proxima_quota?: string | null;
  tipo_subscricao?: string | null;
};

const isFounder = (member?: MemberSnapshot | null) => {
  const tipo = (member?.tipo_subscricao || '').toLowerCase();
  return tipo.includes('fundador');
};

export const isWithinRenewWindow = (proximaQuota?: string | null) => {
  if (!proximaQuota) return true; // sem data, deixamos pagar
  const quotaDate = new Date(proximaQuota);
  if (Number.isNaN(quotaDate.getTime())) return true;
  const windowStart = new Date(Date.UTC(quotaDate.getUTCFullYear() - 1, MEMBERSHIP_RENEW_START_MONTH, MEMBERSHIP_RENEW_START_DAY));
  const today = new Date();
  const todayUtc = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  return todayUtc >= windowStart.getTime();
};

async function ensureCanPayMembership(userId: string) {
  if (!supabaseServer) return null;
  const { data: member, error } = await supabaseServer
    .from('membros')
    .select('id, is_membro, estado_quota, proxima_quota, tipo_subscricao')
    .eq('id', userId)
    .maybeSingle();

  if (error) {
    console.warn('Não foi possível validar membro antes de criar checkout:', error);
    return null;
  }

  if (!member) {
    return null; // sem registo, permitimos (novo membro)
  }

  if (isFounder(member)) {
    throw new Error('Membros fundadores não precisam de pagar quota.');
  }

  const isPaid = isPaidStatus(member.estado_quota);
  const proximaQuota = member.proxima_quota;
  const renewWindow = isWithinRenewWindow(proximaQuota);
  const isPaidAndOutsideWindow = member.is_membro && isPaid && proximaQuota && !renewWindow;

  if (isPaidAndOutsideWindow) {
    throw new Error('A quota atual ainda está em dia. Volta quando estiver perto do prazo de renovação.');
  }

  return member;
}

export async function createCheckoutSession({
  amount,
  type,
  locale = 'pt',
  userId,
  provider = 'stripe',
  orderRef: orderRefOverride,
  reduniqSolution,
  reduniqAction,
  paymentOptionId,
  donorName,
  donorEmail,
  donorAddress,
  donorCity,
  donorZip,
  donorCountry,
  donorNif,
  donorMessage,
  receiptRequired = false,
  appAttribution = null,
  fromApp = false,
  saveCard = false,
}: CheckoutPayload) {
  if (provider === 'stripe' && !stripe) throw new Error('Stripe não configurado.');
  if (!Number.isFinite(amount) || amount <= 0) throw new Error('Valor inválido.');
  if (type === 'donation' && amount < 1) throw new Error('Valor inválido.');

  let isRenewal = false;
  let membershipNotes = locale === 'en' ? '[locale:en]' : '';
  if (type === 'membership') {
    if (!userId) {
      throw new Error('userId é obrigatório para quota.');
    }
    const member = await ensureCanPayMembership(userId);
    isRenewal = Boolean(member?.is_membro) || normalizeQuotaStatus(member?.estado_quota) === 'expirado';
    if (hasPaidCurrentFee(member)) membershipNotes = `${membershipNotes} ${RENEWAL_NOTE}`.trim();
  }

  const membershipAmount = getMembershipAmountServer();
  // The processing fee is added here, on the server, whatever amount the page or the app sent.
  const membershipCharge = provider === 'reduniq'
    ? calculateMembershipReduniqCharge(membershipAmount).chargedAmount
    : membershipAmount;
  const normalizedAmount = type === 'membership' ? membershipCharge : amount;
  if (type === 'membership' && provider === 'reduniq') {
    membershipNotes = `${membershipNotes} ${buildPilgrimageReduniqFeeNote(membershipAmount)}`.trim();
  }

  // Prep Common Data
  let donorNameValue = donorName?.trim().slice(0, 200) || '';
  let donorEmailValue = donorEmail?.trim().slice(0, 200) || '';
  let donorAddressValue = donorAddress?.trim().slice(0, 200) || '';
  let donorCityValue = donorCity?.trim().slice(0, 100) || '';
  let donorZipValue = donorZip?.trim().slice(0, 40) || '';
  const donorCountryMeta = resolveCountryMeta(donorCountry || null);
  let donorCountryValue = donorCountryMeta?.code || donorCountry?.trim().slice(0, 2).toUpperCase() || '';
  let donorNifValue = donorNif ? donorNif.replace(/\D/g, '').slice(0, 20) : '';
  if (type === 'donation') {
    if (provider !== 'reduniq') {
      throw new Error('As doações online usam exclusivamente a Reduniq.');
    }
    if (!donorNameValue || !isValidDonationEmail(donorEmailValue)) {
      throw new Error('Nome e email são obrigatórios.');
    }
    const billing = normalizeFiscalBilling({
      name: donorNameValue,
      email: donorEmailValue,
      address: donorAddressValue,
      city: donorCityValue,
      postalCode: donorZipValue,
      country: donorCountryValue,
      taxIdRequested: receiptRequired,
      nif: donorNifValue,
    });
    const missingBillingFields = fiscalBillingMissingFields(billing);
    if (missingBillingFields.length > 0) {
      throw new Error(fiscalBillingErrorMessage(missingBillingFields));
    }
    donorNameValue = billing.name;
    donorEmailValue = billing.email;
    donorAddressValue = billing.address;
    donorCityValue = billing.city;
    donorZipValue = billing.postalCode;
    donorCountryValue = billing.country;
    donorNifValue = billing.nif || '';
    receiptRequired = billing.taxIdRequested;
  }
  const reduniqMethodHint =
    paymentOptionId === 'reduniq_mbway'
      ? 'mbway'
      : paymentOptionId === 'reduniq_multibanco'
        ? 'multibanco'
        : paymentOptionId === 'reduniq_pix'
          ? 'pix'
          : 'card';

  // REDUNIQ LOGIC
  if (provider === 'reduniq') {
    const orderRef = orderRefOverride || `reduniq_${Date.now()}_${Math.random().toString(36).substring(7)}`;
    const safeSiteUrl = siteUrl.replace(/\/$/, '');
    const thankYouPath = withLocalePrefix('/thank-you', locale);
    const returnFlags = `${isRenewal ? '&renewal=1' : ''}${fromApp ? '&source=app' : ''}`;
    const successUrl = `${safeSiteUrl}${thankYouPath}?type=${type}&amount=${normalizedAmount}&provider=reduniq&orderRef=${orderRef}&status=success${returnFlags}`;
    const errorUrl = `${safeSiteUrl}${thankYouPath}?type=${type}&amount=${normalizedAmount}&provider=reduniq&orderRef=${orderRef}&status=failed&canceled=true${returnFlags}`;
    const languageCode = locale === 'en' ? 'eng' : 'por';

    const attemptInit = async (solution?: number) => await reduniqClient.initiatePayment({
      amount: normalizedAmount,
      orderRef,
      customerName: donorNameValue,
      customerEmail: donorEmailValue,
      returnUrlOk: successUrl,
      returnUrlError: errorUrl,
      notificationUrl: `${safeSiteUrl}/api/webhooks/reduniq`,
      description: type === 'membership' ? 'Quota anual' : 'Doação',
      solution,
      languageCode,
      action: reduniqAction,
      tokenizeCard: saveCard || undefined,
    });

    // Initiate Reduniq Payment
    let initResult = await attemptInit(reduniqSolution);
    // Com cartão guardado nunca se abre a lista geral: ali podia pagar-se com um método que não fica guardado.
    if (!initResult.success && reduniqSolution && !saveCard) {
      const msg = (initResult.error || '').toLowerCase();
      const code = (initResult.resultCode || '').toLowerCase();
      const looksLikeInvalidSolution =
        msg.includes('invalid payment solution') ||
        msg.includes('invalid parameter') && msg.includes('payment.solution') ||
        code.startsWith('003');

      if (looksLikeInvalidSolution) {
        console.warn(`[Reduniq] Solution ${reduniqSolution} rejected; retrying without forcing solution.`);
        initResult = await attemptInit(undefined);
      }
    }

    if (!initResult.success || !initResult.url) {
      throw new Error(initResult.error || 'Falha ao iniciar pagamento Reduniq.');
    }

    // Record in DB
    if (!supabaseServer) {
      throw new Error('Não foi possível preparar o registo do pagamento.');
    }
    if (type === 'donation') {
      const { error: donationError } = await supabaseServer.from('donations').insert({
            user_id: userId ?? null,
            amount_cents: Math.round(normalizedAmount * 100),
            currency: 'EUR',
            // donations.method is an enum (e.g. stripe_card, bank_transfer, pix).
            // Reduniq in our system is also a card checkout, so we persist it as stripe_card
            // and keep the provider in metadata for traceability.
            method: 'stripe_card',
            status: 'pending',
            payment_intent_id: initResult.token || initResult.transactionId || orderRef,
            external_reference: orderRef,
            description: 'Doação - Associação do Apostolado de Garabandal',
            receipt_required: !!receiptRequired,
            donor_name: donorNameValue || null,
            donor_email: donorEmailValue || null,
            donor_address: donorAddressValue || null,
            donor_city: donorCityValue || null,
            donor_zip: donorZipValue || null,
            donor_country: donorCountryValue || null,
            donor_nif: donorNifValue || null,
            metadata: {
              provider: 'reduniq',
              locale,
              reduniq_method: reduniqMethodHint,
              payment_option_id: paymentOptionId || null,
              forcedSolution: reduniqSolution || null,
              action: reduniqAction || 101,
              donorAddress: donorAddressValue || null,
              donorCity: donorCityValue || null,
              donorZip: donorZipValue || null,
              donorCountry: donorCountryValue || null,
              donorNif: donorNifValue || null,
              donorName: donorNameValue || null,
              donorEmail: donorEmailValue || null,
              receiptRequired: !!receiptRequired,
              taxIdRequested: !!receiptRequired,
              ...(appAttribution ? { app: appAttribution } : {}),
            },
      });
      if (donationError) throw donationError;
    } else {
      const { error: membershipError } = await supabaseServer.from('pagamentos_quotas').insert({
            user_id: userId ?? null,
            valor: normalizedAmount,
            metodo_pagamento: paymentOptionId || 'reduniq_card',
            estado: 'pendente',
            payment_intent_id: initResult.token || initResult.transactionId || orderRef,
            external_reference: orderRef,
            data_pagamento: new Date().toISOString().slice(0, 10),
            notes: membershipNotes || null,
      });
      if (membershipError) throw membershipError;
    }

    return initResult.url;
  }

  // STRIPE LOGIC (Default)
  const lineItemName = type === 'membership' ? 'Quota anual' : 'Donativo';
  const priceLabel = type === 'membership' ? 'Quota Apostolado' : 'Doação Apostolado';

  const safeSiteUrl = siteUrl.replace(/\/$/, '');
  const thankYouPath = withLocalePrefix('/thank-you', locale);
  const donationsPath = withLocalePrefix('/donations', locale);
  const successUrl = `${safeSiteUrl}${thankYouPath}?type=${type}&amount=${normalizedAmount}&provider=stripe`;
  const cancelUrl =
    type === 'donation'
      ? `${safeSiteUrl}${donationsPath}?canceled=true`
      : `${safeSiteUrl}${thankYouPath}?type=${type}&amount=${normalizedAmount}&provider=stripe&status=failed&canceled=true`;

  const session = await stripe!.checkout.sessions.create({
    mode: 'payment',
    payment_method_types: ['card'],
    success_url: successUrl,
    cancel_url: cancelUrl,
    ...(donorEmailValue ? { customer_email: donorEmailValue } : {}),
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: 'eur',
          unit_amount: Math.round(normalizedAmount * 100),
          product_data: { name: priceLabel, description: lineItemName },
        },
      },
    ],
    metadata: {
      type,
      userId: userId || '',
      donorName: donorNameValue,
      donorEmail: donorEmailValue,
      donorAddress: donorAddressValue,
      donorCity: donorCityValue,
      donorZip: donorZipValue,
      donorCountry: donorCountryValue,
      donorNif: donorNifValue,
      donorMessage: donorMessage?.trim().slice(0, 500) || '',
      receiptRequired: receiptRequired ? 'true' : 'false',
      paymentOptionId: paymentOptionId || '',
      locale,
    },
  });

  // Guarda um registo preliminar (opcional)
  if (supabaseServer) {
    try {
      if (type === 'donation') {
        await supabaseServer.from('donations').insert({
          user_id: userId ?? null,
          amount_cents: Math.round(normalizedAmount * 100),
          currency: 'EUR',
          method: 'stripe_card',
          status: 'pending',
          payment_intent_id: session.payment_intent,
          external_reference: session.id,
          description: 'Doação (checkout)',
          metadata: {
            provider: 'stripe',
            locale,
            payment_option_id: paymentOptionId || null,
            donorAddress: donorAddressValue || null,
            donorCity: donorCityValue || null,
            donorZip: donorZipValue || null,
            donorCountry: donorCountryValue || null,
            donorNif: donorNifValue || null,
            donorName: donorNameValue || null,
            donorEmail: donorEmailValue || null,
            receiptRequired: !!receiptRequired,
            taxIdRequested: !!receiptRequired,
          },
          receipt_required: !!receiptRequired,
          donor_name: donorNameValue || null,
          donor_email: donorEmailValue || null,
          donor_address: donorAddressValue || null,
          donor_city: donorCityValue || null,
          donor_zip: donorZipValue || null,
          donor_country: donorCountryValue || null,
          donor_nif: donorNifValue || null,
        });
      } else {
        await supabaseServer.from('pagamentos_quotas').insert({
          user_id: userId ?? null,
          valor: normalizedAmount,
          metodo_pagamento: 'stripe_checkout',
          estado: 'pendente',
          payment_intent_id: session.payment_intent,
          external_reference: session.id,
          data_pagamento: new Date().toISOString().slice(0, 10),
          notes: membershipNotes || null,
        });
      }
    } catch (err) {
      console.warn('Não foi possível registar pagamento preliminar no Supabase:', err);
    }
  }

  return session.url;
}
