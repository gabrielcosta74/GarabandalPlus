import { describe, expect, it } from "vitest";
import { describe as describeBooking } from "../components/admin/trip/model";
import { tripMoney, type TripBooking } from "../lib/admin-dashboard/trips";

const now = new Date("2026-12-28T12:00:00Z");
const booking = (id: string, more: Partial<TripBooking> = {}) =>
  ({
    id,
    pilgrimage_id: "italy",
    created_at: "2026-10-01T10:00:00Z",
    total_amount: 1000,
    paid_amount: 500,
    status: "confirmed",
    payment_plan: [
      { date: "2026-12-10T15:00:00Z", amount: 250 },
      { date: "2027-02-10T15:00:00Z", amount: 250 },
    ],
    pilgrimage: {
      title: "Peregrinação a Itália",
      deposit_value: 500,
      start_date: "2027-04-05T00:00:00Z",
      end_date: "2027-04-17T00:00:00Z",
    },
    pilgrims: [
      { full_name: id, birth_date: null, email: `${id}@sem-email.local` },
    ],
    // Late or not is decided by the payments themselves.
    payments: [
      {
        id: `${id}-paid`,
        amount: more.paid_amount ?? 500,
        status: "verified",
        method: "transfer",
        created_at: "2026-10-01T10:00:00Z",
        receipt_url: null,
      },
    ],
    ...more,
  }) as TripBooking;

describe("money of each trip", () => {
  it("adds what was paid and what is missing, without cancelled bookings", () => {
    const { italy } = tripMoney(
      [
        booking("a"),
        // Paying too much does not reduce what others owe.
        booking("b", { paid_amount: 1100 }),
        booking("c", { status: "cancelled" }),
      ],
      now,
    );
    expect(italy).toMatchObject({
      bookings: 2,
      received: 1600,
      outstanding: 500,
    });
  });
  it("lists the bookings past their date and links to each one", () => {
    const { italy } = tripMoney(
      [booking("a"), booking("b", { paid_amount: 750 })],
      now,
    );
    expect(italy.overdue).toHaveLength(1);
    expect(italy.overdue[0]).toMatchObject({
      title: "a",
      amount: 250,
      href: "/admin/peregrinacoes/italy?tab=bookings&booking=a",
      email: undefined,
    });
  });
  it("asks for every payment already late, as the trip's own page does", () => {
    const two = booking("a", {
      payment_plan: [
        { date: "2026-11-10T15:00:00Z", amount: 150 },
        { date: "2026-12-10T15:00:00Z", amount: 200 },
        { date: "2027-02-10T15:00:00Z", amount: 150 },
      ],
    });
    const [item] = tripMoney([two], now).italy.overdue;
    expect(item.amount).toBe(350);
    expect(item.detail).toContain("2 pagamentos em atraso");
    expect(describeBooking(two as never, two.pilgrimage!, now).late?.amount).toBe(350);
  });
  it("does not chase anyone after the trip is over", () => {
    const over = {
      ...booking("a").pilgrimage!,
      start_date: "2026-12-12T00:00:00Z",
      end_date: "2026-12-20T00:00:00Z",
    };
    expect(tripMoney([booking("a", { pilgrimage: over })], now).italy.overdue).toEqual([]);
  });
});
