'use client';
import { memo } from 'react';
import { Check, HandCoins, MessageCircle } from 'lucide-react';
import type { MemberRow, MembersOverview } from '../../../lib/admin-members/model';
import { dayLabel } from '../dashboard/format';
import { initials, situation, whatsappLink, whatsappText } from './text';
import s from './members.module.css';

/** Uma pessoa na lista. Clicar na linha abre a ficha; clicar nas iniciais escolhe-a. */
export const MemberListRow = memo(function MemberListRow({ row, overview, dueList, chosen, onChoose, onOpen, onPay }: {
  row: MemberRow;
  overview: MembersOverview;
  dueList: boolean;
  chosen: boolean;
  onChoose: (id: string) => void;
  onOpen: (id: string) => void;
  onPay: (id: string) => void;
}) {
  const line = situation(row, overview.year, dueList);
  const whatsapp = whatsappLink(row.phone, row.country, whatsappText(row, overview));
  const note = row.lastNote && row.lastNote.on > (row.lastReminder || '') ? row.lastNote : null;
  const [label, when] = row.kind === 'due' && note ? [note.text, dayLabel(note.on)]
    : row.kind === 'due' && row.lastReminder ? ['Lembrete', dayLabel(row.lastReminder)]
    : row.joinedOn && row.number ? ['Membro desde', row.joinedOn.slice(0, 4)] : ['', ''];
  return (
    <li className={s.row}>
      <button type="button" role="checkbox" aria-checked={chosen} aria-label={`Escolher ${row.name}`} className={s.face} onClick={() => onChoose(row.id)}>
        <span>{initials(row.name)}</span><Check size={20} />
      </button>
      <div className={s.who}>
        <button type="button" onClick={() => onOpen(row.id)}>{row.name}</button>
        <small>{[row.number && `N.º ${row.number}`, row.country].filter(Boolean).join(' · ') || 'Sem país'}</small>
      </div>
      <div className={s.what}>
        <span data-tone={line.tone}>{line.main}</span>
        <small>{line.sub}</small>
      </div>
      <div className={s.when}>{label && <><small title={label}>{label}</small><span>{when}</span></>}</div>
      <div className={s.acts}>
        {whatsapp && <a className={s.round} href={whatsapp} target="_blank" rel="noreferrer" aria-label={`WhatsApp de ${row.name}`}><MessageCircle size={18} /></a>}
        {row.kind !== 'ok' && row.kind !== 'exempt' && (
          <button type="button" className={s.pill} aria-label={`Registar pagamento de ${row.name}`} onClick={() => onPay(row.id)}>
            <HandCoins size={18} /><span>Registar pagamento</span>
          </button>
        )}
      </div>
    </li>
  );
});
