'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';

import AdminLoading from './AdminLoading';
import { gateAnswer, isOpenAdminPath, type GateAnswer } from '../../lib/admin-gate';
import { supabaseBrowser } from '../../lib/supabase-browser';

async function askServer(): Promise<GateAnswer> {
  try {
    const session = (await supabaseBrowser?.auth.getSession())?.data.session;
    if (!session) return 'refused';
    const response = await fetch('/api/admin/auth', { headers: { Authorization: `Bearer ${session.access_token}` }, cache: 'no-store' });
    return gateAnswer(response.status);
  } catch {
    return gateAnswer(null);
  }
}

/**
 * Shows the admin area only to an admin. Everyone else goes to /admin, which
 * signs them in or sends the accountant to their own page. The data itself is
 * protected on the server, in each route.
 */
export default function AdminGate({ children }: { children: ReactNode }) {
  const open = isOpenAdminPath(usePathname());
  const router = useRouter();
  const [answer, setAnswer] = useState<GateAnswer | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    // Asked once per visit to the area, and again after going through the sign-in page.
    if (open) return;
    let active = true;
    void askServer().then(result => {
      if (!active) return;
      setAnswer(result);
      if (result === 'refused') router.replace('/admin');
    });
    return () => { active = false; setAnswer(null); };
  }, [open, attempt, router]);

  if (open || answer === 'admin') return <>{children}</>;

  if (answer !== 'unknown') return <AdminLoading />;

  return (
    <div role="alert" className="grid min-h-dvh place-items-center bg-white p-6 text-center text-ink [font-family:var(--font-admin-sans)]">
      <div>
        <p className="font-semibold">Não foi possível confirmar a tua conta.</p>
        <button type="button" onClick={() => setAttempt(value => value + 1)} className="mt-4 min-h-11 cursor-pointer rounded-[10px] bg-brand px-5 font-semibold! text-white hover:bg-brand-700">
          Tentar de novo
        </button>
      </div>
    </div>
  );
}
