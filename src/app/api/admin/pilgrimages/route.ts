import { NextResponse } from "next/server";
import { supabaseServer } from "../../../../lib/supabase";
import { verifyAdmin } from "../../../../lib/admin-auth";
import { loadBookings, tripMoney } from "../../../../lib/admin-dashboard/trips";

export const dynamic = "force-dynamic";
/** Money and late payments of every trip, by trip id. */
export async function GET(req: Request) {
  const { authorized, error } = await verifyAdmin(req);
  if (!authorized)
    return NextResponse.json(
      { error: error || "Unauthorized" },
      { status: error === "Forbidden: Not an Admin" ? 403 : 401 },
    );
  if (!supabaseServer)
    return NextResponse.json(
      { error: "Serviço indisponível." },
      { status: 503 },
    );
  try {
    return NextResponse.json(tripMoney(await loadBookings(supabaseServer)), {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    console.error("Pilgrimage money failed", error);
    return NextResponse.json(
      { error: "Não foi possível ler os pagamentos." },
      { status: 503 },
    );
  }
}
