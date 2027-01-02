import { calculateNextQuotaDate, hasPaidCurrentFee, isRenewalNote } from './membership-logic';
import { isFeeExempt, normalizeQuotaStatus } from './membership-status';

export type QuotaMember = {
  is_membro?: boolean | null;
  estado_quota?: string | null;
  proxima_quota?: string | null;
  tipo_subscricao?: string | null;
  numero_socio?: string | number | null;
};

/** founder: não paga (fundador ou honorífico) · current: em dia, ainda não pode renovar · renew: em dia, pode renovar
 *  late: já foi membro e não está em dia · first: nunca foi membro */
export type QuotaKind = 'founder' | 'current' | 'renew' | 'late' | 'first';

const toDay = (value?: string | null) => {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime()) ? date : null;
};
const utcDay = (date: Date) => Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());

/** As mesmas regras do servidor (`ensureCanPayMembership`): renova-se a partir de 1 de dezembro. */
export function readQuota(member: QuotaMember | null | undefined, now = new Date()) {
  const due = toDay(member?.proxima_quota);
  const paid = normalizeQuotaStatus(member?.estado_quota) === 'pago' && !(due && utcDay(now) > utcDay(due));
  const opensOn = due ? new Date(Date.UTC(due.getUTCFullYear() - 1, 11, 1)) : null;
  const founder = isFeeExempt(member?.tipo_subscricao);
  const kind: QuotaKind = founder
    ? 'founder'
    : member?.is_membro && paid
      ? (opensOn && utcDay(now) < opensOn.getTime() ? 'current' : 'renew')
      : member?.numero_socio || member?.is_membro ? 'late' : 'first';
  const paidUntil = calculateNextQuotaDate(now, hasPaidCurrentFee(member, now));
  return {
    kind,
    canPay: kind !== 'founder' && kind !== 'current',
    due,
    opensOn,
    /** Até quando fica paga, se pagar hoje. */
    paidUntil,
    /** O ano que esse pagamento cobre. */
    year: paidUntil.getUTCFullYear() - 1,
  };
}

export type QuotaPayment = {
  id: string;
  valor: number | null;
  metodo_pagamento: string | null;
  estado: string | null;
  data_pagamento: string | null;
  notes?: string | null;
  quota_year?: number | null;
};

/** As quotas pagas, da mais recente para a mais antiga, com o ano a que cada uma diz respeito. */
export function paidQuotas(payments: QuotaPayment[]) {
  const taken = new Set<number>();
  return payments
    .filter((payment) => normalizeQuotaStatus(payment.estado) === 'pago')
    .sort((a, b) => String(a.data_pagamento || '').localeCompare(String(b.data_pagamento || '')))
    .map((payment) => {
      const date = toDay(payment.data_pagamento);
      let year = payment.quota_year ?? null;
      if (!year && date) {
        year = calculateNextQuotaDate(date, isRenewalNote(payment.notes)).getUTCFullYear() - 1;
        // Uma segunda quota em dezembro, sem a nota de renovação, é a do ano seguinte.
        if (taken.has(year) && date.getUTCMonth() === 11) year += 1;
      }
      if (year) taken.add(year);
      // Os registos antigos têm todos 1 de janeiro: é o ano da quota, não o dia em que foi paga.
      const placeholder = date && date.getUTCMonth() === 0 && date.getUTCDate() === 1;
      return { id: payment.id, amount: Number(payment.valor) || 0, method: payment.metodo_pagamento, year, paidOn: placeholder ? null : date };
    })
    .reverse();
}
