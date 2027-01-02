'use client';
import { useEffect, useState } from 'react';
import { Check, Clock3, LoaderCircle } from 'lucide-react';
import { civilDay } from '../../../lib/admin-dashboard/model';
import { REMINDER_GAP_DAYS, reminderTargets, type MemberRow, type MembersOverview } from '../../../lib/admin-members/model';
import { longDay } from './text';
import s from './members.module.css';

export type RemindResult = { id: string; result: 'sent' | 'already' | 'not_due' | 'failed' };
const people = (count: number) => (count === 1 ? '1 pessoa' : `${count} pessoas`);

/** Mostra quem recebe e quem fica de fora antes de sair qualquer email. */
export function RemindForm({ rows, overview, onPreview, onSend, onBusy, onDone }: {
  rows: MemberRow[];
  overview: MembersOverview;
  onPreview: (id: string) => Promise<{ subject: string; html: string }>;
  onSend: (ids: string[], onProgress: (done: number) => void) => Promise<RemindResult[]>;
  onBusy: (busy: boolean) => void;
  onDone: (text: string) => void;
}) {
  // A lista fica como estava ao abrir: atualizar a página a meio não muda quem foi escolhido.
  const [targets, setTargets] = useState(() => reminderTargets(rows));
  const [again, setAgain] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [mail, setMail] = useState<{ subject: string; html: string } | 'loading' | null>(null);
  const chosen = again ? [...targets.ready, ...targets.recent] : targets.ready;
  const next = overview.steps.find((step) => step.on > civilDay(new Date()) && step.kind !== 'end');
  const busy = progress !== null;
  const first = chosen[0];
  useEffect(() => setMail(null), [first?.id]);

  async function send() {
    setError('');
    setProgress(0);
    onBusy(true);
    try {
      const results = await onSend(chosen.map((row) => row.id), setProgress);
      const failed = new Set(results.filter((item) => item.result === 'failed').map((item) => item.id));
      const sent = results.filter((item) => item.result === 'sent').length;
      if (!failed.size) return onDone(sent ? `Lembrete enviado a ${people(sent)}` : 'Hoje já tinham recebido o lembrete');
      setTargets({ ...targets, ready: chosen.filter((row) => failed.has(row.id)), recent: [] });
      setError(`${sent ? `Enviado a ${people(sent)}. ` : ''}Não saiu para ${people(failed.size)}. Podes tentar outra vez só com ${failed.size === 1 ? 'essa' : 'essas'}.`);
    } catch (problem) {
      setError(`${problem instanceof Error ? problem.message : 'Os lembretes não saíram.'} Quem já recebeu hoje não recebe outra vez.`);
    } finally {
      setProgress(null);
      onBusy(false);
    }
  }
  const left = [
    [targets.noEmail.length, 'sem email'],
    [targets.autopay.length, 'com renovação automática'],
    [targets.notDue.length, 'sem quota por pagar'],
  ].filter(([count]) => count) as [number, string][];
  return (
    <div className={s.form}>
      <ul className={s.soft}>
        <li><Check size={18} data-good={chosen.length > 0 || undefined} />{chosen.length ? `${people(chosen.length)} ${chosen.length === 1 ? 'recebe' : 'recebem'} o email da quota de ${overview.year}` : 'Ninguém recebe o email'}</li>
        {targets.recent.length > 0 && (
          <li>
            <label className={s.check}>
              <input type="checkbox" checked={again} disabled={busy} onChange={(event) => setAgain(event.target.checked)} />
              Incluir {people(targets.recent.length)} com um aviso nos últimos {REMINDER_GAP_DAYS} dias
            </label>
          </li>
        )}
        {left.map(([count, why]) => <li key={why}><Clock3 size={18} />{people(count)} de fora, {why}</li>)}
        {next && <li><Clock3 size={18} />O próximo aviso automático sai a {longDay(next.on)}</li>}
      </ul>
      {first && (mail && mail !== 'loading' ? (
        <div className={s.mail}>
          <p><b>{mail.subject}</b></p>
          <iframe title="Email" srcDoc={mail.html} sandbox="" />
        </div>
      ) : (
        <button type="button" className={s.link} disabled={mail === 'loading'} onClick={async () => {
          setMail('loading');
          try {
            setMail(await onPreview(first.id));
          } catch {
            setMail(null);
            setError('Não foi possível mostrar o email.');
          }
        }}>{mail === 'loading' ? 'A abrir…' : 'Ver o email'}</button>
      ))}
      {error && <p role="alert" className={s.problem}>{error}</p>}
      <button type="button" className={`${s.pill} ${s.solid} ${s.wide}`} disabled={!chosen.length || busy} onClick={send}>
        {busy && <LoaderCircle size={18} className={s.spin} />}
        <span aria-live="polite">{busy ? `A enviar, ${progress} de ${chosen.length}` : chosen.length ? `Enviar a ${people(chosen.length)}` : 'Enviar'}</span>
      </button>
    </div>
  );
}
