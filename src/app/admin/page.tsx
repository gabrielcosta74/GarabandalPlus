"use client";

import { useCallback, useEffect, useState, useTransition } from 'react';
import { supabaseBrowser } from '../../lib/supabase-browser';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff } from 'lucide-react';
import AdminLoading, { AdminSpinner } from '../../components/admin/AdminLoading';
import CodeInput from '../../components/admin/security/CodeInput';
import styles from '../../components/admin/security/security.module.css';
import { authenticators, CODE_ERRORS, verifyCode } from '../../lib/admin-factors';

const inputClass = 'h-12 w-full rounded-[10px] bg-paper px-4 text-ink outline-none transition-colors hover:bg-line/70 focus:ring-2 focus:ring-brand sm:text-[15px]!';
const submitClass = 'mt-7 h-12 w-full cursor-pointer rounded-[10px] bg-brand text-[15px]! font-semibold! text-white transition-colors hover:bg-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-not-allowed disabled:bg-brand/40 aria-busy:cursor-wait aria-busy:bg-brand';

const loginError = 'Não foi possível entrar. Verifica os dados e tenta novamente.';

/** Where this session may go, or what is still missing before it can. */
type Access = { go: string } | 'code' | 'not-enrolled' | 'refused';

async function checkAccess(accessToken: string): Promise<Access> {
  const options = {
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: 'no-store' as const,
  };
  const admin = await fetch('/api/admin/auth', options);
  if (admin.ok) return { go: '/admin/dashboard' };
  if (admin.status !== 401 && admin.status !== 403) throw new Error('Admin check unavailable');
  const reason = (await admin.json().catch(() => null))?.error;
  if (reason === 'MFA_REQUIRED') return 'code';
  if (reason === 'MFA_NOT_ENROLLED') return 'not-enrolled';

  const reader = await fetch('/api/admin/contabilidade/acesso', options);
  if (reader.ok) return { go: '/admin/contabilista' };
  if (reader.status !== 401 && reader.status !== 403) throw new Error('Reader check unavailable');
  return 'refused';
}

export default function AdminPage() {
  const [redirecting, startTransition] = useTransition();
  const [sessionChecking, setSessionChecking] = useState(true);
  const [phones, setPhones] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  const follow = useCallback(async (access: Access) => {
    if (typeof access === 'object') {
      startTransition(() => router.replace(access.go));
      return;
    }
    if (access === 'code') {
      const ids = (await authenticators()).map(phone => phone.id);
      if (!ids.length) throw new Error('No authenticator');
      setPhones(ids);
      return;
    }
    // A new sign-in must not persist when access cannot be confirmed.
    await supabaseBrowser.auth.signOut({ scope: 'local' });
    if (access === 'not-enrolled') setError('Esta conta ainda não tem um telemóvel ligado. Pede ajuda a quem gere os acessos.');
  }, [router]);

  useEffect(() => {
    let mounted = true;
    const checkSession = async () => {
      try {
        const { data: { session } } = await supabaseBrowser.auth.getSession();
        if (!mounted || !session?.user) return;
        const access = await checkAccess(session.access_token);
        if (mounted) await follow(access);
      } catch {
        if (mounted) setError('Não foi possível verificar a sessão. Tenta novamente.');
      } finally {
        if (mounted) setSessionChecking(false);
      }
    };

    checkSession();
    return () => { mounted = false; };
  }, [follow]);

  const signIn = async (email: string, password: string) => {
    setError(null);
    try {
      const { data, error: signInError } = await supabaseBrowser.auth.signInWithPassword({ email, password });
      if (signInError || !data.session) {
        setError(loginError);
        return;
      }
      const access = await checkAccess(data.session.access_token).catch(() => 'refused' as const);
      if (access === 'refused') setError(loginError);
      await follow(access);
    } catch {
      await supabaseBrowser.auth.signOut({ scope: 'local' }).catch(() => null);
      setError(loginError);
    }
  };

  const useAnotherAccount = async () => {
    await supabaseBrowser.auth.signOut({ scope: 'local' }).catch(() => null);
    setPhones([]);
    setError(null);
  };

  if (sessionChecking || redirecting) return <AdminLoading />;

  return (
    <main className="grid min-h-dvh place-items-center bg-white px-6 py-10 text-ink [font-family:var(--font-admin-sans)]">
      <div className="ph-no-capture w-full max-w-[360px]">
        <h1 className="mb-9 flex items-center gap-4">
          <span className="text-[28px] font-bold leading-tight tracking-[-0.035em]">
            Garabandal
          </span>
          <span className="border-l border-line pl-4 text-[15px] font-medium text-muted">Admin</span>
        </h1>

        {phones.length
          ? <CodeStep phones={phones} onVerified={async token => follow(await checkAccess(token))} onLeave={useAnotherAccount} />
          : <PasswordStep error={error} onSubmit={signIn} />}
      </div>
    </main>
  );
}

const Waiting = ({ children }: { children: string }) => (
  <span role="status" className="flex items-center justify-center">
    <span className="size-5 motion-reduce:hidden"><AdminSpinner /></span>
    <span className="motion-safe:sr-only">{children}</span>
  </span>
);

function PasswordStep({ error, onSubmit }: { error: string | null; onSubmit: (email: string, password: string) => Promise<void> }) {
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    setShowPassword(false);
    setBusy(true);
    await onSubmit(String(fields.get('email')).trim(), String(fields.get('password')));
    const password = form.elements.namedItem('password');
    if (password instanceof HTMLInputElement) password.value = '';
    setBusy(false);
  };

  return (
    <form method="post" onSubmit={submit} aria-busy={busy}>
      <label htmlFor="admin-email" className="mb-2 block text-[15px] font-semibold">Email</label>
      <input
        id="admin-email"
        name="email"
        type="email"
        autoComplete="username"
        required
        readOnly={busy}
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
          readOnly={busy}
          className={`${inputClass} pr-12`}
        />
        <button
          type="button"
          disabled={busy}
          onClick={() => setShowPassword(value => !value)}
          aria-label={showPassword ? 'Ocultar palavra-passe' : 'Mostrar palavra-passe'}
          className="absolute inset-y-0 right-0 grid w-12 cursor-pointer place-items-center rounded-[10px] text-muted hover:text-ink focus-visible:outline-brand"
        >
          {showPassword ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
        </button>
      </div>

      {error && <p role="alert" className="mt-4 text-[15px] font-medium text-red-700">{error}</p>}

      <button type="submit" disabled={busy} aria-busy={busy} className={submitClass}>
        {busy ? <Waiting>A entrar…</Waiting> : 'Entrar'}
      </button>
    </form>
  );
}

function CodeStep({ phones, onVerified, onLeave }: { phones: string[]; onVerified: (accessToken: string) => Promise<void>; onLeave: () => void }) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const confirm = async (value: string) => {
    if (busy || value.length !== 6) return;
    setBusy(true);
    setError(null);
    try {
      const result = await verifyCode(value, phones);
      if (result.ok) {
        await onVerified(result.accessToken);
        return;
      }
      setError(CODE_ERRORS[result.reason]);
    } catch {
      setError(CODE_ERRORS.offline);
    }
    setCode('');
    setBusy(false);
  };

  return (
    <form method="post" onSubmit={event => { event.preventDefault(); void confirm(code); }} aria-busy={busy} className={styles.step}>
      <h2 className="text-[21px] font-bold leading-tight tracking-[-0.02em]">Código do telemóvel</h2>
      <p id="admin-code-help" className="mb-6 mt-2 text-[15px] leading-[1.5] text-muted">
        Introduz o código.
      </p>

      <CodeInput
        id="admin-code" value={code} busy={busy} invalid={!!error} describedBy="admin-code-help"
        onChange={value => { setCode(value); if (value) setError(null); }} onComplete={confirm}
      />

      {error && <p role="alert" className="mt-4 text-[15px] font-medium text-red-700">{error}</p>}

      <button type="submit" disabled={busy || code.length !== 6} aria-busy={busy} className={submitClass}>
        {busy ? <Waiting>A confirmar…</Waiting> : 'Confirmar'}
      </button>
      <button type="button" disabled={busy} onClick={onLeave} className="mt-2 min-h-11 w-full cursor-pointer rounded-[10px] text-[15px]! font-semibold! text-muted transition-colors hover:text-ink focus-visible:outline-brand">
        Entrar com outra conta
      </button>
    </form>
  );
}
