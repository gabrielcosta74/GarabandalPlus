'use client';
import { useMemo, useState, type FormEvent } from 'react';
import { LoaderCircle } from 'lucide-react';
import { likelySame, type MemberRow } from '../../../lib/admin-members/model';
import { listCountryOptions } from '../../../lib/country-utils';
import s from './members.module.css';

export type NewMember = { nome: string; telefone: string; email: string; country: string };

export function CountrySelect({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const options = useMemo(() => listCountryOptions('pt-PT'), []);
  return (
    <select className={s.field} value={value} onChange={(event) => onChange(event.target.value)}>
      {!value && <option value="">Escolher</option>}
      {options.map((option) => <option key={option.code} value={option.code}>{option.label}</option>)}
    </select>
  );
}

export function NewMemberForm({ rows, onSubmit, onOpen, onBusy }: {
  rows: MemberRow[];
  onSubmit: (values: NewMember) => Promise<void>;
  onOpen: (id: string) => void;
  onBusy: (busy: boolean) => void;
}) {
  const [values, setValues] = useState<NewMember>({ nome: '', telefone: '', email: '', country: 'PT' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (key: keyof NewMember) => (value: string) => setValues((current) => ({ ...current, [key]: value }));
  const same = likelySame(rows, { name: values.nome, email: values.email, phone: values.telefone }).slice(0, 3);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    onBusy(true);
    setError('');
    try {
      await onSubmit(values);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Não foi possível criar a ficha.');
      setBusy(false);
    } finally {
      onBusy(false);
    }
  }
  return (
    <form onSubmit={submit} className={s.form}>
      <label>Nome completo
        <input className={s.field} required autoFocus autoComplete="off" value={values.nome} onChange={(event) => set('nome')(event.target.value)} />
      </label>
      <div className={s.pair}>
        <label>Telefone, com indicativo
          <input className={s.field} inputMode="tel" placeholder="+351" autoComplete="off" value={values.telefone} onChange={(event) => set('telefone')(event.target.value)} />
        </label>
        <label>País
          <CountrySelect value={values.country} onChange={set('country')} />
        </label>
      </div>
      <label>Email, se tiver
        <input className={s.field} type="email" autoComplete="off" value={values.email} onChange={(event) => set('email')(event.target.value)} />
      </label>
      {same.length > 0 ? (
        <div className={s.soft}>
          <p><b>Esta pessoa já pode ter ficha</b></p>
          {same.map((row) => (
            <p key={row.id} className={s.same}>
              <span>{row.name}{row.number ? `, n.º ${row.number}` : ''}</span>
              <button type="button" className={s.link} onClick={() => onOpen(row.id)}>Abrir ficha</button>
            </p>
          ))}
        </div>
      ) : (
        <p className={s.hint}>{values.email ? 'Cria a conta no site e envia o email de boas-vindas. ' : ''}O número de membro é dado com a primeira quota.</p>
      )}
      {error && <p role="alert" className={s.problem}>{error}</p>}
      <button type="submit" className={`${s.pill} ${s.solid} ${s.wide}`} disabled={busy || !values.nome.trim()}>
        {busy && <LoaderCircle size={18} className={s.spin} />}
        {same.length ? 'É outra pessoa, continuar' : 'Continuar para o pagamento'}
      </button>
    </form>
  );
}
