import type { AuthError } from '@supabase/supabase-js';

/** Supabase answers 422 to a wrong code. The status is enough if the error name is missing. */
export const reasonOf = (error: Pick<AuthError, 'code' | 'status'>) =>
  error.status === 429 || error.code === 'over_request_rate_limit' ? 'slow-down' as const
    : error.code === 'mfa_verification_failed' || error.status === 422 || error.status === 400 ? 'wrong' as const : 'offline' as const;
