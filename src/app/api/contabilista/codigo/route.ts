import { randomBytes } from 'node:crypto';

import type { User } from '@supabase/supabase-js';

import { sendAuthCodeEmail } from '../../../../lib/email';
import { isActiveReader } from '../../../../lib/ledger/readers';
import { db } from '../../../../lib/ledger/server';
import { normalizeEmail } from '../../../../lib/normalize';
import { checkRateLimit } from '../../../../lib/rate-limit';
import { canEmailLogin } from '../../../../lib/shared-limits';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

async function findAuthUser(email: string): Promise<User | null> {
  const perPage = 200;
  for (let page = 1; ; page += 1) {
    const { data, error } = await db().auth.admin.listUsers({ page, perPage });
    if (error) throw error;
    const match = data.users.find(user => (user.email || '').toLowerCase() === email);
    if (match) return match;
    if (data.users.length < perPage) return null;
  }
}

/**
 * Sends a 6-digit code to an address that was given access to the Contabilidade.
 * The answer is the same for any address, so nobody can find out who has it.
 */
export async function POST(req: Request) {
  const limit = checkRateLimit(req, { keyPrefix: 'contabilista-codigo', windowMs: 60_000, max: 5 });
  if (!limit.allowed) {
    return Response.json({ error: 'Muitas tentativas. Aguarde um minuto.' }, { status: 429, headers: { 'Retry-After': String(limit.retryAfterSeconds) } });
  }
  const body = await req.json().catch(() => null) as { email?: unknown } | null;
  const email = normalizeEmail(typeof body?.email === 'string' ? body.email : null);
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return Response.json({ error: 'Escreva um email válido.' }, { status: 400 });

  try {
    if (await isActiveReader(email) && await canEmailLogin(email)) {
      const existing = await findAuthUser(email);
      const { data, error } = existing?.email_confirmed_at
        ? await db().auth.admin.generateLink({ type: 'magiclink', email })
        : await db().auth.admin.generateLink({ type: 'signup', email, password: randomBytes(24).toString('base64url') });
      const code = data?.properties?.email_otp ?? '';
      if (error || !/^\d{6}$/.test(code)) throw new Error(error?.message || 'código inválido');
      const sent = await sendAuthCodeEmail({ email, otpCode: code, subtitle: 'Escreva-o na página da contabilidade para entrar.' });
      if (!sent) throw new Error('email não enviado');
    }
  } catch (error) {
    // Logged only: an error shown here would tell which addresses have access.
    console.error('Contabilista: falhou o envio do código', error instanceof Error ? error.message : error);
  }
  return Response.json({ ok: true });
}
