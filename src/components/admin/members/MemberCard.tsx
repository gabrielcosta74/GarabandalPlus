'use client';
import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { Check, ChevronDown, ChevronUp, LoaderCircle, Mail, MessageCircle, Phone, X } from 'lucide-react';
import type { MemberDetail, MemberRow, MembersOverview } from '../../../lib/admin-members/model';
import { dayLabel, price } from '../dashboard/format';
import { Notes } from './Notes';
import { CountrySelect } from './NewMemberForm';
import { fullDay, initials, longDay, situation, whatsappLink, whatsappText } from './text';
import s from './members.module.css';

export type CardAction = 'receipt' | 'diploma' | 'end' | 'restore' | 'delete' | 'autopay';

/** O que a ficha diz primeiro: falta pagar, está em dia, saiu. */
function headline(row: MemberRow, overview: MembersOverview): [string, string] {
  const { year, deadline, steps } = overview;
  const end = steps.at(-1)!.on;
  if (row.kind === 'due') {
    const failed = row.failed ? `O pagamento de ${dayLabel(row.failed.on)} falhou. ` : '';
    return [`Falta a quota de ${year}`, failed + (row.lapsed ? `Perdeu o acesso a ${longDay(end)}.` : `Está em dia até ${longDay(deadline)} e perde o acesso no dia seguinte.`)];
  }
  if (row.kind === 'ok') return [`Quota de ${year} paga`, row.paidUntil ? `Em dia até ${fullDay(row.paidUntil)}.` : ''];
  if (row.kind === 'exempt') return [situation(row, year).main, 'Não paga quota nem recebe lembretes.'];
  if (row.kind === 'left') return ['Já não é membro', 'Volta a ser quando pagar uma quota.'];
  return ['Tem ficha, mas não é membro', 'Passa a membro quando pagar a primeira quota.'];
}

function Years({ row, detail, year }: { row: MemberRow; detail?: MemberDetail; year: number }) {
  const first = Math.min(year - 4, ...row.paidYears);
  const joined = Number(row.joinedOn?.slice(0, 4)) || year;
  const start = Math.min(joined, ...(row.paidYears.length ? row.paidYears : [year]));
  return (
    <ul className={s.years}>
      {Array.from({ length: year - Math.max(first, year - 4) + 1 }, (_, i) => Math.max(first, year - 4) + i).map((item) => {
        const paid = row.paidYears.includes(item);
        const payment = detail?.payments.find((entry) => entry.year === item && !entry.donation);
        const state = paid ? 'paid' : item < start ? 'before' : 'missing';
        return (
          <li key={item} data-state={state}>
            <i>{paid && <Check size={19} />}</i>
            <b>{item}</b>
            <small>{paid ? payment ? price(payment.amount) : 'Paga' : state === 'missing' ? item === year ? 'Falta' : 'Não pagou' : ''}</small>
          </li>
        );
      })}
    </ul>
  );
}

const FIELDS = [['telefone', 'Telefone'], ['email', 'Email'], ['address', 'Morada'], ['postal_code', 'Código postal'], ['city', 'Cidade'], ['nif', 'NIF']] as const;

function EditForm({ detail, onSave, onCancel }: {
  detail: MemberDetail;
  onSave: (changes: Record<string, string>) => Promise<void>;
  onCancel: () => void;
}) {
  const original = { ...detail.member, email: detail.member.email || '' } as unknown as Record<string, string>;
  const [values, setValues] = useState(original);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const isMember = !!detail.member.numero_socio;
  const input = (key: string, label: string, type = 'text', disabled = false) => (
    <label key={key}>{label}
      <input className={s.field} type={type} value={values[key]} disabled={disabled} autoComplete="off"
        onChange={(event) => setValues((current) => ({ ...current, [key]: event.target.value }))} />
    </label>
  );
  async function submit(event: FormEvent) {
    event.preventDefault();
    const changes = Object.fromEntries(Object.entries(values).filter(([key, value]) => value !== original[key]));
    if (!Object.keys(changes).length) return onCancel();
    setBusy(true);
    setError('');
    try {
      await onSave(changes);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Não foi possível guardar.');
      setBusy(false);
    }
  }
  return (
    <form className={s.form} onSubmit={submit}>
      {input('nome', 'Nome')}
      {FIELDS.map(([key, label]) => key === 'email' && detail.hasAccount ? (
        <label key={key}>Email
          <input className={s.field} value={values.email} disabled />
          <span className={s.hint}>É o email com que entra no site. Só a pessoa o pode mudar.</span>
        </label>
      ) : input(key, label, key === 'email' ? 'email' : 'text'))}
      <label>País
        <CountrySelect value={values.country} onChange={(country) => setValues((current) => ({ ...current, country }))} />
      </label>
      {isMember && (
        <>
          <h4>Adesão</h4>
          <label>Tipo de membro
            <select className={s.field} value={values.tipo} onChange={(event) => setValues((current) => ({ ...current, tipo: event.target.value }))}>
              <option value="regular">Regular</option>
              <option value="fundador">Fundador, não paga quota</option>
              <option value="honorifico">Honorífico, não paga quota</option>
            </select>
          </label>
          <div className={s.pair}>
            {input('numero_socio', 'Número de membro')}
            {input('data_adesao', 'Membro desde', 'date')}
          </div>
          {values.tipo === 'regular' && input('proxima_quota', 'Em dia até', 'date')}
        </>
      )}
      {error && <p role="alert" className={s.problem}>{error}</p>}
      <div className={s.buttons}>
        <button type="submit" className={`${s.pill} ${s.solid}`} disabled={busy}>{busy && <LoaderCircle size={18} className={s.spin} />}Guardar</button>
        <button type="button" className={s.pill} disabled={busy} onClick={onCancel}>Cancelar</button>
      </div>
    </form>
  );
}

export function MemberCard({ row, overview, detail, failed, onRetry, onClose, onStep, onPay, onRemind, onAction, onSave, onNote, onRemoveNote }: {
  row: MemberRow;
  overview: MembersOverview;
  detail?: MemberDetail;
  failed: boolean;
  onRetry: () => void;
  onClose: () => void;
  /** Passa para a pessoa anterior ou seguinte da lista aberta. */
  onStep: { previous?: () => void; next?: () => void };
  onPay: () => void;
  onRemind: () => void;
  onNote: (text: string) => Promise<void>;
  onRemoveNote: (id: string) => Promise<void>;
  onAction: (action: CardAction) => void;
  onSave: (changes: Record<string, string>) => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  const [title, hint] = headline(row, overview);
  const whatsapp = whatsappLink(row.phone, row.country, whatsappText(row, overview));
  const member = detail?.member;
  const quotas = detail?.payments.filter((payment) => !payment.donation) || [];
  const autopay = detail?.autopay;
  return (
    <div className={s.card}>
      <div className={s.cardTop}>
        <button type="button" className={s.round} aria-label="Fechar" onClick={onClose}><X size={19} /></button>
        <button type="button" className={s.round} aria-label="Pessoa anterior" disabled={!onStep.previous} onClick={onStep.previous}><ChevronUp size={20} /></button>
        <button type="button" className={s.round} aria-label="Pessoa seguinte" disabled={!onStep.next} onClick={onStep.next}><ChevronDown size={20} /></button>
      </div>
      <div className={s.person}>
        <span className={s.face} aria-hidden="true">{initials(row.name)}</span>
        <div>
          <h2>{row.name}</h2>
          <p>{row.number ? `Membro n.º ${row.number}${row.joinedOn ? `, desde ${row.joinedOn.slice(0, 4)}` : ''}` : 'Sem número de membro'}</p>
        </div>
      </div>

      <section className={s.now} data-kind={row.kind}>
        <h3>{title}</h3>
        <p>{hint}</p>
        <div className={s.buttons}>
          {row.kind !== 'ok' && row.kind !== 'exempt' && (
            <button type="button" className={`${s.pill} ${s.solid}`} onClick={onPay}>Registar pagamento</button>
          )}
          {whatsapp && <a className={s.pill} href={whatsapp} target="_blank" rel="noreferrer"><MessageCircle size={18} />WhatsApp</a>}
          {row.phone && <a className={s.round} href={`tel:${row.phone.replace(/[^\d+]/g, '')}`} aria-label={`Telefonar para ${row.phone}`}><Phone size={18} /></a>}
          {row.email && <a className={s.round} href={`mailto:${row.email}`} aria-label={`Escrever para ${row.email}`}><Mail size={18} /></a>}
        </div>
      </section>

      {row.kind === 'due' && detail?.notes && <Notes detail={detail} due onAdd={onNote} onRemove={onRemoveNote} />}

      {(row.kind === 'due' || row.kind === 'ok' || row.kind === 'left') && (
        <section className={s.part}>
          <h3>Quotas</h3>
          <Years row={row} detail={detail} year={overview.year} />
        </section>
      )}

      {!detail ? (
        failed ? (
          <p role="alert" className={s.part}>Não foi possível abrir o resto da ficha. <button type="button" className={s.link} onClick={onRetry}>Tentar outra vez</button></p>
        ) : <div role="status" aria-label="A carregar" className={s.wait}><span /><span /><span /></div>
      ) : (
        <>
          {autopay && autopay.status !== 'stopped' && (
            <section className={s.part}>
              <header><h3>Renovação automática</h3>
                {autopay.status === 'active' && <button type="button" className={s.link} onClick={() => onAction('autopay')}>Desligar</button>}
              </header>
              <p>{autopay.status === 'stopping' ? 'A desligar. Falta a Reduniq confirmar.'
                : `${autopay.card || 'Cartão guardado'}${autopay.chargeOn ? `, cobra a ${fullDay(autopay.chargeOn)}` : ''}`}</p>
            </section>
          )}

          {quotas.length > 0 && (
            <section className={s.part}>
              <h3>Pagamentos</h3>
              <ul className={s.rows}>
                {quotas.map((payment) => (
                  <li key={payment.id}>
                    <span>{payment.year ? `Quota de ${payment.year}` : 'Quota'}<small>{[payment.method, payment.on && dayLabel(payment.on)].filter(Boolean).join(', ')}</small></span>
                    <span><b>{price(payment.amount)}</b>
                      {payment.invoice && <small data-late={payment.invoice.state === 'problem' || undefined}>
                        {payment.invoice.number ? payment.invoice.url
                          ? <a href={payment.invoice.url} target="_blank" rel="noreferrer">{payment.invoice.number}</a> : payment.invoice.number
                          : payment.invoice.state === 'problem' ? <Link href="/admin/faturacao">Fatura por tratar</Link> : 'Fatura a caminho'}
                      </small>}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className={s.part}>
            <header><h3>Dados</h3>{!editing && <button type="button" className={s.link} onClick={() => setEditing(true)}>Editar</button>}</header>
            {editing ? (
              <EditForm detail={detail} onCancel={() => setEditing(false)} onSave={async (changes) => { await onSave(changes); setEditing(false); }} />
            ) : (
              <ul className={s.rows}>
                {FIELDS.map(([key, label]) => {
                  const value = member![key];
                  const missing = !value && key !== 'nif';
                  return <li key={key}><span>{label}</span><span data-late={missing || undefined}>{value || (missing ? 'Falta' : 'Não deu')}</span></li>;
                })}
                <li><span>País</span><span data-late={!row.country || undefined}>{row.country || 'Falta'}</span></li>
              </ul>
            )}
          </section>

          <section className={s.part}>
            <h3>Também connosco</h3>
            <ul className={s.rows}>
              <li><span>Peregrinações</span><span>{detail.pilgrimages.length ? detail.pilgrimages.join(', ') : 'Nenhuma'}</span></li>
              <li><span>Donativos</span><span>{detail.donations.count ? `${price(detail.donations.total)}${detail.donations.count > 1 ? `, em ${detail.donations.count} vezes` : ''}` : 'Nenhum'}</span></li>
              <li><span>Última visita</span><span>{!detail.hasAccount ? 'Não tem conta no site' : detail.lastSeen ? fullDay(detail.lastSeen) : 'Nunca entrou'}</span></li>
            </ul>
          </section>

          {!(row.kind === 'due' && detail.notes) && <Notes detail={detail} due={false} onAdd={onNote} onRemove={onRemoveNote} />}

          <div className={`${s.part} ${s.buttons}`}>
            {row.kind === 'due' && row.email && !row.autopay && <button type="button" className={s.pill} onClick={onRemind}>Enviar lembrete</button>}
            {row.number && row.email && row.kind !== 'left' && <button type="button" className={s.pill} onClick={() => onAction('diploma')}>Enviar diploma</button>}
            {row.email && quotas.length > 0 && <button type="button" className={s.pill} onClick={() => onAction('receipt')}>Reenviar recibo</button>}
            {detail.canRestore && <button type="button" className={s.pill} onClick={() => onAction('restore')}>Repor adesão</button>}
            {row.number && row.kind !== 'left' && <button type="button" className={`${s.pill} ${s.danger}`} onClick={() => onAction('end')}>Terminar adesão</button>}
            {detail.canDelete && <button type="button" className={`${s.pill} ${s.danger}`} onClick={() => onAction('delete')}>Apagar ficha</button>}
          </div>
        </>
      )}
    </div>
  );
}
