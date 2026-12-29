import { NextResponse } from "next/server";
import { verifyAdmin } from "../../../../../lib/admin-auth";
import {
  summarizeLedger,
  type LedgerRow,
} from "../../../../../lib/admin-dashboard/accounting";
import { documentedMovementIds } from "../../../../../lib/ledger/files";
import {
  db,
  getMontepioAccount,
  readAll,
} from "../../../../../lib/ledger/server";

export const dynamic = "force-dynamic";

/** Reads what the bank feed already stored. Never calls the bank. */
export async function GET(req: Request) {
  const { authorized, error } = await verifyAdmin(req);
  if (!authorized)
    return NextResponse.json(
      { error: error || "Unauthorized" },
      { status: error === "Forbidden: Not an Admin" ? 403 : 401 },
    );
  try {
    const [rows, documented, account] = await Promise.all([
      readAll<LedgerRow>((from, to) =>
        db()
          .from("bank_transactions")
          .select("id,period,status,amount,needs_document,paper_document")
          .order("id")
          .range(from, to),
      ),
      documentedMovementIds(),
      getMontepioAccount(),
    ]);
    const bank = account
      ? await db()
          .from("bank_connections")
          .select("last_balance,balance_checked_at")
          .eq("account_id", account.id)
          .maybeSingle()
      : null;
    if (bank?.error) throw bank.error;
    return NextResponse.json(
      summarizeLedger(rows, documented, bank?.data ?? null),
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    console.error("Dashboard accounting failed", error);
    return NextResponse.json(
      { error: "Não foi possível carregar a contabilidade." },
      { status: 503 },
    );
  }
}
