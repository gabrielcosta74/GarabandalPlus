import { observeAdminAccess } from './admin-access-hook';
import { adminAssurance } from './admin-assurance';
import type { User } from '@supabase/supabase-js';
import { supabaseServer } from './supabase';

/**
 * Verifies if the request is authenticated by a valid Admin.
 * Checks for:
 * 1. Valid Supabase Session (Bearer Token)
 * 2. User Email matches ADMIN_EMAIL or ADMIN_EMAILS env vars.
 */
export async function verifyAdmin(req: Request): Promise<{ authorized: boolean; user?: User & { email: string }; error?: string }> {
  try {
    if (!supabaseServer) return { authorized: false, error: 'Server Config Error' };

    const authHeader = req.headers.get('Authorization');
    if (!authHeader) return { authorized: false, error: 'Missing Authorization Header' };

    const match = /^Bearer ([^\s]+)$/i.exec(authHeader.trim());
    if (!match) return { authorized: false, error: 'Invalid Authorization Header' };
    const token = match[1];

    const { data: { user }, error } = await supabaseServer.auth.getUser(token);

    if (error || !user || !user.email) {
      return { authorized: false, error: 'Invalid Session' };
    }

    // Check against allowed emails
    const allowedEmails = [
      process.env.ADMIN_EMAIL,
      ...(process.env.ADMIN_EMAILS || '').split(',')
    ]
      .filter(Boolean)
      .map(e => e?.trim().toLowerCase());

    if (allowedEmails.includes(user.email.toLowerCase())) {
      const assurance = await adminAssurance(supabaseServer, user, token);
      if (assurance !== 'ok') return { authorized: false, error: assurance };
      // Audit the first accepted request, even if the session entered via an API.
      observeAdminAccess(req, token, { id: user.id, email: user.email });
      return { authorized: true, user: { ...user, email: user.email } };
    }

    return { authorized: false, error: 'Forbidden: Not an Admin' };

  } catch {
    console.error('Admin verification failed');
    return { authorized: false, error: 'Internal Error' };
  }
}
