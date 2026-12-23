import { addDays, samePerson } from './invoice-safety';

/*
 * The reverse of reconciliation: every bank-transfer payment marked as paid on
 * the site must have money behind it. A movement can only justify one payment.
 */

/** 90% of transfers are registered within this many days of reaching the bank. */
export const GRACE_DAYS = 7;
/** The money reaches the bank before the admin registers it; allow a late bank line too. */
const DAYS_BEFORE = 30;
const DAYS_AFTER = 3;
/** With the payer's own name on it, the money may be registered much later. */
const NAMED_DAYS_BEFORE = 45;
const NAMED_DAYS_AFTER = 10;

export type CheckedPayment = { id: string; amount: number; paidOn: string; linked: boolean; people?: string[] };
export type AvailableMovement = {
  id: string; amount: number; bookingDate: string;
  /** Bank name, and the client of the hand-issued FR that closed the movement. */
  names?: string[];
  /** Already closed with a hand-issued FR: only the right name can claim it. */
  nameRequired?: boolean;
};
export type PaymentState = 'linked' | 'candidate' | 'waiting' | 'missing';

const cents = (value: number) => Math.round(value * 100);

function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000);
}

/**
 * `bankReadUntil` is the latest day the bank has shown us. Ages count from it,
 * so a stale bank read can never raise a false "money is missing" alarm.
 */
export function checkPaymentsAgainstBank(
  payments: CheckedPayment[],
  movements: AvailableMovement[],
  bankReadUntil: string,
): Map<string, PaymentState> {
  const states = new Map<string, PaymentState>();
  const claimed = new Set<string>();
  const ordered = [...payments].sort((a, b) => a.paidOn.localeCompare(b.paidOn));

  const findMatch = (payment: CheckedPayment, byName: boolean) => {
    const earliest = addDays(payment.paidOn, -(byName ? NAMED_DAYS_BEFORE : DAYS_BEFORE));
    const latest = addDays(payment.paidOn, byName ? NAMED_DAYS_AFTER : DAYS_AFTER);
    return movements
      .filter(movement => !claimed.has(movement.id)
        && cents(movement.amount) === cents(payment.amount)
        && movement.bookingDate >= earliest
        && movement.bookingDate <= latest
        && (byName
          ? (movement.names || []).some(name => (payment.people || []).some(person => samePerson(name, person)))
          : !movement.nameRequired))
      .sort((a, b) => a.bookingDate.localeCompare(b.bookingDate))[0];
  };

  // Names go first, so an equal amount never takes money that names its payer.
  for (const payment of ordered) {
    if (payment.linked) {
      states.set(payment.id, 'linked');
      continue;
    }
    const match = findMatch(payment, true);
    if (match) {
      claimed.add(match.id);
      states.set(payment.id, 'candidate');
    }
  }
  for (const payment of ordered) {
    if (states.has(payment.id)) continue;
    const match = findMatch(payment, false);
    if (match) {
      claimed.add(match.id);
      states.set(payment.id, 'candidate');
    } else {
      states.set(payment.id, daysBetween(payment.paidOn, bankReadUntil) >= GRACE_DAYS ? 'missing' : 'waiting');
    }
  }
  return states;
}
