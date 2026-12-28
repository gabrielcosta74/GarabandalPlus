import { randomBytes } from 'crypto';
import { NextResponse } from 'next/server';
import type { User } from '@supabase/supabase-js';
import { supabaseServer } from '../../../../../lib/supabase';
import { normalizeEmail } from '../../../../../lib/normalize';
import { checkRateLimit } from '../../../../../lib/rate-limit';
import { canEmailLogin } from '../../../../../lib/shared-limits';
import { sendAuthCodeEmail } from '../../../../../lib/email';

export const dynamic = 'force-dynamic';

/**
 * Entrar ou criar conta na app com um código de 6 dígitos enviado por email
 * (01-12-2026). Não há "entrar" e "criar conta" separados: a app pede o email,
 * este endpoint envia o código, e a app confirma-o com
 * `supabase.auth.verifyOtp({ type: 'email' })`.
 *
 *  - conta confirmada → código de entrada (`magiclink`);
 *  - conta nova, ou criada e nunca confirmada → código de confirmação
 *    (`signup`), com uma senha aleatória que ninguém conhece. A conta só fica
 *    confirmada quando a pessoa escreve o código; quem quiser senha define-a
 *    depois em "Esqueci a senha".
 *
 * A resposta é sempre igual, exista a conta ou não.
 */

async function findAuthUser(email: string): Promise<User | null> {
  if (!supabaseServer) return null;
  const perPage = 200;
  let page = 1;
  while (true) {
    const { data, error } = await supabaseServer.auth.admin.listUsers({ page, perPage });
    if (error) throw error;
    const users = data?.users || [];
    const match = users.find((user) => (user.email || '').toLowerCase() === email);
    if (match) return match;
    if (users.length < perPage) return null;
    page += 1;
  }
}

export async function POST(req: Request) {
  try {
    const rateLimit = checkRateLimit(req, {
      keyPrefix: 'mobile-auth-send-code',
      windowMs: 60_000,
      max: 6,
    });
    if (!rateLimit.allowed) {
      return NextResponse.json(
        { success: false, message: 'Muitas tentativas. Tente novamente em instantes.' },
        { status: 429, headers: { 'Retry-After': String(rateLimit.retryAfterSeconds) } },
      );
    }

    if (!supabaseServer) {
      return NextResponse.json({ success: false, message: 'Configuração inválida.' }, { status: 500 });
    }

    const body = await req.json().catch(() => ({}));
    const email = normalizeEmail(body?.email);
    const locale: 'pt' | 'en' = body?.locale === 'en' ? 'en' : 'pt';
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ success: false, message: 'Email inválido.' }, { status: 400 });
    }

    if (!(await canEmailLogin(email))) {
      return NextResponse.json(
        { success: false, message: 'Já enviámos vários emails há pouco. Veja a pasta de spam ou tente daqui a uns minutos.' },
        { status: 429 },
      );
    }

    const existing = await findAuthUser(email);
    const { data, error } = existing?.email_confirmed_at
      ? await supabaseServer.auth.admin.generateLink({ type: 'magiclink', email })
      : await supabaseServer.auth.admin.generateLink({
          type: 'signup',
          email,
          password: randomBytes(24).toString('base64url'),
          options: { data: { language: locale, locale, signup_source: 'app_email_code' } },
        });

    const rawOtpCode = data?.properties?.email_otp ?? '';
    const otpCode = /^\d{6}$/.test(rawOtpCode) ? rawOtpCode : null;
    if (error || !otpCode) {
      console.error('[API] mobile send-code generateLink error:', {
        message: error?.message,
        existing: Boolean(existing),
        hasValidOtpCode: Boolean(otpCode),
      });
      return NextResponse.json({ success: false, message: 'Não foi possível enviar o código.' }, { status: 500 });
    }

    const sent = await sendAuthCodeEmail({ email, otpCode, locale });
    if (!sent) {
      return NextResponse.json({ success: false, message: 'Serviço de email indisponível.' }, { status: 503 });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('[API] mobile send-code error:', error);
    return NextResponse.json({ success: false, message: 'Erro ao enviar o código.' }, { status: 500 });
  }
}
