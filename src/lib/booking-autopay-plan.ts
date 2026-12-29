import { parsePaymentPlan } from './pilgrimage-payment-obligation';
import { isReceiptValidationStatus } from './pilgrimage-payments';

/**
 * O que falta cobrar do plano de uma inscrição. Sem código de servidor: a página
 * mostra as mesmas datas e valores que o servidor vai cobrar.
 */

export type AutopayBooking = {
  id: string;
  status?: string | null;
  total_amount?: number | string | null;
  paid_amount?: number | string | null;
  notes?: string | null;
  payment_plan?: unknown;
  pilgrimage?: { deposit_value?: number | string | null; start_date?: string | null } | null;
  pilgrims?: { birth_date?: string | null }[] | null;
  payments?: { amount?: number | string | null; status?: string | null; deleted?: boolean | null }[] | null;
};

/** `date` é o dia da prestação no plano; `amountCents` o que falta dela, sem taxa. */
export type UpcomingInstallment = { index: number; date: string; amountCents: number };

export type NextInstallment =
  | { kind: 'due'; installment: UpcomingInstallment }
  /** Há um comprovativo por confirmar, ou os valores ainda não estão fechados. */
  | { kind: 'wait' }
  | { kind: 'paid' }
  /** Já não há prestações com data, ou a viagem já começou. */
  | { kind: 'ended' }
  | { kind: 'cancelled' };

const PAID = ['verified', 'succeeded', 'paid', 'manual'];
const cents = (value: unknown) => Math.round((Number(value) || 0) * 100);

export const lisbonDay = (value: string | Date) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? null
    : new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Lisbon', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
};

/** Taxa de inscrição da reserva toda. Crianças até 2 anos não pagam. */
export function bookingDepositValue(pilgrims: AutopayBooking['pilgrims'], perPerson: unknown, now = new Date()) {
  const value = Number(perPerson) || 0;
  if (!pilgrims?.length) return value;
  return pilgrims.reduce((sum, person) => {
    const infant = person.birth_date && now.getFullYear() - new Date(person.birth_date).getFullYear() <= 2;
    return sum + (infant ? 0 : value);
  }, 0);
}

export function upcomingInstallments({ paidAmount, totalAmount, depositValue, paymentPlan }: {
  paidAmount: number; totalAmount: number; depositValue: number; paymentPlan: { date: string; amount: number }[];
}): UpcomingInstallment[] {
  let covered = cents(paidAmount);
  let left = Math.max(0, cents(totalAmount) - covered);
  let target = cents(depositValue);
  const upcoming: UpcomingInstallment[] = [];
  paymentPlan.forEach((step, index) => {
    target += cents(step.amount);
    const amountCents = Math.min(left, Math.max(0, target - covered));
    const date = lisbonDay(step.date);
    if (amountCents <= 0 || !date) return;
    upcoming.push({ index, date, amountCents });
    covered += amountCents;
    left -= amountCents;
  });
  return upcoming;
}

export const paidCents = (booking: AutopayBooking) => Math.max(
  cents(booking.paid_amount),
  (booking.payments ?? []).filter((payment) => !payment.deleted && PAID.includes(String(payment.status ?? '').toLowerCase()))
    .reduce((sum, payment) => sum + cents(payment.amount), 0),
);

/** No site há inscrições com «cancelled» e com «canceled». */
export const isCancelled = (booking: AutopayBooking) => /^cancell?ed$/i.test(String(booking.status ?? ''));

const underReview = (booking: AutopayBooking) => (booking.payments ?? [])
  .filter((payment) => !payment.deleted && isReceiptValidationStatus(payment.status));

/** As prestações por pagar, contando já os comprovativos em análise e, se for dado, o pagamento de agora. */
export const bookingInstallments = (booking: AutopayBooking, payingCents = 0) => upcomingInstallments({
  paidAmount: (paidCents(booking) + underReview(booking).reduce((sum, payment) => sum + cents(payment.amount), 0) + payingCents) / 100,
  totalAmount: Number(booking.total_amount) || 0,
  depositValue: bookingDepositValue(booking.pilgrims, booking.pilgrimage?.deposit_value),
  paymentPlan: /payment plan: full/i.test(String(booking.notes ?? '')) ? [] : parsePaymentPlan(booking.payment_plan),
});

export function nextInstallment(booking: AutopayBooking, today: string): NextInstallment {
  if (isCancelled(booking)) return { kind: 'cancelled' };
  const total = cents(booking.total_amount);
  if (total <= 0) return { kind: 'wait' };
  if (paidCents(booking) >= total) return { kind: 'paid' };
  if (booking.pilgrimage?.start_date && booking.pilgrimage.start_date.slice(0, 10) <= today) return { kind: 'ended' };
  if (underReview(booking).length) return { kind: 'wait' };
  const [installment] = bookingInstallments(booking);
  return installment ? { kind: 'due', installment } : { kind: 'ended' };
}
