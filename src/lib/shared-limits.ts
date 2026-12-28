import { createHmac } from 'node:crypto';
import { supabaseServer } from './supabase';

/** Seconds to wait, 0 when there is room, null when the counter could not be reached. */
async function takeSlot(name: string, seconds: number, limit: number): Promise<number | null> {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseServer || !key) return null;
  try {
    // Only this server can tell which address or link a counter belongs to.
    const bucket = createHmac('sha256', key).update(name).digest('hex');
    const { data, error } = await supabaseServer
      .rpc('take_server_request_slot', { p_bucket: bucket, p_seconds: seconds, p_limit: limit })
      .abortSignal(AbortSignal.timeout(3000));
    if (!error && Number.isInteger(data)) return data;
  } catch {
    // Handled below, without repeating the arguments in the logs.
  }
  console.warn('[Limits] Shared counter unavailable');
  return null;
}

/**
 * At most 5 login emails every 10 minutes for the same address, whatever page, app or
 * device asks for them. Without the counter people must still be able to log in.
 */
export const canEmailLogin = async (email: string) => !(await takeSlot(`login-email:${email}`, 600, 5));

/** Uses up a login link. 'unknown' when we cannot be sure it is the first time. */
export async function redeemLoginLink(signature: string, expiresAt: number): Promise<'first' | 'used' | 'unknown'> {
  const seconds = Math.ceil((expiresAt - Date.now()) / 1000);
  if (seconds <= 0) return 'used';
  const wait = await takeSlot(`login-link:${signature}`, seconds, 1);
  return wait === null ? 'unknown' : wait === 0 ? 'first' : 'used';
}
