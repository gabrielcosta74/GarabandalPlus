import type { SupabaseClient, User } from '@supabase/supabase-js';

// During rollout, enforce MFA for enrolled TOTP users immediately. Once every
// admin has a recovery plan, the server can also reject unenrolled accounts.
export async function adminAssurance(
  client: SupabaseClient,
  user: Pick<User, 'id' | 'factors'>,
  token?: string,
): Promise<'ok' | 'MFA_REQUIRED' | 'MFA_NOT_ENROLLED'> {
  const enrolled = user.factors?.some(factor =>
    factor.status === 'verified' && factor.factor_type === 'totp');
  if (!enrolled) return process.env.ADMIN_REQUIRE_MFA === 'true' ? 'MFA_NOT_ENROLLED' : 'ok';

  const { data, error } = await client.auth.getClaims(token);
  return !error && data?.claims.sub === user.id && data.claims.aal === 'aal2'
    ? 'ok' : 'MFA_REQUIRED';
}
