import { z } from 'zod';
import { mobileQuotaAutopay, QUOTA_CONSENT_VERSION, QuotaAutopayError, startQuotaAutopay, stopQuotaAutopay } from '../../../../lib/reduniq/quota-autopay';
import { resolveCountryMeta } from '../../../../lib/country-utils';
import { calculateMembershipReduniqCharge, getMembershipAmountServer } from '../../../../lib/membership-pricing';
import { isPaidStatus, isRevokedStatus } from '../../../../lib/membership-status';
import { createCheckoutSession, isWithinRenewWindow } from '../../../../lib/payments';
import { isQuotaCheckoutEnabled, parseMobilePlatform } from '../../../../lib/quota-checkout-platforms';
import { checkRateLimit } from '../../../../lib/rate-limit';
import { supabaseServer } from '../../../../lib/supabase';
import {
  authenticateMobileUser,
  authenticateOptionalMobileUser,
  getMobileLocale,
  mobileError,
  mobileSuccess,
  privateCacheHeaders,
} from '../_lib/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const platformOf = (request: Request) =>
  parseMobilePlatform(new URL(request.url).searchParams.get('platform'));

/** Same terminal solutions as the website's donations flow. */
const SOLUTIONS = {
  reduniq_card: 117,
  reduniq_mbway: 110,
  reduniq_multibanco: 111,
  reduniq_pix: 116,
} as const;

/** What the member saw on the screen. The amount is only compared, never charged from here. */
const selectionSchema = z.object({
  method: z.enum(['reduniq_card', 'reduniq_mbway', 'reduniq_multibanco', 'reduniq_pix']),
  amountCents: z.number().int().positive(),
  /** Renovar sozinha todos os anos: o texto e a data que a pessoa aceitou. Só com cartão. */
  annual: z.object({ version: z.literal(QUOTA_CONSENT_VERSION), dueOn: z.string() }).strict().optional(),
}).strict();

/** Whether the app may show the button on this store, and the amount to write on it: the total, processing fee included. */
export async function GET(request: Request) {
  const available = Boolean(supabaseServer) && isQuotaCheckoutEnabled(platformOf(request));
  const charge = calculateMembershipReduniqCharge(getMembershipAmountServer());
  // Com sessão, e só se esta conta puder ter a renovação automática, diz também o estado dela.
  const identity = supabaseServer ? (await authenticateOptionalMobileUser(request)).identity : null;
  const annual = identity ? await mobileQuotaAutopay(supabaseServer!, identity.userId).catch((cause) => {
    console.error('[mobile/quota-checkout] annual', cause);
    return null;
  }) : null;
  return mobileSuccess(
    {
      available, amount: charge.chargedAmount, baseAmount: charge.baseAmount, feeAmount: charge.feeAmount, currency: 'EUR',
      ...(annual ? { annual } : {}),
    },
    { headers: privateCacheHeaders },
  );
}

/**
 * Starts the annual fee payment and returns the Reduniq page. The member is always the
 * owner of the session, never an id sent by the app, and the website's rules apply.
 */
export async function POST(request: Request) {
  if (!isQuotaCheckoutEnabled(platformOf(request))) {
    return mobileError(503, 'not_configured', 'O pagamento da quota ainda não está disponível na app.');
  }
  const auth = await authenticateMobileUser(request);
  if (auth.error) return auth.error;
  if (!supabaseServer) return mobileError(503, 'not_configured', 'Serviço temporariamente indisponível.');

  const { baseAmount: amount, chargedAmount } = calculateMembershipReduniqCharge(getMembershipAmountServer());
  const selection = selectionSchema.safeParse(await request.json().catch(() => null)).data;
  if (!selection || selection.amountCents !== Math.round(chargedAmount * 100)) {
    return mobileError(400, 'invalid_request', 'Confirme o método e o valor da quota.');
  }

  const { userId, email } = auth.identity;
  const limit = checkRateLimit(request, { keyPrefix: `mobile-quota-checkout:${userId}`, windowMs: 60_000, max: 5 });
  if (!limit.allowed) return mobileError(429, 'rate_limited', 'Tente novamente dentro de um minuto.');

  const { data: member, error } = await supabaseServer
    .from('membros')
    .select('nome, email, country, nif, is_membro, estado_quota, proxima_quota, tipo_subscricao')
    .eq('id', userId)
    .maybeSingle();
  if (error) return mobileError(502, 'upstream_error', 'Não foi possível confirmar a sua quota.');
  if (!member) return mobileError(404, 'not_found', 'Esta conta ainda não está associada a um membro.');
  if (isRevokedStatus(member.estado_quota)) {
    return mobileError(403, 'forbidden', 'Fale com o Apostolado sobre a sua quota.');
  }
  const isFounder = String(member.tipo_subscricao ?? '').toLowerCase().includes('fundador');
  const isUpToDate = member.is_membro && isPaidStatus(member.estado_quota) && !isWithinRenewWindow(member.proxima_quota);
  if (isFounder || isUpToDate) return mobileError(409, 'conflict', 'A sua quota está em dia.');

  if (selection.annual) {
    const annual = await mobileQuotaAutopay(supabaseServer, userId).catch(() => null);
    if (selection.method !== 'reduniq_card' || annual?.state !== 'off' || annual.dueOn !== selection.annual.dueOn) {
      return mobileError(400, 'invalid_request', 'Confirme o método e a data da próxima quota.');
    }
    try {
      const url = await startQuotaAutopay(supabaseServer, userId, getMobileLocale(request), true);
      return mobileSuccess({ url }, { headers: privateCacheHeaders });
    } catch (cause) {
      if (cause instanceof QuotaAutopayError && cause.code !== 'unavailable') return mobileError(409, 'conflict', 'Há um pagamento em curso. Tente daqui a pouco.');
      console.error('[mobile/quota-checkout] Could not start the annual renewal:', cause);
      return mobileError(502, 'upstream_error', 'Não foi possível abrir o pagamento. Tente novamente.');
    }
  }

  try {
    const url = await createCheckoutSession({
      amount,
      type: 'membership',
      locale: getMobileLocale(request),
      userId,
      provider: 'reduniq',
      paymentOptionId: selection.method,
      reduniqSolution: SOLUTIONS[selection.method],
      donorName: member.nome || undefined,
      donorEmail: member.email || email || undefined,
      donorCountry: resolveCountryMeta(member.country || null)?.code,
      donorNif: member.nif || undefined,
      fromApp: true,
    });
    if (!url) throw new Error('Reduniq did not return a payment page.');
    return mobileSuccess({ url }, { headers: privateCacheHeaders });
  } catch (cause) {
    console.error('[mobile/quota-checkout] Could not start the payment:', cause);
    return mobileError(502, 'upstream_error', 'Não foi possível abrir o pagamento. Tente novamente.');
  }
}

/** Desligar a renovação automática. Funciona mesmo com os pagamentos desligados na app. */
export async function DELETE(request: Request) {
  const auth = await authenticateMobileUser(request);
  if (auth.error) return auth.error;
  if (!supabaseServer) return mobileError(503, 'not_configured', 'Serviço temporariamente indisponível.');
  try {
    const done = await stopQuotaAutopay(supabaseServer, auth.identity.userId, 'member');
    if (!done) return mobileError(409, 'conflict', 'O pedido ficou registado. Falta a confirmação da Reduniq.');
    return mobileSuccess({ cancelled: true }, { headers: privateCacheHeaders });
  } catch (cause) {
    console.error('[mobile/quota-checkout] Could not stop the annual renewal:', cause);
    return mobileError(502, 'upstream_error', 'Não foi possível desligar. Tente novamente.');
  }
}
