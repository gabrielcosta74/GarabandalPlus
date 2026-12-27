'use client';

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { authenticators, CODE_ERRORS, verifyCode, type Authenticator } from '../../../lib/admin-factors';
import { supabaseBrowser } from '../../../lib/supabase-browser';
import { BUTTON, FIELD, FONT } from '../transaction-style';
import CodeInput from './CodeInput';
import SetupCode from './SetupCode';
import styles from './security.module.css';

export type SecurityAction = { type: 'add' } | { type: 'remove'; phone: Authenticator } | { type: 'sessions' } | { type: 'password' };

export const PRIMARY = 'h-11 cursor-pointer whitespace-nowrap rounded-[10px] bg-ink px-4 font-semibold! text-white outline-none transition-colors hover:bg-ink-soft focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-40';
const DANGER = PRIMARY.replace('bg-ink ', 'bg-red-700 ').replace('hover:bg-ink-soft', 'hover:bg-red-800');
const INPUT = `${FIELD} mt-2 h-12 w-full font-normal`;
const MIN_PASSWORD = 12;

const TITLES = { add: 'Ligar telemóvel', sessions: 'Terminar as outras sessões?', password: 'Mudar a palavra-passe' };
const GENERIC = 'Não foi possível concluir. Confirma a ligação à internet e tenta outra vez.';

type Setup = { id: string; uri: string; secret: string };
type Props = { action: SecurityAction; phones: Authenticator[]; onClose: () => void; onDone: (message: string) => void };

/** Removes setups that were started and never confirmed. A confirmed phone is never touched. */
async function discardUnfinished() {
  const { data } = await supabaseBrowser.auth.mfa.listFactors();
  for (const factor of data?.all ?? []) {
    if (factor.factor_type === 'totp' && factor.status === 'unverified') await supabaseBrowser.auth.mfa.unenroll({ factorId: factor.id });
  }
}

const endOtherSessions = async () => {
  const { error } = await supabaseBrowser.auth.signOut({ scope: 'others' });
  if (error) throw error;
};

export default function SecurityDialog({ action, phones, onClose, onDone }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [name, setName] = useState('');
  const [setup, setSetup] = useState<Setup | null>(null);
  const [linked, setLinked] = useState(false);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<{ text: string; code?: boolean } | null>(null);

  const others = action.type === 'remove' ? phones.filter(phone => phone.id !== action.phone.id) : phones;
  const asksCode = !!setup || action.type === 'remove' || (action.type === 'password' && phones.length > 0);

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  const close = async () => {
    if (busy) return;
    if (linked) return onDone(`${name.trim()} já serve para entrar.`);
    if (setup) {
      setBusy(true);
      await discardUnfinished().catch(() => null);
    }
    onClose();
  };

  /** True when the code belongs to one of these phones; otherwise explains why not. */
  const confirmCode = async (value: string, factorIds: string[]) => {
    const result = await verifyCode(value, factorIds);
    if (!result.ok) {
      setCode('');
      setProblem({ text: CODE_ERRORS[result.reason], code: true });
    }
    return result.ok;
  };

  const run = async (work: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    try {
      await work();
    } catch {
      setProblem({ text: GENERIC });
    } finally {
      setBusy(false);
    }
  };

  const startSetup = () => run(async () => {
    const label = name.trim();
    if (phones.some(phone => phone.name.toLowerCase() === label.toLowerCase())) {
      setProblem({ text: 'Já há um telemóvel com esse nome. Escolhe outro.' });
      return;
    }
    await discardUnfinished();
    const { data, error } = await supabaseBrowser.auth.mfa.enroll({ factorType: 'totp', issuer: 'Garabandal Admin', friendlyName: label });
    if (error) throw error;
    setSetup({ id: data.id, uri: data.totp.uri, secret: data.totp.secret });
  });

  const finishSetup = (value: string) => run(async () => {
    if (setup && await confirmCode(value, [setup.id])) setLinked(true);
  });

  const remove = (phone: Authenticator) => run(async () => {
    if (!await confirmCode(code, others.map(other => other.id))) return;
    // Read again: the other phone may have been removed in another window.
    if (!(await authenticators()).some(current => current.id !== phone.id)) {
      setProblem({ text: 'Este é o único telemóvel ligado. Liga outro antes de o remover.' });
      return;
    }
    const { error } = await supabaseBrowser.auth.mfa.unenroll({ factorId: phone.id });
    if (error) throw error;
    onDone(`${phone.name} já não serve para entrar.`);
  });

  const changePassword = () => run(async () => {
    if (phones.length && !await confirmCode(code, phones.map(phone => phone.id))) return;
    const { error } = await supabaseBrowser.auth.updateUser({ password });
    if (error) {
      setCode('');
      if (error.code === 'same_password') return setProblem({ text: 'Essa já é a palavra-passe atual. Escolhe outra.' });
      if (error.code === 'weak_password') return setProblem({ text: 'Essa palavra-passe é fácil de adivinhar. Escolhe outra.' });
      if (error.code === 'reauthentication_needed') return setProblem({ text: 'Já entraste há algum tempo. Sai, volta a entrar e tenta outra vez.' });
      throw error;
    }
    // The new password is already saved, so a failure here needs its own message.
    const ended = await endOtherSessions().then(() => true, () => false);
    onDone(ended ? 'Palavra-passe mudada. As outras sessões terminaram.' : 'Palavra-passe mudada. Não foi possível terminar as outras sessões: tenta em «Terminar as outras sessões».');
  });

  const endSessions = () => run(async () => {
    await endOtherSessions();
    onDone('As outras sessões terminaram.');
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (linked) void close();
    else if (action.type === 'sessions') void endSessions();
    else if (action.type === 'password') void changePassword();
    else if (action.type === 'remove') void remove(action.phone);
    else if (setup) void finishSetup(code);
    else void startSetup();
  };

  const codeField = (onComplete: (value: string) => void) => (
    <CodeInput
      id="security-code" value={code} busy={busy} invalid={!!problem?.code} describedBy="security-code-help"
      onChange={value => { setCode(value); if (value && problem?.code) setProblem(null); }} onComplete={onComplete}
    />
  );

  const footer = (label: string, className: string, ready = true) => (
    <div className="mt-7 flex justify-end gap-2">
      <button type="button" disabled={busy} onClick={close} className={BUTTON}>Cancelar</button>
      <button type="submit" disabled={busy || !ready || (asksCode && code.length !== 6)} className={className}>{busy ? 'Um momento…' : label}</button>
    </div>
  );

  let title = action.type === 'remove' ? `Remover ${action.phone.name}?` : TITLES[action.type];
  let body: ReactNode;

  if (linked) {
    title = 'Telemóvel ligado';
    body = (
      <div className={`${styles.step} text-center`}>
        <span className="mx-auto mb-5 grid size-14 place-items-center rounded-full bg-brand text-white">
          <svg aria-hidden="true" viewBox="0 0 24 24" className={`${styles.tick} size-7`} fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
        </span>
        <h2 id="security-title" className="text-[21px] font-bold tracking-[-0.02em]">{title}</h2>
        <p className="mt-2 text-muted">A partir de agora, o código de <strong className="font-semibold text-ink">{name.trim()}</strong> também serve para entrar no admin.</p>
        <button autoFocus type="submit" className={`${PRIMARY} mt-7 w-full`}>Concluir</button>
      </div>
    );
  } else if (setup) {
    body = (
      <div className={styles.step}>
        <p className="mb-5 mt-2 text-muted">Abre o Google Authenticator nesse telemóvel, toca em <strong className="font-semibold text-ink">+</strong> e lê este código.</p>
        <SetupCode uri={setup.uri} secret={setup.secret} />
        <p id="security-code-help" className="mb-2.5 mt-5 font-semibold">Escreve os seis dígitos que apareceram</p>
        {codeField(value => void finishSetup(value))}
      </div>
    );
  } else if (action.type === 'add') {
    body = (
      <>
        <p className="mt-2 text-muted">Dá-lhe um nome, para saberes de quem é.</p>
        <label className="mt-5 block font-semibold">Nome
          <input autoFocus value={name} onChange={event => setName(event.target.value)} readOnly={busy} required maxLength={40} autoComplete="off" placeholder="Telemóvel do pai" className={`${INPUT} placeholder:text-muted/80`} />
        </label>
      </>
    );
  } else if (action.type === 'remove') {
    body = (
      <>
        <p id="security-code-help" className="mb-5 mt-2 text-muted">Deixa de servir para entrar. Para confirmar, escreve o código de {others.length === 1 ? <strong className="font-semibold text-ink">{others[0].name}</strong> : 'outro telemóvel ligado'}.</p>
        {codeField(() => undefined)}
      </>
    );
  } else if (action.type === 'password') {
    body = (
      <>
        <p className="mt-2 text-muted">As outras sessões terminam. Quem usa esta conta vai precisar da palavra-passe nova.</p>
        <input type="text" name="username" autoComplete="username" hidden readOnly />
        <label className="mt-5 block font-semibold" htmlFor="security-password">Palavra-passe nova</label>
        <div className="relative">
          <input autoFocus id="security-password" type={showPassword ? 'text' : 'password'} value={password} onChange={event => setPassword(event.target.value)} readOnly={busy} required minLength={MIN_PASSWORD} autoComplete="new-password" aria-describedby="security-password-help" className={`${INPUT} pr-12`} />
          <button type="button" onClick={() => setShowPassword(value => !value)} aria-label={showPassword ? 'Ocultar palavra-passe' : 'Mostrar palavra-passe'} className="absolute bottom-0 right-0 grid h-12 w-12 cursor-pointer place-items-center rounded-[10px] text-muted hover:text-ink focus-visible:outline-brand">
            {showPassword ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
          </button>
        </div>
        <p id="security-password-help" className="mt-2 text-sm text-muted">Pelo menos {MIN_PASSWORD} caracteres.</p>
        {phones.length > 0 && (
          <>
            <p id="security-code-help" className="mb-2.5 mt-5 font-semibold">Código do telemóvel</p>
            {codeField(() => undefined)}
          </>
        )}
      </>
    );
  } else {
    body = <p className="mt-2 text-muted">Só este navegador continua ligado. Nos outros, e na aplicação do telemóvel com esta conta, é preciso voltar a entrar.</p>;
  }

  return (
    <dialog
      ref={dialog} aria-labelledby="security-title" aria-busy={busy}
      onCancel={event => { event.preventDefault(); void close(); }}
      className={`ph-no-capture ${FONT} m-auto max-h-[94dvh] w-[calc(100%-32px)] max-w-[420px] overflow-y-auto overscroll-contain rounded-2xl bg-white p-0 text-[15px] leading-[1.5] text-ink shadow-[0_24px_70px_-12px_rgba(15,27,51,0.35)] transition-[transform,opacity] duration-200 ease-out backdrop:bg-ink/30 motion-reduce:transition-none starting:open:translate-y-3 starting:open:opacity-0`}
    >
      <form method="post" onSubmit={submit} className="p-6 sm:p-8">
        {!linked && <h2 id="security-title" className="text-[21px] font-bold leading-tight tracking-[-0.02em] [overflow-wrap:anywhere]">{title}</h2>}
        {body}
        {problem && <p role="alert" className="mt-4 font-medium text-red-700">{problem.text}</p>}
        {!linked && (
          setup ? footer('Confirmar', PRIMARY)
            : action.type === 'add' ? footer('Continuar', PRIMARY, !!name.trim())
              : action.type === 'remove' ? footer('Remover', DANGER)
                : action.type === 'password' ? footer('Guardar', PRIMARY, password.length >= MIN_PASSWORD)
                  : footer('Terminar sessões', PRIMARY)
        )}
      </form>
    </dialog>
  );
}
