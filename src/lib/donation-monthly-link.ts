import { createAutoLoginToken, verifyAutoLoginToken } from './auto-login-token';
import { MONTHLY_PATH } from './donation-monthly';

/**
 * Ligação assinada para gerir um donativo mensal sem conta nem palavra-passe.
 * Vai em todos os emails desse donativo. Dá acesso a um único donativo e não
 * mostra morada, NIF nem o email completo.
 */
const PURPOSE = 'donation-monthly';
const TTL_MS = 400 * 24 * 60 * 60 * 1000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const getSecret = () =>
  process.env.DONATION_MONTHLY_LINK_SECRET?.trim()
  || process.env.MEMBER_AUTO_LOGIN_SECRET?.trim()
  || process.env.BOOKING_AUTO_LOGIN_SECRET?.trim()
  || process.env.CRON_SECRET?.trim()
  || null;

export function createMonthlyToken(id: string, locale: 'pt' | 'en', now = Date.now()) {
  if (!UUID.test(id)) return null;
  const token = createAutoLoginToken({ purpose: PURPOSE, subject: id, locale, secret: getSecret(), now, ttlMs: TTL_MS });
  return token && `${token.subject}.${token.locale}.${token.expiresAt}.${token.signature}`;
}

export function verifyMonthlyToken(value: unknown, now = Date.now()): { id: string; locale: 'pt' | 'en' } | null {
  if (typeof value !== 'string' || value.length > 200) return null;
  const [id, locale, expires, signature, extra] = value.split('.');
  if (!id || !UUID.test(id) || (locale !== 'pt' && locale !== 'en') || !signature || extra !== undefined) return null;
  return verifyAutoLoginToken({ purpose: PURPOSE, subject: id, locale, expiresAt: Number(expires), signature, secret: getSecret(), now })
    ? { id, locale }
    : null;
}

/** O token vai depois do `#`, para nunca chegar a registos de servidor nem a outros sites. */
export function monthlyManageUrl(origin: string, id: string, locale: 'pt' | 'en') {
  const token = createMonthlyToken(id, locale);
  return token ? `${origin}${MONTHLY_PATH[locale]}#t=${token}` : `${origin}${MONTHLY_PATH[locale]}`;
}
