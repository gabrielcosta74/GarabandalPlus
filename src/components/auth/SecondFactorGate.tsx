'use client';

import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '../../contexts/AuthContext';
import { asksForCodeItself, needsCode } from '../../lib/second-factor';

/**
 * Whatever way the person came in (password, Google, email link), an account
 * with a phone linked confirms its code before going on.
 */
export default function SecondFactorGate() {
  const { session } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const pending = needsCode(session);

  useEffect(() => {
    if (!pending || !pathname || asksForCodeItself(pathname)) return;
    const login = pathname === '/en' || pathname.startsWith('/en/') ? '/en/login' : '/login';
    router.replace(`${login}?next=${encodeURIComponent(pathname + window.location.search)}`);
  }, [pending, pathname, router]);

  return null;
}
