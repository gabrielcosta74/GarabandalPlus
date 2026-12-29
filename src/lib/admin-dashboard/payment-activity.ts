import { resolvePaymentMethod } from "../payment-method";
import { bookingHref, money } from "./model";

export type BookingSummary = {
  id: string;
  pilgrimage_id: string;
  pilgrimage: { title: string; start_date: string | null } | null;
  pilgrims: { full_name: string | null; created_at: string }[];
  payments: {
    external_reference: string | null;
    payment_intent_id: string | null;
    billing_name: string | null;
    amount: number;
    method?: string | null;
    transaction_id?: string | null;
  }[];
};

export function bookingId(link: string | null) {
  return link?.match(
    /^\/admin\/peregrinacoes\/inscricao\/([a-f0-9-]{36})$/i,
  )?.[1];
}

export function paymentActivity(
  booking: BookingSummary,
  key: string | null,
  message: string,
) {
  // One booking can have several instalments with different billing names.
  const payment = booking.payments.find((p) => {
    const ref = p.external_reference || p.payment_intent_id;
    return ref && key === "pilgrimage-payment:" + ref;
  });
  const billing = payment?.billing_name?.trim();
  const first = [...booking.pilgrims]
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
    .find((p) => p.full_name?.trim());
  const trip = booking.pilgrimage;
  const date = trip?.start_date
    ? new Date(trip.start_date.slice(0, 10) + "T12:00:00Z").toLocaleDateString(
        "pt-PT",
        { month: "short", year: "numeric", timeZone: "Europe/Lisbon" },
      )
    : "";
  return {
    title:
      billing ||
      (first
        ? "Reserva de " + first.full_name?.trim()
        : "Pagamento de peregrinação"),
    message: [trip?.title || "Peregrinação", date].filter(Boolean).join(" · "),
    paymentAmount: payment
      ? money(Number(payment.amount))
      : message.match(/€\s*[\d.,]+|[\d.,]+\s*€/)?.[0],
    method: payment && resolvePaymentMethod({
        method: payment.method,
        transactionId: payment.transaction_id,
      }),
    link: bookingHref(booking.pilgrimage_id, booking.id),
  };
}
