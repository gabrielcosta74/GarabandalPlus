import { createServerClient } from '@supabase/ssr';
import { NextRequest, NextResponse } from 'next/server';
import { supabaseServer } from '../../../../lib/supabase';
import { checkRateLimit } from '../../../../lib/rate-limit';
import { canEmailLogin, redeemLoginLink } from '../../../../lib/shared-limits';
import { getAppUrl } from '../../../../lib/config';
import { buildBookingAccessUrl, generateBookingAutoLoginLink } from '../../../../lib/booking-email-access';
import { verifyBookingAutoLoginToken } from '../../../../lib/booking-auto-login-token';
import { sendBookingAccessLinkEmail } from '../../../../lib/email';
import { emailLoginPage, maskEmail } from '../../../../lib/email-login-page';
import { normalizeEmail } from '../../../../lib/normalize';

export const dynamic = 'force-dynamic';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const noStoreRedirect = (url: string) => {
  const response = NextResponse.redirect(url, 303);
  response.headers.set('Cache-Control', 'private, no-store, max-age=0');
  response.headers.set('Pragma', 'no-cache');
  response.headers.set('Referrer-Policy', 'no-referrer');
  return response;
};

/** Who this browser is already logged in as, if anybody. */
async function signedInUserId(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const cookies = request.cookies.getAll();
  if (!url || !key || !cookies.some(({ name }) => name.startsWith('sb-'))) return null;
  const { data } = await createServerClient(url, key, { cookies: { getAll: () => cookies, setAll: () => {} } })
    .auth.getUser().catch(() => ({ data: { user: null } }));
  return data.user?.id ?? null;
}

/** The link in booking emails. Opening it only shows a button; pressing it logs in, once. */
async function handle(request: NextRequest) {
  const appUrl = getAppUrl();
  const url = new URL(request.url);
  const bookingId = url.searchParams.get('booking') || '';
  const locale = url.searchParams.get('locale') === 'en' ? 'en' : 'pt';
  const expiresAt = Number(url.searchParams.get('expires'));
  const signature = url.searchParams.get('signature') || '';
  const loginUrl = new URL(locale === 'en' ? '/en/login' : '/login', `${appUrl}/`);
  const toLogin = (error: 'invalid-link' | 'auth-config') => {
    loginUrl.searchParams.set('error', error);
    return noStoreRedirect(loginUrl.toString());
  };

  const rateLimit = checkRateLimit(request, { keyPrefix: 'booking-auto-login', windowMs: 60_000, max: 20 });
  if (
    !rateLimit.allowed
    || !UUID_REGEX.test(bookingId)
    // An expired link of ours still says which booking to send a new one for.
    || !verifyBookingAutoLoginToken({ bookingId, locale, expiresAt, signature, now: 0 })
  ) return toLogin('invalid-link');

  if (!supabaseServer) return toLogin('auth-config');

  const { data: booking, error: bookingError } = await supabaseServer
    .from('bookings')
    .select('id, user_id, view_token, status, pilgrimage:pilgrimages(title, title_en)')
    .eq('id', bookingId)
    .maybeSingle();
  if (bookingError || !booking || ['cancelled', 'canceled'].includes(booking.status)) return toLogin('invalid-link');

  const destination = buildBookingAccessUrl(appUrl, booking.id, null, locale);
  const fallbackUrl = buildBookingAccessUrl(appUrl, booking.id, booking.view_token, locale);
  loginUrl.searchParams.set('next', new URL(destination).pathname);

  // Coming back through the same email, already logged in: nothing to ask or to use up.
  if (!booking.user_id) return noStoreRedirect(fallbackUrl);
  if (await signedInUserId(request) === booking.user_id) return noStoreRedirect(destination);

  const stale = () => emailLoginPage('stale', locale, { loginUrl: loginUrl.toString() });
  if (request.method === 'GET') return expiresAt > Date.now() ? emailLoginPage('confirm', locale) : stale();

  const origin = request.headers.get('origin');
  if ((origin && origin !== 'null' && origin !== new URL(appUrl).origin) || request.headers.get('sec-fetch-site') === 'cross-site') {
    return toLogin('invalid-link');
  }

  const { data: authUserData, error: authUserError } = await supabaseServer.auth.admin.getUserById(booking.user_id);
  const email = normalizeEmail(authUserData?.user?.email);
  if (authUserError || !email) return noStoreRedirect(fallbackUrl);

  const action = (await request.formData().catch(() => null))?.get('action');
  if (action === 'renew') {
    if (!(await canEmailLogin(email))) return emailLoginPage('busy', locale, { loginUrl: loginUrl.toString() });
    const accessLink = await generateBookingAutoLoginLink({ bookingUrl: destination, appUrl, locale });
    const pilgrimage = booking.pilgrimage as unknown as { title?: string; title_en?: string } | null;
    const sent = accessLink && await sendBookingAccessLinkEmail({
      email,
      accessLink,
      directAccessLink: booking.view_token ? fallbackUrl : null,
      pilgrimageName: (locale === 'en' && pilgrimage?.title_en) || pilgrimage?.title || null,
      locale,
    });
    return sent ? emailLoginPage('sent', locale, { email: maskEmail(email) }) : toLogin('auth-config');
  }

  const use = expiresAt > Date.now() ? await redeemLoginLink(signature, expiresAt) : 'used';
  if (use === 'used') return stale();
  if (use === 'unknown') return toLogin('auth-config');

  const { data: linkData, error: linkError } = await supabaseServer.auth.admin.generateLink({ type: 'magiclink', email });
  const tokenHash = linkData?.properties?.hashed_token;
  if (linkError || !tokenHash) {
    console.warn('[Booking Auto Login] Fresh magic link unavailable:', linkError?.code || 'missing token hash');
    return noStoreRedirect(fallbackUrl);
  }

  const confirmationUrl = new URL('/auth/confirm', `${appUrl}/`);
  confirmationUrl.searchParams.set('token_hash', tokenHash);
  confirmationUrl.searchParams.set('type', 'magiclink');
  confirmationUrl.searchParams.set('next', new URL(destination).pathname);
  if (locale === 'en') confirmationUrl.searchParams.set('locale', 'en');
  return noStoreRedirect(confirmationUrl.toString());
}

export const GET = handle;
export const POST = handle;
