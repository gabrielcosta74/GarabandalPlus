import { describe, expect, it } from "vitest";
import {
  summarizeLedger,
  type LedgerRow,
} from "../lib/admin-dashboard/accounting";
import { closest, readNotice } from "../lib/admin-dashboard/notification-methods";

const row = (id: string, more: Partial<LedgerRow> = {}): LedgerRow => ({
  id,
  period: "2026-12",
  status: "reconciled",
  amount: 10,
  needs_document: false,
  paper_document: false,
  ...more,
});

describe("accounting summary", () => {
  it("uses the latest month for income and expenses, every month for what is left", () => {
    const data = summarizeLedger(
      [
        row("a", { amount: 100.1 }),
        row("b", { amount: 0.2, status: "suggested" }),
        row("c", { amount: -40, needs_document: true }),
        row("d", { amount: -5, needs_document: true }),
        row("e", { amount: -5, needs_document: true, paper_document: true }),
        row("f", { period: "2026-11", amount: 999, status: "unreviewed" }),
      ],
      new Set(["d"]),
      { last_balance: "1234.50", balance_checked_at: "2026-12-27T18:00:00Z" },
    );
    expect(data).toMatchObject({
      balance: 1234.5,
      period: "2026-12",
      income: 100.3,
      expenses: 50,
      toConfirm: { "2026-12": 1, "2026-11": 1 },
      noInvoice: { "2026-12": 1 },
    });
  });
  it("shows no balance rather than zero when the bank gave none", () => {
    expect(summarizeLedger([], new Set(), null)).toMatchObject({
      balance: null,
      period: null,
    });
  });
});

describe("payment logo of a notice", () => {
  const notice = {
    id: "1",
    type: "donation",
    title: "Nova Doação",
    message: "Ana Maria - EUR 25.00",
    link: null,
    created_at: "2026-12-27T10:00:00Z",
  };
  const paid = (name: string, cents: number, at: string, key: "mbway" | "visa") => ({
    name,
    cents,
    at: Date.parse(at),
    method: { key, label: key },
  });
  it("reads both ways the handlers write a notice", () => {
    expect(readNotice("Ana Maria - EUR 46.75")).toEqual({
      name: "Ana Maria",
      cents: 4675,
    });
    expect(readNotice("Rui - Paulo - 25€")).toEqual({
      name: "Rui - Paulo",
      cents: 2500,
    });
    expect(readNotice("Ana - BRL 150.00")).toBeNull();
  });
  it("takes the closest payment with the same name and amount, or none", () => {
    const list = [
      paid("Ana Maria", 2500, "2026-12-26T10:00:00Z", "visa"),
      paid("Ana Maria", 2500, "2026-12-27T09:59:00Z", "mbway"),
    ];
    expect(closest(notice, list, 2 * 86400000)?.key).toBe("mbway");
    expect(closest(notice, [paid("Ana", 2500, notice.created_at, "visa")], 1e9)).toBeUndefined();
    expect(closest(notice, [paid("Ana Maria", 100, notice.created_at, "visa")], 1e9)).toBeUndefined();
  });
});
