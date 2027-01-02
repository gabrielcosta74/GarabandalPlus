import type { MembersOverview } from '../../../lib/admin-members/model';
import { USUAL_FEE } from '../../../lib/ledger/split';
import { dayLabel, euros, numberLabel } from '../dashboard/format';
import s from './members.module.css';

const STEP = { first: 'Primeiro lembrete', second: 'Segundo lembrete', last: 'Último aviso', end: 'Quem não pagou perde o acesso' };

/** Quantos membros há, quantos já pagaram e o que acontece a seguir. */
export function Season({ overview, members, due, paid, today }: {
  overview: MembersOverview;
  members: number;
  due: number;
  paid: number;
  today: string;
}) {
  const sent = (value: number | null) => (value == null ? 'Sai sozinho' : value === 1 ? 'Enviado a 1 pessoa' : `Enviado a ${numberLabel(value)} pessoas`);
  return (
    <section className={s.season} aria-label="Resumo">
      <dl>
        <div>
          <dt>Membros ativos</dt>
          <dd><strong>{numberLabel(members)}</strong></dd>
        </div>
        <div>
          <dt>Quotas de {overview.year} pagas</dt>
          <dd>
            <strong>{numberLabel(paid)} <small>de {numberLabel(paid + due)}</small></strong>
            <span>{due ? `Faltam ${numberLabel(due)}, cerca de ${euros(due * USUAL_FEE)}` : 'Estão todas pagas'}</span>
          </dd>
        </div>
      </dl>
      {overview.inSeason && (
        <ol>
          {overview.steps.map((step) => (
            <li key={step.kind} data-done={step.on <= today || undefined} data-end={step.kind === 'end' || undefined}>
              <b>{dayLabel(step.on)}</b>
              <span>{STEP[step.kind]}</span>
              {step.kind !== 'end' && <span>{sent(step.sent)}</span>}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
