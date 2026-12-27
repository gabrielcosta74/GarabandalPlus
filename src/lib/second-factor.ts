import type { Session } from '@supabase/supabase-js';

/** The session's level, read from its own token. This decides what to show; the server and the database decide what to give. */
function levelOf(accessToken: string): string | null {
  try {
    const payload = accessToken.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(payload)).aal ?? null;
  } catch {
    return null;
  }
}

/** True when the account has a phone linked and this session has not confirmed its code yet. */
export const needsCode = (session: Pick<Session, 'access_token' | 'user'> | null | undefined): boolean =>
  !!session?.user?.factors?.some(factor => factor.factor_type === 'totp' && factor.status === 'verified')
  && levelOf(session.access_token) !== 'aal2';

// Pages that ask for the code themselves, or that finish a sign-in.
const OWN_FLOW = /^(\/en)?\/(login|register|admin|auth|auth-callback)(\/|$)/;
export const asksForCodeItself = (pathname: string) => OWN_FLOW.test(pathname);
