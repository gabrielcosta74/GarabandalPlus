"use client";

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { LoaderCircle } from 'lucide-react';

import { supabaseBrowser } from '../../../lib/supabase-browser';
import ReaderView from './ReaderView';
import { adminFetch } from './useLedger';
import { Button, Card } from './ui';

const INPUT = 'h-12 w-full rounded-xl bg-zinc-900/[0.04] px-4 text-[16px] text-zinc-900 outline-none transition placeholder:text-zinc-400 focus:bg-white focus:shadow-[0_0_0_1px_rgba(9,9,11,0.08),0_0_0_4px_rgba(9,9,11,0.05)]';

type State = { name: 'checking' } | { name: 'email' } | { name: 'code' } | { name: 'in'; email: string; admin: boolean };

/** Sign in with an emailed code; the server decides who may read. */
export default function ReaderGate() {
  const [state, setState] = useState<State>({ name: 'checking' });
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const check = useCallback(async () => {
    const { data: { session } } = await supabaseBrowser.auth.getSession();
    if (!session) { setState({ name: 'email' }); return; }
    try {
      const access = await adminFetch('/api/admin/contabilidade/acesso') as { email: string; role: string };
      setState({ name: 'in', email: access.email, admin: access.role === 'admin' });
    } catch (accessError) {
      setError(accessError instanceof Error ? accessError.message : 'Não foi possível verificar o acesso.');
      setState({ name: 'email' });
    }
  }, []);
  useEffect(() => { void check(); }, [check]);

  const askCode = async () => {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch('/api/contabilista/codigo', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email }),
      });
      const body = await response.json().catch(() => null);
      if (!response.ok) throw new Error(body?.error || 'Não foi possível enviar o código.');
      setCode('');
      setState({ name: 'code' });
    } catch (sendError) {
      setError(sendError instanceof Error ? sendError.message : 'Não foi possível enviar o código.');
    } finally {
      setBusy(false);
    }
  };

  const enter = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const { error: codeError } = await supabaseBrowser.auth.verifyOtp({ email: email.trim().toLowerCase(), token: code.trim(), type: 'email' });
    if (codeError) setError('O código não está certo ou já expirou.');
    else await check();
    setBusy(false);
  };

  const logout = async () => {
    await supabaseBrowser.auth.signOut({ scope: 'local' });
    setEmail('');
    setState({ name: 'email' });
  };

  if (state.name === 'in') return <ReaderView email={state.email} onLogout={state.admin ? undefined : () => void logout()} />;
  if (state.name === 'checking') {
    return <div className="flex min-h-screen items-center justify-center"><LoaderCircle className="h-6 w-6 animate-spin text-zinc-400" aria-label="A verificar a sessão" /></div>;
  }

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <Card className="w-full max-w-[400px] border-0! p-7">
        <h1 className="text-[28px] font-bold tracking-[-0.025em] text-zinc-900">Contabilidade</h1>
        <p className="mt-1 text-zinc-500">
          {state.name === 'email' ? 'Apostolado de Garabandal. Entra com o teu email, sem palavra-passe.' : `Se ${email.trim()} tiver acesso, recebe um código de 6 dígitos dentro de instantes.`}
        </p>
        {state.name === 'email' ? (
          <form className="mt-6 space-y-3" onSubmit={event => { event.preventDefault(); void askCode(); }}>
            <input type="email" required autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} placeholder="O teu email" aria-label="Email" className={INPUT} />
            {error && <p role="alert" className="font-medium text-rose-700">{error}</p>}
            <Button type="submit" variant="primary" size="lg" className="w-full" disabled={busy}>{busy && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden />} Receber código</Button>
          </form>
        ) : (
          <form className="mt-6 space-y-3" onSubmit={event => void enter(event)}>
            <input autoFocus required inputMode="numeric" autoComplete="one-time-code" maxLength={6} pattern="[0-9]{6}" value={code} onChange={event => setCode(event.target.value.replace(/\D/g, ''))} placeholder="000000" aria-label="Código" className={`${INPUT} text-center text-[22px] tracking-[0.35em]`} />
            {error && <p role="alert" className="font-medium text-rose-700">{error}</p>}
            <Button type="submit" variant="primary" size="lg" className="w-full" disabled={busy || code.length !== 6}>{busy && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden />} Entrar</Button>
            <div className="flex justify-between">
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => { setError(null); setState({ name: 'email' }); }}>Mudar email</Button>
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => void askCode()}>Enviar outro</Button>
            </div>
          </form>
        )}
      </Card>
    </div>
  );
}
