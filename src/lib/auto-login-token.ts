import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Shared HMAC core for the signed "auto login" links we put in emails.
 *
 * The links are reusable and long lived, so the signature is the only thing
 * standing between a guessed id and someone else's session. Every domain that
 * uses this (bookings, membership dues) passes its own `purpose` and its own
 * secret, which means a token minted for one flow can never be replayed on
 * another even if the ids collide.
 *
 * The signed payload format is frozen: links already sitting in inboxes were
 * signed with it and must keep verifying.
 */

export type AutoLoginLocale = 'pt' | 'en';

type SignedPayload = {
  purpose: string;
  subject: string;
  locale: AutoLoginLocale;
  expiresAt: number;
};

const payloadFor = ({ purpose, subject, locale, expiresAt }: SignedPayload) =>
  `${purpose}:${subject}:${locale}:${expiresAt}`;

const sign = (payload: SignedPayload, secret: string) =>
  createHmac('sha256', secret).update(payloadFor(payload)).digest('base64url');

export const createAutoLoginToken = ({
  purpose,
  subject,
  locale,
  secret,
  now = Date.now(),
  ttlMs,
}: {
  purpose: string;
  subject: string;
  locale: AutoLoginLocale;
  secret: string | null;
  now?: number;
  ttlMs: number;
}) => {
  if (!secret) return null;

  const expiresAt = now + ttlMs;
  return {
    subject,
    locale,
    expiresAt,
    signature: sign({ purpose, subject, locale, expiresAt }, secret),
  };
};

export const verifyAutoLoginToken = ({
  purpose,
  subject,
  locale,
  expiresAt,
  signature,
  secret,
  now = Date.now(),
}: SignedPayload & {
  signature: string;
  secret: string | null;
  now?: number;
}) => {
  if (!secret || !Number.isSafeInteger(expiresAt) || expiresAt <= now) return false;

  const expected = sign({ purpose, subject, locale, expiresAt }, secret);
  const actualBuffer = Buffer.from(signature || '');
  const expectedBuffer = Buffer.from(expected);

  return actualBuffer.length === expectedBuffer.length
    && timingSafeEqual(actualBuffer, expectedBuffer);
};
