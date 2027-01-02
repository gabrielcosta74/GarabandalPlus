'use client';
import { useState, type FormEvent } from 'react';
import { Check, Clock3, LoaderCircle } from 'lucide-react';
import { civilDay } from '../../../lib/admin-dashboard/model';
import { coverageEnd, MANUAL_METHODS, payableYears, type ManualMethod, type MemberRow } from '../../../lib/admin-members/model';
import { price } from '../dashboard/format';
import { fullDay } from './text';
import s from './members.module.css';

export type QuotaValues = { year: number; paidOn: string; amount: number; method: ManualMethod; note: string; sendReceipt: boolean };

const USUAL_FEE = '25';

export function QuotaForm({ row, password, onSubmit, onBusy }: {
  row: MemberRow;
  /** Palavra-passe de uma conta acabada de criar: só aparece esta vez. */
  password?: string | null;
  onSubmit: (values: QuotaValues) => Promise<void>;
  onBusy: (busy: boolean) => void;
}) {
  const today = civilDay(new Date());
  const [method, setMethod] = useState<ManualMethod>('bank_transfer');
  const [amount, setAmount] = useState(USUAL_FEE);
  const [paidOn, setPaidOn] = useState(today);
  const [picked, setPicked] = useState<number | null>(null);
  const [note, setNote] = useState('');
  const [receipt, setReceipt] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const years = paidOn ? payableYears(paidOn, row.paidUntil) : [];
  const year = picked && years.includes(picked) ? picked : years[0];
  const value = Number(amount.replace(',', '.'));
  const valid = Number.isFinite(value) && value > 0 && !!year && paidOn <= today;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!valid || busy) return;
    setBusy(true);
    onBusy(true);
    setError('');
    try {
      await onSubmit({ year, paidOn, amount: value, method, note, sendReceipt: receipt && !!row.email });
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Não foi possível registar. Tenta outra vez.');
      setBusy(false);
    } finally {
      onBusy(false);
    }
  }
  return (
    <form onSubmit={submit} className={s.form}>
      {password && (
        <div className={s.soft}>
          <p>Ficha criada. A palavra-passe provisória só aparece agora:</p>
          <p className={s.secret}>{password}</p>
        </div>
      )}
      <fieldset>
        <legend>Como pagou</legend>
        <div className={s.choices}>
          {MANUAL_METHODS.map(([key, label]) => (
            <button key={key} type="button" aria-pressed={method === key} onClick={() => setMethod(key)}>{label}</button>
          ))}
        </div>
      </fieldset>
      <div className={s.pair}>
        <label>Valor em euros
          <input className={s.field} inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} />
        </label>
        <label>Recebido a
          <input className={s.field} type="date" max={today} value={paidOn} onChange={(event) => setPaidOn(event.target.value)} />
        </label>
      </div>
      {years.length > 1 && (
        <fieldset>
          <legend>Quota de</legend>
          <div className={s.choices}>
            {years.map((item) => <button key={item} type="button" aria-pressed={item === year} onClick={() => setPicked(item)}>{item}</button>)}
          </div>
        </fieldset>
      )}
      <label>Nota, se for preciso
        <input className={s.field} value={note} maxLength={300} onChange={(event) => setNote(event.target.value)} />
      </label>
      <ul className={s.soft}>
        {year ? (
          <li><Check size={18} data-good />Quota de {year}, em dia até {fullDay(coverageEnd(year))}</li>
        ) : (
          <li><Clock3 size={18} data-late />Nesse dia não há nenhuma quota por pagar</li>
        )}
        {!row.number && <li><Check size={18} data-good />Passa a membro, com número{row.email ? ' e diploma' : ''}</li>}
        <li>
          {row.email ? (
            <label className={s.check}>
              <input type="checkbox" checked={receipt} onChange={(event) => setReceipt(event.target.checked)} />
              Enviar o recibo para {row.email}
            </label>
          ) : <><Clock3 size={18} data-late />Sem email, não recebe o recibo</>}
        </li>
        <li><Clock3 size={18} />A fatura faz-se à mão na FACT.pt</li>
      </ul>
      {error && <p role="alert" className={s.problem}>{error}</p>}
      <button type="submit" className={`${s.pill} ${s.solid} ${s.wide}`} disabled={!valid || busy}>
        {busy && <LoaderCircle size={18} className={s.spin} />}
        {valid ? `Registar ${price(value)}` : 'Registar'}
      </button>
    </form>
  );
}
