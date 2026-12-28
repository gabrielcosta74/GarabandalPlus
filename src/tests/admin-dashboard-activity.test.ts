import { describe, it, expect } from "vitest";
import { arrivals, notificationItem } from "../lib/admin-dashboard/activity";
import {
  paymentActivity,
  bookingId,
  type BookingSummary,
} from "../lib/admin-dashboard/payment-activity";
const event = {
  id: "test",
  type: "order" as const,
  title: "Nova encomenda",
  message: "Ref. A",
  created_at: "2026-12-12T10:00:00Z",
  read_at: null,
};
const first = notificationItem(event);
const second = { ...first, id: "order2", date: "2026-12-12T10:01:00Z" };
const member = notificationItem({
  id: "12",
  type: "member",
  title: "Renovação",
  message: "25 €",
  read_at: null,
  created_at: second.date,
  link: "/admin/membros",
});
describe("dashboard activity", () => {
  it("aligns euro amounts without changing other currencies", () => {
    const donation = { ...event, type: "donation" as const };
    const item = notificationItem({
      ...donation,
      title: "Nova Doação",
      message: "Pedro - EUR 42.50",
      method: { key: "mbway", label: "MB WAY" },
    });
    expect(item.title).toBe("Pedro");
    expect(item.detail).toBe("Donativo");
    expect(item.paid).toBe(true);
    expect(item.method?.key).toBe("mbway");
    expect(item.amount).toContain("42,50");
    expect(
      notificationItem({ ...donation, message: "Ana - BRL 150.00" }).detail,
    ).toBe("Ana - BRL 150.00");
  });
  it("does not present a cancelled donation as money received", () => {
    const item = notificationItem({
      ...event,
      type: "donation",
      title: "Donativo mensal cancelado",
      message: "Ana - EUR 10.00",
    });
    expect(item.title).toBe("Donativo mensal cancelado");
    expect(item.detail).toBe("Ana");
    expect(item.paid).toBe(false);
  });
  it("does not interrupt the first visit or repeat the same notice", () => {
    expect(arrivals(undefined, [first])).toEqual([]);
    expect(arrivals([first], [{ ...first }])).toEqual([]);
  });
  it("groups simultaneous arrivals", () => {
    expect(arrivals([first], [member, second, first])).toEqual([
      member,
      second,
    ]);
    expect(member.title).toBe("Quota renovada");
  });
  it("ignores older items returning to the list and already read events", () => {
    expect(arrivals([second], [first, { ...member, unread: false }])).toEqual(
      [],
    );
  });
  it("notifies after a previously empty response", () => {
    expect(arrivals([], [member])).toEqual([member]);
  });
  it("keeps links inside admin and opens the selected order", () => {
    expect(
      notificationItem({ ...event, link: "/admin/encomendas?search=A" }).href,
    ).toBe("/admin/encomendas?order=A");
    expect(
      notificationItem({ ...event, link: "https://example.test" }).href,
    ).toBe("/admin/transacoes");
  });
});
const booking: BookingSummary = {
  id: "12345678-0000-0000-0000-000000000001",
  pilgrimage_id: "trip",
  pilgrimage: { title: "Garabandal e Lourdes", start_date: "2027-03-20" },
  pilgrims: [
    { full_name: "Rita", created_at: "2026-02-01" },
    { full_name: "José", created_at: "2026-01-01" },
  ],
  payments: [
    {
      external_reference: "first",
      payment_intent_id: null,
      amount: 42,
      billing_name: "Ana",
    },
    {
      external_reference: null,
      payment_intent_id: "other",
      amount: 97,
      billing_name: "Pedro",
    },
  ],
};
describe("pilgrimage activity", () => {
  it("links to the correct booking and identifies the person on that instalment", () => {
    expect(bookingId("/admin/peregrinacoes/inscricao/" + booking.id)).toBe(
      booking.id,
    );
    const payment = paymentActivity(
      booking,
      "pilgrimage-payment:other",
      "original",
    );
    expect(payment.title).toBe("Pedro");
    expect(payment.message).toContain("Garabandal e Lourdes");
    expect(payment.message).toContain("2027");
    expect(payment.paymentAmount).toContain("97");
    expect(payment.link).toBe(
      "/admin/peregrinacoes/trip?tab=bookings&booking=" + booking.id,
    );
  });
  it("does not borrow a billing name from another instalment", () => {
    const payment = paymentActivity(booking, null, "Reserva #123 - €75.00");
    expect(payment.title).toBe("Reserva de José");
    expect(payment.paymentAmount).toBe("€75.00");
  });
});
