import { calculateInstallmentStatus } from "../utils";
import { getRegistrationFeeDueDate } from "../pilgrimage-payment-deadlines";
import {
  countDepositEligiblePilgrims,
  parsePaymentPlan,
  resolveOutstandingPaymentObligation,
  type OutstandingPaymentObligation,
  type ReminderBooking,
} from "../pilgrimage-payment-obligation";
import { bookingHref, civilDay, type AttentionItem } from "./model";
import { allRows, type DashboardDatabase } from "./query";

export type TripBooking = ReminderBooking & { pilgrimage_id: string };
export type TripMoney = {
  bookings: number;
  received: number;
  outstanding: number;
  /** Bookings whose payment date has passed, oldest first. */
  overdue: AttentionItem[];
};

export const loadBookings = (db: DashboardDatabase) =>
  allRows<TripBooking>((a, b) =>
    db
      .from("bookings")
      .select(
        "id,pilgrimage_id,created_at,total_amount,paid_amount,status,payment_plan,pilgrimage:pilgrimages(title,deposit_value,start_date,end_date),pilgrims(full_name,birth_date,email),payments:pilgrimage_payments(id,amount,status,method,created_at,receipt_url)",
      )
      .order("id")
      .range(a, b),
  );

// People registered without an address carry an internal placeholder.
export const contact = (value: unknown) => {
  const email =
    typeof value === "string" && value.trim() ? value.trim() : undefined;
  return email?.toLowerCase().endsWith("@sem-email.local") ? undefined : email;
};
export const isCancelled = (booking: TripBooking) =>
  ["cancelled", "canceled", "cancelado"].includes(
    String(booking.status).toLowerCase(),
  );
export const owed = (booking: TripBooking) =>
  Math.max(
    0,
    Number(booking.total_amount || 0) - Number(booking.paid_amount || 0),
  );
export const bookingName = (booking: TripBooking) =>
  booking.pilgrims?.[0]?.full_name || "Reserva";
export const bookingEmail = (booking: TripBooking) =>
  contact(booking.pilgrims?.find((p) => p.email)?.email);

/** Old balances of a finished trip are bookkeeping leftovers, not people to chase. */
const isOver = (booking: TripBooking, today: string) => {
  const last = booking.pilgrimage?.end_date || booking.pilgrimage?.start_date;
  return !!last && civilDay(new Date(last)) < today;
};

/** The next thing to pay, and whether its date has already passed. */
export function nextPayment(booking: TripBooking, now: Date) {
  const obligation = resolveOutstandingPaymentObligation(booking, { now });
  const today = civilDay(now);
  return {
    obligation,
    late:
      !!obligation &&
      !isOver(booking, today) &&
      civilDay(new Date(obligation.dueDate)) < today,
  };
}

/** Everything that should be here by now, and not only the oldest piece: the
 * same sum the trip's own page shows for this booking. */
function overdueSum(booking: TripBooking, now: Date) {
  const today = civilDay(now);
  const steps = calculateInstallmentStatus(
    Number(booking.paid_amount) || 0,
    (Number(booking.pilgrimage?.deposit_value) || 0) *
      countDepositEligiblePilgrims(booking.pilgrims || [], now),
    parsePaymentPlan(booking.payment_plan),
    (booking.payments || []) as never,
  ).filter((step, i) => {
    const due = i ? step.dueDate : getRegistrationFeeDueDate(booking.created_at);
    return (
      step.remainingAmount > 0.01 && !!due && civilDay(new Date(due)) < today
    );
  });
  return {
    count: steps.length,
    amount: steps.reduce((sum, step) => sum + step.remainingAmount, 0),
  };
}

export const overdueItem = (
  booking: TripBooking,
  obligation: OutstandingPaymentObligation,
  now: Date,
): AttentionItem => {
  const { count, amount } = overdueSum(booking, now);
  return {
    id: `overdue:${booking.id}`,
    group: "overdue",
    title: bookingName(booking),
    detail: `${booking.pilgrimage?.title || "Peregrinação"} · ${count > 1 ? `${count} pagamentos` : obligation.obligationLabel} em atraso`,
    href: bookingHref(booking.pilgrimage_id, booking.id),
    action: "Abrir reserva",
    since: obligation.dueDate,
    amount: Math.max(amount, obligation.remainingAmount),
    email: bookingEmail(booking),
  };
};

/** What came in and what is missing, trip by trip. */
export function tripMoney(
  bookings: TripBooking[],
  now = new Date(),
): Record<string, TripMoney> {
  const trips: Record<string, TripMoney> = {};
  for (const booking of bookings) {
    if (isCancelled(booking)) continue;
    const trip = (trips[booking.pilgrimage_id] ||= {
      bookings: 0,
      received: 0,
      outstanding: 0,
      overdue: [],
    });
    trip.bookings++;
    trip.received += Number(booking.paid_amount || 0);
    trip.outstanding += owed(booking);
    const { obligation, late } = nextPayment(booking, now);
    if (late) trip.overdue.push(overdueItem(booking, obligation!, now));
  }
  for (const trip of Object.values(trips))
    trip.overdue.sort((a, b) => Date.parse(a.since) - Date.parse(b.since));
  return trips;
}
