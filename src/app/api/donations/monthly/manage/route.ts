import { NextResponse } from 'next/server';
import { z } from 'zod';
import { MONTHLY_MAX_CENTS, MONTHLY_MIN_CENTS } from '../../../../../lib/donation-monthly';
import { verifyMonthlyToken } from '../../../../../lib/donation-monthly-link';
import { checkRateLimit } from '../../../../../lib/rate-limit';
import {
  cancelMonthly, changeMonthlyAmount, MonthlyError, monthlySnapshot, reconcileMonthly, retryMonthlyCheckout,
} from '../../../../../lib/reduniq/monthly-donations';
import { supabaseServer } from '../../../../../lib/supabase';

export const runtime = 'nodejs';

const bodySchema = z.intersection(z.object({ token: z.string().max(200) }), z.discriminatedUnion('action', [
  z.object({ action: z.literal('view') }),
  z.object({ action: z.literal('cancel') }),
  z.object({ action: z.literal('card') }),
  z.object({ action: z.literal('amount'), amountCents: z.number().int().min(MONTHLY_MIN_CENTS).max(MONTHLY_MAX_CENTS) }),
]));

const STATUS = { unavailable: 502, busy: 409, not_found: 404, not_allowed: 409 } as const;
const reply = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

/** Ver, mudar o valor, trocar o cartão ou cancelar, só com a ligação do email. */
export async function POST(request: Request) {
  if (!supabaseServer) return reply({ error: 'unavailable' }, 503);
  if (!checkRateLimit(request, { keyPrefix: 'donation-monthly-manage', windowMs: 60_000, max: 40 }).allowed) return reply({ error: 'busy' }, 429);
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return reply({ error: 'invalid' }, 400);
  const link = verifyMonthlyToken(body.data.token);
  if (!link) return reply({ error: 'link' }, 401);

  try {
    if (body.data.action === 'card') return reply({ url: await retryMonthlyCheckout(supabaseServer, link.id) });
    if (body.data.action === 'cancel') await cancelMonthly(supabaseServer, link.id, 'donor');
    else if (body.data.action === 'amount') await changeMonthlyAmount(supabaseServer, link.id, body.data.amountCents);
    // Confirma um pagamento acabado de fazer. Se a Reduniq não responder, mostra o que já se sabe.
    else await reconcileMonthly(supabaseServer, link.id).catch((error) => console.warn('[donations/monthly] view check failed', error instanceof Error ? error.message : ''));
    return reply(await monthlySnapshot(supabaseServer, link.id));
  } catch (error) {
    if (error instanceof MonthlyError) return reply({ error: error.code }, STATUS[error.code]);
    console.error('[donations/monthly] manage failed', error instanceof Error ? error.message : error);
    return reply({ error: 'unavailable' }, 502);
  }
}
