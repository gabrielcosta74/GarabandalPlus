import { calculateNextQuotaDate, hasPaidCurrentFee } from './membership-logic';

/**
 * As datas da renovação automática da quota. Sem servidor: os ecrãs usam as mesmas contas.
 * A quota acaba a 31 de janeiro; a cobrança sai a 15, para haver tempo de pagar de outra
 * forma se o cartão for recusado.
 */
const DAY = 24 * 60 * 60 * 1000;
const DAYS_BEFORE_END = 16;
/** Dias entre o aviso por email e a cobrança. */
export const NOTICE_DAYS = 15;
/** Prazo mínimo quando o dia normal já passou e a quota ainda não acabou. */
const LATE_NOTICE_DAYS = 3;

export const addDays = (date: string, days: number) => new Date(Date.parse(date) + days * DAY).toISOString().slice(0, 10);
export const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / DAY);

/** O dia em que se cobra a renovação de uma quota que acaba em `endsOn`. */
export const chargeDay = (endsOn: string) => addDays(endsOn, -DAYS_BEFORE_END);

/** As renovações abrem a 1 de dezembro antes do fim da quota. */
export const renewalOpensOn = (endsOn: string) => `${Number(endsOn.slice(0, 4)) - 1}-12-01`;

/** O dia a marcar agora, ou `null` se já não há tempo antes de a quota acabar. */
export const chargeDayFrom = (endsOn: string, today: string) => {
  const normal = chargeDay(endsOn);
  if (normal > today) return normal;
  const late = addDays(today, LATE_NOTICE_DAYS);
  return late <= endsOn ? late : null;
};

/** Quem paga hoje fica em dia até quando, e quando sai a cobrança seguinte. */
export const nextChargeAfterPaying = (
  member: Parameters<typeof hasPaidCurrentFee>[0],
  now = new Date(),
) => {
  const next = calculateNextQuotaDate(now, hasPaidCurrentFee(member, now)).toISOString().slice(0, 10);
  const current = member?.proxima_quota?.slice(0, 10) ?? '';
  return chargeDay(current > next ? current : next);
};
