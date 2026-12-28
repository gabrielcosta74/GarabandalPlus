import { describe, expect, it } from "vitest";
import { createClient } from "@supabase/supabase-js";
import { loadOperations } from "../lib/admin-dashboard/operations";
import { attentionRows } from "../components/admin/dashboard/Attention";
import { isTestPilgrimage } from "../lib/admin-dashboard/model";

const now = new Date("2026-12-27T12:00:00Z");
const future = {
  title: "Peregrinação a Itália",
  start_date: "2027-04-05T00:00:00Z",
  end_date: "2027-04-14T00:00:00Z",
  deposit_value: 500,
};
const past = {
  ...future,
  title: "Peregrinação a Fátima",
  start_date: "2026-05-01T00:00:00Z",
  end_date: "2026-05-05T00:00:00Z",
};
const demo = {
  ...future,
  title: "[REVISÃO GOOGLE PLAY] Passe de demonstração",
};
const booking = (id: string, pilgrimage: typeof future, more = {}) => ({
  id,
  pilgrimage_id: `trip-${pilgrimage.title}`,
  created_at: "2026-12-20T10:00:00Z",
  total_amount: 1000,
  paid_amount: 400,
  status: "confirmed",
  payment_plan: null,
  pilgrimage,
  pilgrims: [
    {
      full_name: `Pessoa ${id}`,
      birth_date: null,
      email: `${id}@example.test`,
    },
  ],
  payments: [],
  ...more,
});
const payment = (status: string, created_at: string) => ({
  id: status + created_at,
  amount: 300,
  status,
  method: "reduniq_card",
  created_at,
  receipt_url: null,
});
const member = (
  id: string,
  proxima_quota: string,
  estado_quota = "pago",
  email = `${id}@example.test`,
) => ({
  id,
  nome: id,
  email,
  estado_quota,
  proxima_quota,
  is_membro: true,
  numero_socio: 1,
});

function load(tables: Record<string, unknown>) {
  const db = createClient("https://example.test", "test", {
    global: {
      fetch: async (input) => {
        const table = new URL(String(input)).pathname.split("/").pop()!;
        const rows = tables[table] ?? [];
        return rows === "down"
          ? Response.json({ message: "down" }, { status: 500 })
          : Response.json(rows);
      },
    },
  });
  return loadOperations(db, now);
}

describe("dashboard operations", () => {
  it("counts only bookings of real trips that have not left", async () => {
    const data = await load({
      bookings: [booking("a", future), booking("b", past), booking("c", demo)],
    });
    expect(data.confirmedBookings).toBe(1);
    expect(data.outstanding).toBe(600);
  });
  it("hides the demonstration and draft trips", async () => {
    const trip = (id: string, title: string, status = "open") => ({
      id,
      title,
      status,
      start_date: future.start_date,
      total_vacancies: 82,
      confirmed_pax: 76,
      pending_pax: 3,
      effective_vacancies: 2,
      current_vacancies: 2,
      cover_image: null,
    });
    const data = await load({
      v_pilgrimages_with_occupancy: [
        trip("1", demo.title),
        trip("2", future.title),
        trip("3", "Lourdes", "draft"),
      ],
    });
    expect(data.upcoming.map((t) => t.id)).toEqual(["2"]);
    expect(isTestPilgrimage(demo.title.normalize("NFD"))).toBe(true);
  });
  it("announces renewals once for each date, only when they are near", async () => {
    const data = await load({
      membros: [
        member("a", "2027-01-31"),
        member("b", "2027-01-31"),
        member("c", "2028-01-31"),
        member("d", "2026-01-31", "expirado", "d@sem-email.local"),
      ],
    });
    expect(data.activeMembers).toBe(3);
    const renewals = data.tasks.filter((t) => t.group === "renewals");
    expect(renewals).toHaveLength(1);
    expect(renewals[0].title).toBe("2 quotas acabam a 31 de janeiro");
    expect(renewals[0].detail).toBe("Faltam 35 dias · 2 de 3 membros ativos");
    expect(
      data.tasks.find((t) => t.group === "members")?.email,
    ).toBeUndefined();
  });
  it("reports a failed payment only while nothing was paid after it", async () => {
    const failed = payment("failed", "2026-12-20T10:00:00Z");
    const data = await load({
      bookings: [
        booking("lost", future, {
          payments: [
            { ...payment("verified", "2026-12-20T09:00:00Z"), amount: 500 },
            failed,
          ],
          paid_amount: 500,
          payment_plan: [{ date: "2027-02-10T15:00:00Z", amount: 500 }],
        }),
        // Already listed as overdue: the same person must not appear twice.
        booking("late", future, { payments: [failed] }),
        booking("retried", future, {
          payments: [failed, payment("verified", "2026-12-20T11:00:00Z")],
        }),
        booking("old", future, {
          payments: [payment("failed", "2026-08-01T10:00:00Z")],
        }),
        booking("left", past, { payments: [failed] }),
      ],
    });
    expect(
      data.tasks.filter((t) => t.group === "failed").map((t) => t.id),
    ).toEqual(["failed:lost"]);
  });
  it("does not list people who did finish the registration", async () => {
    const lead = (id: string, email: string) => ({
      id,
      email,
      name: id,
      pilgrimage_id: `trip-${future.title}`,
      updated_at: now.toISOString(),
      pilgrimage: { title: future.title },
    });
    const tables = {
      bookings: [booking("a", future)],
      booking_leads: [
        lead("done", "A@example.test"),
        lead("open", "x@example.test"),
        lead("again", "x@example.test"),
      ],
    };
    const data = await load(tables);
    expect(
      data.tasks.filter((t) => t.group === "leads").map((t) => t.id),
    ).toEqual(["lead:open"]);
    const partial = await load({ ...tables, bookings: "down" });
    expect(partial.counts.leads).toBeNull();
    expect(partial.tasks.filter((t) => t.group === "leads")).toEqual([]);
  });
  it("names the person on an invoice and warns when it may already exist", async () => {
    const data = await load({
      factpt_documents: [
        {
          id: "1",
          status: "failed",
          created_at: "2026-09-09T10:00:00Z",
          source_reference: "REF",
          source_type: "pilgrimage",
          amount: 250,
          email_to: null,
          last_error: "timeout",
          last_error_code: "stale_processing_reconciliation_required",
          email_last_error: null,
          fiscal_snapshot: null,
          source_snapshot: { billing_name: "Ana" },
        },
      ],
    });
    expect(data.tasks[0]).toMatchObject({ title: "Ana", amount: 250 });
    expect(data.tasks[0].note).toContain("Confirma na FACT.pt");
  });
  it("separates monthly donations that run from those that failed", async () => {
    const sub = (id: string, status: string) => ({
      id,
      status,
      amount_cents: 1500,
      donor_name: id,
      donor_email: null,
      past_due_since: null,
      updated_at: now.toISOString(),
    });
    const data = await load({
      donation_subscriptions: [sub("a", "active"), sub("b", "past_due")],
    });
    expect(data.monthlyDonations).toEqual({ count: 1, amount: 15 });
    expect(data.counts.monthly).toBe(1);
  });
  it("shows one line for each kind and never a partial sum", async () => {
    const order = (i: number) => ({
      id: String(i),
      order_ref: `R${i}`,
      buyer_name: `Cliente ${i}`,
      buyer_email: null,
      created_at: now.toISOString(),
      has_physical: true,
      shipping_status: "pendente",
      invoice_sent_at: null,
      status: "paid",
      total_amount: 10,
    });
    const few = attentionRows(
      await load({ store_orders: [order(1), order(2), order(3)] }),
    );
    expect(few).toHaveLength(1);
    expect(few[0]).toMatchObject({
      title: "3 encomendas por enviar",
      detail: "Cliente 1, Cliente 2 e mais 1",
      amount: 30,
    });
    const many = attentionRows(
      await load({
        store_orders: Array.from({ length: 25 }, (_, i) => order(i)),
      }),
    );
    expect(many[0].count).toBe(25);
    expect(many[0].amount).toBeUndefined();
  });
  it("does not chase balances of a trip that is already over", async () => {
    const travelling = {
      ...future,
      start_date: "2026-12-20T00:00:00Z",
      end_date: "2026-12-30T00:00:00Z",
    };
    const data = await load({
      bookings: [
        booking("over", past, { created_at: "2026-03-01T10:00:00Z" }),
        booking("away", travelling, { created_at: "2026-11-01T10:00:00Z" }),
      ],
    });
    expect(
      data.tasks.filter((t) => t.group === "overdue").map((t) => t.id),
    ).toEqual(["overdue:away"]);
    expect(data.counts.overdue).toBe(1);
  });
  it("separates what is late from what is due in the next 30 days", async () => {
    const plan = (date: string) => ({
      paid_amount: 500,
      payment_plan: [{ date, amount: 500 }],
      payments: [
        { ...payment("succeeded", "2026-12-20T10:00:00Z"), amount: 500 },
      ],
      pilgrims: [{ full_name: "A", birth_date: "1960-01-01", email: null }],
    });
    const data = await load({
      bookings: [
        booking("late", future, plan("2026-12-10T15:00:00Z")),
        booking("soon", future, plan("2027-01-10T15:00:00Z")),
        booking("far", future, plan("2027-03-10T15:00:00Z")),
      ],
    });
    expect(data.counts.overdue).toBe(1);
    expect(data.due).toMatchObject({
      overdueAmount: 500,
      soonCount: 1,
      soonAmount: 500,
    });
    expect(data.due!.soon[0].id).toBe("soon:soon");
    expect((await load({ bookings: "down" })).due).toBeNull();
  });
});
