import { NextResponse } from 'next/server';
import { z } from 'zod';
import { isValidFiscalEmail } from '../../../../../lib/fiscal-billing';
import { checkRateLimit } from '../../../../../lib/rate-limit';
import { sendMonthlyLinks } from '../../../../../lib/reduniq/monthly-donations';
import { canEmailLogin } from '../../../../../lib/shared-limits';
import { supabaseServer } from '../../../../../lib/supabase';

export const runtime = 'nodejs';

/** Reenvia a ligação de gestão. Responde sempre igual, exista ou não o donativo. */
export async function POST(request: Request) {
  const body = z.object({ email: z.string().trim().toLowerCase().max(200) }).safeParse(await request.json().catch(() => null));
  if (!body.success || !isValidFiscalEmail(body.data.email)) return NextResponse.json({ error: 'email' }, { status: 400 });
  if (!supabaseServer) return NextResponse.json({ error: 'unavailable' }, { status: 503 });
  if (!checkRateLimit(request, { keyPrefix: 'donation-monthly-link', windowMs: 15 * 60_000, max: 5 }).allowed) return NextResponse.json({ error: 'busy' }, { status: 429 });
  // Sem esperar: o tempo de resposta também não pode dizer se o email existe.
  const db = supabaseServer;
  void canEmailLogin(body.data.email).then((allowed) => (allowed ? sendMonthlyLinks(db, body.data.email) : undefined)).catch((error) => console.error('[donations/monthly] link failed', error instanceof Error ? error.message : ''));
  return NextResponse.json({ ok: true });
}
