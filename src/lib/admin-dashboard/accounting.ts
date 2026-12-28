import type { AccountingData } from "./model";

export type LedgerRow = {
  id: string;
  period: string;
  status: string;
  amount: number;
  needs_document: boolean;
  paper_document: boolean;
};

/** Same rules as the counters in /api/admin/contabilidade/movimentos. */
export function summarizeLedger(
  rows: LedgerRow[],
  documented: Set<string>,
  bank: { last_balance: unknown; balance_checked_at: string | null } | null,
): AccountingData {
  const period = rows.reduce((last, r) => (r.period > last ? r.period : last), "");
  let income = 0,
    expenses = 0;
  const toConfirm: Record<string, number> = {};
  const noInvoice: Record<string, number> = {};
  for (const row of rows) {
    const cents = Math.round(Number(row.amount) * 100);
    if (row.period === period) {
      if (cents > 0) income += cents;
      else expenses -= cents;
    }
    if (row.status === "unreviewed" || row.status === "suggested")
      toConfirm[row.period] = (toConfirm[row.period] || 0) + 1;
    else if (
      row.status === "reconciled" &&
      cents < 0 &&
      row.needs_document &&
      !row.paper_document &&
      !documented.has(row.id)
    )
      noInvoice[row.period] = (noInvoice[row.period] || 0) + 1;
  }
  return {
    balance: bank?.last_balance == null ? null : Number(bank.last_balance),
    balanceAt: bank?.balance_checked_at ?? null,
    period: period || null,
    income: income / 100,
    expenses: expenses / 100,
    toConfirm,
    noInvoice,
  };
}
