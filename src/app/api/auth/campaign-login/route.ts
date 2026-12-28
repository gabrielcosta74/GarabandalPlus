import { NextResponse } from 'next/server';
import { normalizeAuthNextPath } from '../../../../lib/auth-redirects';
import { getAppUrl } from '../../../../lib/config';

export const dynamic = 'force-dynamic';

/**
 * Links of the June 2026 campaign. They used to log in without a password and never
 * expired, so whoever found an old email could enter that account. They now lead to login.
 */
export async function GET(req: Request) {
  const next = normalizeAuthNextPath(new URL(req.url).searchParams.get('next')) ?? '/member';
  return NextResponse.redirect(`${getAppUrl()}/login?next=${encodeURIComponent(next)}`);
}
