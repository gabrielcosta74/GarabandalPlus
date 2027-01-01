import { NextResponse } from 'next/server';
import { createSupabaseServerClient } from '../../../../lib/auth-utils';
import { quotaAutopayMessage } from '../../../../lib/quota-autopay-messages';
import { checkRateLimit } from '../../../../lib/rate-limit';
import { changeQuotaCard, quotaAutopayView, QuotaAutopayError, startQuotaAutopay, stopQuotaAutopay } from '../../../../lib/reduniq/quota-autopay';
import { supabaseServer } from '../../../../lib/supabase';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const privately = { headers: { 'Cache-Control': 'private, no-store' } };

/** A conta é sempre a da sessão, nunca uma indicada no pedido. */
const signedInUser = async (request: Request) => {
  const token = request.headers.get('authorization')?.match(/^Bearer +(.+)$/i)?.[1]?.trim();
  const session = await createSupabaseServerClient();
  return (await session.auth.getUser(token)).data.user?.id ?? null;
};

/** O estado da renovação automática. `null`: não se mostra nada sobre isto. */
export async function GET(request: Request) {
  const userId = supabaseServer && await signedInUser(request);
  if (!supabaseServer || !userId) return NextResponse.json({ autopay: null }, { status: supabaseServer ? 401 : 503, ...privately });
  try {
    return NextResponse.json({ autopay: await quotaAutopayView(supabaseServer, userId) }, privately);
  } catch (problem) {
    console.error('[membership/autopay] view', userId, problem instanceof Error ? problem.message : problem);
    return NextResponse.json({ autopay: null }, { status: 502, ...privately });
  }
}

/** Pagar a quota guardando o cartão, trocar de cartão ou desligar. */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const locale = body?.locale === 'en' || body?.locale === 'es' ? body.locale as 'en' | 'es' : 'pt';
  const fail = (code: Parameters<typeof quotaAutopayMessage>[0], status: number) =>
    NextResponse.json({ error: quotaAutopayMessage(code, locale), code }, { status, ...privately });
  if (!supabaseServer) return fail('unavailable', 503);
  if (!checkRateLimit(request, { keyPrefix: 'quota-autopay', max: 12, windowMs: 60_000 }).allowed) return fail('busy', 429);
  const userId = await signedInUser(request);
  if (!userId) return fail('session', 401);

  try {
    switch (body?.action) {
      case 'start':
        return NextResponse.json({ url: await startQuotaAutopay(supabaseServer, userId, locale) }, privately);
      case 'change_card':
        return NextResponse.json({ url: await changeQuotaCard(supabaseServer, userId, locale) }, privately);
      case 'stop':
        return NextResponse.json({ ok: true, stopping: !await stopQuotaAutopay(supabaseServer, userId, 'member') }, privately);
      default:
        return fail('not_allowed', 400);
    }
  } catch (problem) {
    if (problem instanceof QuotaAutopayError) return fail(problem.code, problem.code === 'unavailable' ? 502 : 409);
    console.error('[membership/autopay]', userId, problem instanceof Error ? problem.message : problem);
    return fail('failed', 500);
  }
}
