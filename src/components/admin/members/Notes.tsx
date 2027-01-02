'use client';
import { useState } from 'react';
import { ArrowUp, X } from 'lucide-react';
import type { MemberDetail } from '../../../lib/admin-members/model';
import { dayLabel } from '../dashboard/format';
import s from './members.module.css';

const QUICK = ['Enviei WhatsApp', 'Falei por telefone', 'Vai pagar', 'Não quer renovar'];

/** Conversas, notas e avisos por ordem. Um toque chega para as notas do costume. */
export function Notes({ detail, due, onAdd, onRemove }: {
  detail: MemberDetail;
  due: boolean;
  onAdd: (text: string) => Promise<void>;
  onRemove: (id: string) => Promise<void>;
}) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const run = async (job: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await job();
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Não foi possível guardar.');
    } finally {
      setBusy(false);
    }
  };
  const items = [
    ...(detail.notes || []).map((note) => ({ ...note, note: true })),
    ...detail.history.map((item, index) => ({ id: `h${index}`, on: item.on, text: item.text, author: '', note: false })),
  ].sort((a, b) => b.on.localeCompare(a.on));
  if (!detail.notes && !items.length) return null;
  const year = String(new Date().getFullYear());
  return (
    <section className={s.part}>
      <h3>{detail.notes ? 'Conversas e notas' : 'Histórico'}</h3>
      {detail.notes && (
        <>
          <form className={s.write} onSubmit={(event) => { event.preventDefault(); if (text.trim()) void run(async () => { await onAdd(text); setText(''); }); }}>
            <input value={text} maxLength={1000} placeholder="Escrever uma nota" aria-label="Escrever uma nota" onChange={(event) => setText(event.target.value)} />
            <button type="submit" aria-label="Guardar nota" disabled={busy || !text.trim()}><ArrowUp size={18} /></button>
          </form>
          {due && (
            <div className={s.quick}>
              {QUICK.map((quick) => <button key={quick} type="button" disabled={busy} onClick={() => void run(() => onAdd(quick))}>{quick}</button>)}
            </div>
          )}
        </>
      )}
      {error && <p role="alert" className={s.problem}>{error}</p>}
      <ul className={s.log}>
        {items.map((item) => (
          <li key={item.id} data-note={item.note || undefined}>
            <span>{dayLabel(item.on)}{item.on.slice(0, 4) !== year && ` ${item.on.slice(0, 4)}`}</span>
            <span>{item.text}</span>
            {item.note && <button type="button" aria-label={`Apagar a nota «${item.text}»`} disabled={busy} onClick={() => void run(() => onRemove(item.id))}><X size={16} /></button>}
          </li>
        ))}
      </ul>
    </section>
  );
}
