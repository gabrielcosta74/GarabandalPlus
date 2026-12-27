"use client";

import { useEffect, useState, useTransition } from 'react';
import { supabaseBrowser } from '../../lib/supabase-browser';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff } from 'lucide-react';
import AdminLoading, { AdminSpinner } from '../../components/admin/AdminLoading';

const inputClass = 'h-12 w-full rounded-[10px] bg-paper px-4 text-ink outline-none transition-colors hover:bg-line/70 focus:ring-2 focus:ring-brand sm:text-[15px]!';

const loginError = 'Não foi possível entrar. Verifica os dados e tenta novamente.';

async function accessDestination(accessToken: string) {
  const options = {
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: 'no-store' as const,
  };
  const admin = await fetch('/api/admin/auth', options);
  if (admin.ok) return '/admin/dashboard';
  if (admin.status !== 401 && admin.status !== 403) throw new Error('Admin check unavailable');

  const reader = await fetch('/api/admin/contabilidade/acesso', options);
  if (reader.ok) return '/admin/contabilista';
  if (reader.status !== 401 && reader.status !== 403) throw new Error('Reader check unavailable');
  return null;
}

export default function AdminPage() {
  const [redirecting, startTransition] = useTransition();
  const [showPassword, setShowPassword] = useState(false);
  const [sessionChecking, setSessionChecking] = useState(true);
  const [loginLoading, setLoginLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  useEffect(() => {
    let mounted = true;
    const checkSession = async () => {
      try {
        const { data: { session } } = await supabaseBrowser.auth.getSession();
        if (!mounted || !session?.user) return;

        const destination = await accessDestination(session.access_token);
        if (!mounted) return;
        if (destination) {
          startTransition(() => router.replace(destination));
        } else {
          await supabaseBrowser.auth.signOut({ scope: 'local' });
        }
      } catch {
        if (mounted) setError('Não foi possível verificar a sessão. Tenta novamente.');
      } finally {
        if (mounted) setSessionChecking(false);
      }
    };

    checkSession();
    return () => { mounted = false; };
  }, [router]);

  const handleLogin = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (loginLoading) return;

    const form = e.currentTarget;
    const fields = new FormData(form);
    setError(null);
    setShowPassword(false);
    setLoginLoading(true);

    try {
      const { data, error: signInError } = await supabaseBrowser.auth.signInWithPassword({
        email: String(fields.get('email')).trim(),
        password: String(fields.get('password')),
      });

      if (signInError || !data.session) {
        setError(loginError);
        return;
      }

      // A new sign-in must not persist when access cannot be confirmed.
      const destination = await accessDestination(data.session.access_token).catch(() => null);
      if (destination) {
        startTransition(() => router.replace(destination));
      } else {
        await supabaseBrowser.auth.signOut({ scope: 'local' });
        setError(loginError);
      }
    } catch {
      setError(loginError);
    } finally {
      const password = form.elements.namedItem('password');
      if (password instanceof HTMLInputElement) password.value = '';
      setLoginLoading(false);
    }
  };

  if (sessionChecking || redirecting) return <AdminLoading />;

  return (
    <main className="grid min-h-dvh place-items-center bg-white px-6 py-10 text-ink [font-family:var(--font-admin-sans)]">
      <form method="post" className="w-full max-w-[360px]" onSubmit={handleLogin} aria-busy={loginLoading}>
        <h1 className="mb-9 flex items-center gap-4">
          <span className="text-[28px] font-bold leading-tight tracking-[-0.035em]">
            Garabandal
          </span>
          <span className="border-l border-line pl-4 text-[15px] font-medium text-muted">Admin</span>
        </h1>

        <label htmlFor="admin-email" className="mb-2 block text-[15px] font-semibold">Email</label>
        <input
          id="admin-email"
          name="email"
          type="email"
          autoComplete="username"
          required
          readOnly={loginLoading}
          autoCapitalize="none"
          spellCheck={false}
          className={inputClass}
        />

        <label htmlFor="admin-password" className="mb-2 mt-5 block text-[15px] font-semibold">Palavra-passe</label>
        <div className="relative">
          <input
            id="admin-password"
            name="password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="current-password"
            required
            readOnly={loginLoading}
            className={`${inputClass} pr-12`}
          />
          <button
            type="button"
            disabled={loginLoading}
            onClick={() => setShowPassword(value => !value)}
            aria-label={showPassword ? 'Ocultar palavra-passe' : 'Mostrar palavra-passe'}
            className="absolute inset-y-0 right-0 grid w-12 cursor-pointer place-items-center rounded-[10px] text-muted hover:text-ink focus-visible:outline-brand"
          >
            {showPassword ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
          </button>
        </div>

        {error && <p role="alert" className="mt-4 text-[15px] font-medium text-red-700">{error}</p>}

        <button
          type="submit"
          disabled={loginLoading}
          className="mt-7 h-12 w-full cursor-pointer rounded-[10px] bg-brand text-[15px]! font-semibold! text-white transition-colors hover:bg-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-wait"
        >
          {loginLoading ? (
            <span role="status" className="flex items-center justify-center">
              <span className="size-5 motion-reduce:hidden"><AdminSpinner /></span>
              <span className="motion-safe:sr-only">A entrar…</span>
            </span>
          ) : 'Entrar'}
        </button>
      </form>
    </main>
  );
}
