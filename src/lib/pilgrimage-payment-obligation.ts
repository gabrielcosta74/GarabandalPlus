// What a booking still has to pay, and by when. No server code here, so the
// admin pages use the same rule as the reminder emails.
import { calculateInstallmentStatus, type Payment } from './utils';
import { isPaymentAwaitingReceiptValidation } from './pilgrimage-payments';
import { getRegistrationFeeDueDate } from './pilgrimage-payment-deadlines';

const MONEY_TOLERANCE = 0.01;

export type ReminderBooking = {
  id: string;
  user_id?: string | null;
  created_at?: string | null;
  total_amount?: number | string | null;
  paid_amount?: number | string | null;
  status?: string | null;
  view_token?: string | null;
  notes?: string | null;
  payment_plan?: unknown;
  pilgrimage?: {
    title?: string | null;
    deposit_value?: number | string | null;
    start_date?: string | null;
    end_date?: string | null;
  } | null;
  pilgrims?: Array<{
    birth_date?: string | null;
    full_name?: string | null;
    email?: string | null;
  }> | null;
  payments?: Payment[] | null;
};

export type OutstandingPaymentObligation = {
  bookingId: string;
  userId?: string | null;
  pilgrimageName: string;
  obligationKey: string;
  obligationLabel: string;
  dueDate: string;
  expectedAmount: number;
  remainingAmount: number;
  totalAmount: number;
  paidAmount: number;
  totalRemaining: number;
};

const normalizeNumber = (value: unknown) => Number(value || 0);

export const normalizeString = (value: unknown) => String(value || '').trim();

export const parsePaymentPlan = (
  value: unknown,
): Array<{ date: string; amount: number }> => {
  let parsed: unknown = value;

  // Some bookings persisted `payment_plan` as a JSON string inside another JSON string.
  // Unwrap a few times so reminder logic matches the live booking payloads in Supabase.
  for (let depth = 0; depth < 3 && typeof parsed === 'string'; depth += 1) {
    try {
      parsed = JSON.parse(parsed);
    } catch {
      return [];
    }
  }

  if (!Array.isArray(parsed)) return [];

  return parsed
    .map((item) => ({
      date: normalizeString((item as { date?: unknown } | null)?.date),
      amount: normalizeNumber((item as { amount?: unknown } | null)?.amount),
    }))
    .filter((item) => item.date && item.amount > MONEY_TOLERANCE);
};

export const countDepositEligiblePilgrims = (
  pilgrims: ReminderBooking['pilgrims'],
  now: Date = new Date(),
) => {
  if (!Array.isArray(pilgrims) || pilgrims.length === 0) return 1;

  let eligible = 0;

  for (const pilgrim of pilgrims) {
    const birthDateValue = normalizeString(pilgrim?.birth_date);
    if (!birthDateValue) {
      eligible += 1;
      continue;
    }

    const birthDate = new Date(birthDateValue);
    if (Number.isNaN(birthDate.getTime())) {
      eligible += 1;
      continue;
    }

    let age = now.getFullYear() - birthDate.getFullYear();
    const monthDiff = now.getMonth() - birthDate.getMonth();
    if (monthDiff < 0 || (monthDiff === 0 && now.getDate() < birthDate.getDate())) {
      age -= 1;
    }

    if (age > 2) {
      eligible += 1;
    }
  }

  return eligible;
};

const sumPendingReceiptValidationAmount = (payments: Payment[] = []) =>
  payments
    .filter((payment) => isPaymentAwaitingReceiptValidation(payment))
    .reduce((sum, payment) => sum + normalizeNumber(payment.amount), 0);

export const resolveOutstandingPaymentObligation = (
  booking: ReminderBooking,
  options: { now?: Date } = {},
): OutstandingPaymentObligation | null => {
  const now = options.now || new Date();
  const totalAmount = normalizeNumber(booking.total_amount);
  const paidAmount = normalizeNumber(booking.paid_amount);
  const totalRemaining = Math.max(0, totalAmount - paidAmount);
  const bookingStatus = normalizeString(booking.status).toLowerCase();

  if (totalRemaining <= MONEY_TOLERANCE) return null;
  if (bookingStatus === 'cancelled') return null;

  const paymentPlan = parsePaymentPlan(booking.payment_plan);
  const depositPerPerson = normalizeNumber(booking.pilgrimage?.deposit_value);
  const depositAmount = Math.max(
    0,
    depositPerPerson * countDepositEligiblePilgrims(booking.pilgrims, now),
  );

  const payments = Array.isArray(booking.payments) ? booking.payments : [];
  const installments = calculateInstallmentStatus(paidAmount, depositAmount, paymentPlan, payments);

  const obligations = installments
    .map((installment, index) => ({
      obligationKey: index === 0 ? 'deposit' : `installment_${index}`,
      obligationLabel: installment.label,
      dueDate:
        index === 0
          ? getRegistrationFeeDueDate(booking.created_at) || ''
          : normalizeString(installment.dueDate),
      expectedAmount: normalizeNumber(installment.expectedAmount),
      remainingAmount: Math.max(0, normalizeNumber(installment.remainingAmount)),
    }))
    .filter(
      (installment) =>
        installment.expectedAmount > MONEY_TOLERANCE &&
        installment.remainingAmount > MONEY_TOLERANCE &&
        installment.dueDate,
    );

  const activeObligation = obligations[0];
  if (!activeObligation) return null;

  const pendingValidationAmount = sumPendingReceiptValidationAmount(payments);
  if (pendingValidationAmount >= activeObligation.remainingAmount - MONEY_TOLERANCE) {
    return null;
  }

  const dueDate = new Date(activeObligation.dueDate);
  if (Number.isNaN(dueDate.getTime())) return null;

  return {
    bookingId: booking.id,
    userId: booking.user_id || null,
    pilgrimageName: normalizeString(booking.pilgrimage?.title) || 'Peregrinação',
    obligationKey: activeObligation.obligationKey,
    obligationLabel: activeObligation.obligationLabel,
    dueDate: dueDate.toISOString(),
    expectedAmount: activeObligation.expectedAmount,
    remainingAmount: activeObligation.remainingAmount,
    totalAmount,
    paidAmount,
    totalRemaining,
  };
};
