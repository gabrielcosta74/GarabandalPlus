import { NextResponse } from 'next/server';
import { z } from 'zod';
import { sanitizeAttribution } from '../../../../lib/app-donation-attribution';
import { MONTHLY_CONSENT_VERSION, MONTHLY_MAX_CENTS, MONTHLY_MIN_CENTS } from '../../../../lib/donation-monthly';
import { fiscalBillingErrorMessage, fiscalBillingMissingFields, normalizeFiscalBilling } from '../../../../lib/fiscal-billing';
import { checkRateLimit } from '../../../../lib/rate-limit';
import { monthlyStartEnabled, startMonthlyDonation } from '../../../../lib/reduniq/monthly-donations';
import { supabaseServer } from '../../../../lib/supabase';

export const runtime = 'nodejs';

const text = z.string().max(300).nullish();
const bodySchema = z.object({
  amount: z.number().positive(),
  locale: z.enum(['pt', 'en']).default('pt'),
  // A pessoa viu o valor, a frequência e como cancelar antes de carregar em doar.
  consentVersion: z.literal(MONTHLY_CONSENT_VERSION),
  donorName: text, donorEmail: text, donorAddress: text, donorCity: text, donorZip: text, donorCountry: text, donorNif: text,
  receiptRequired: z.boolean().default(false),
  appAttribution: z.unknown().optional(),
});

const fail = (message: string, status: number) => NextResponse.json({ message }, { status });

/** Começa um donativo mensal e devolve a página de pagamento da Reduniq. */
export async function POST(request: Request) {
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  const isEn = body.data?.locale === 'en';
  const say = (pt: string, en: string) => (isEn ? en : pt);
  if (!body.success) return fail('Pedido inválido.', 400);
  if (!monthlyStartEnabled() || !supabaseServer) {
    return fail(say('O donativo mensal ainda não está disponível. Nada foi cobrado.', 'Monthly giving is not available yet. Nothing was charged.'), 503);
  }
  if (!checkRateLimit(request, { keyPrefix: 'donation-monthly', windowMs: 10 * 60_000, max: 8 }).allowed) {
    return fail(say('Demasiadas tentativas. Espere uns minutos.', 'Too many attempts. Please wait a few minutes.'), 429);
  }
  const { data } = body;
  const amountCents = Math.round(data.amount * 100);
  if (amountCents < MONTHLY_MIN_CENTS || amountCents > MONTHLY_MAX_CENTS) {
    return fail(say('Para um donativo mensal, escolha um valor entre 1 € e 5000 €.', 'For a monthly donation, choose an amount between €1 and €5,000.'), 400);
  }
  const billing = normalizeFiscalBilling({
    name: data.donorName, email: data.donorEmail, address: data.donorAddress, city: data.donorCity, postalCode: data.donorZip,
    country: data.donorCountry, taxIdRequested: data.receiptRequired, nif: data.donorNif,
  });
  const missing = fiscalBillingMissingFields(billing);
  if (missing.length) return fail(fiscalBillingErrorMessage(missing, isEn), 400);

  let userId: string | null = null;
  const accessToken = /^Bearer (\S+)$/i.exec(request.headers.get('authorization') ?? '')?.[1];
  if (accessToken) {
    const { data: auth, error } = await supabaseServer.auth.getUser(accessToken);
    if (error || !auth.user) return fail(say('A sua sessão terminou. Entre outra vez.', 'Your session has ended. Please sign in again.'), 401);
    userId = auth.user.id;
  }

  try {
    const url = await startMonthlyDonation(supabaseServer, { userId, amountCents, locale: data.locale, billing, app: sanitizeAttribution(data.appAttribution) });
    return NextResponse.json({ url });
  } catch (error) {
    console.error('[donations/monthly] start failed', error instanceof Error ? error.message : error);
    return fail(say('Não foi possível abrir o pagamento. Nada foi cobrado. Tente outra vez.', 'We could not open the payment page. Nothing was charged. Please try again.'), 502);
  }
}
