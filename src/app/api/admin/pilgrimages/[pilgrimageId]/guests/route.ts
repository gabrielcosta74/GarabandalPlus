import { NextResponse } from "next/server";
import { verifyAdmin } from "../../../../../../lib/admin-auth";
import {
  addGuest,
  changeGuest,
  GuestError,
  loadGuests,
  readGuest,
  removeGuest,
  settleGuests,
  type Guests,
} from "../../../../../../lib/pilgrimage-guests";
import { supabaseServer } from "../../../../../../lib/supabase";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ pilgrimageId: string }> };
type Work = (
  db: NonNullable<typeof supabaseServer>,
  trip: string,
  req: Request,
) => Promise<Guests>;

/** People who travel without a booking, and the seats they take. */
const handle = (work: Work) => async (req: Request, { params }: Context) => {
  const { authorized, error } = await verifyAdmin(req);
  if (!authorized)
    return NextResponse.json({ error: error || "Unauthorized" }, { status: 401 });
  if (!supabaseServer)
    return NextResponse.json({ error: "Server not configured" }, { status: 500 });
  try {
    return NextResponse.json(
      await work(supabaseServer, (await params).pilgrimageId, req),
    );
  } catch (problem) {
    if (problem instanceof GuestError)
      return NextResponse.json(
        { error: problem.message },
        { status: problem.status },
      );
    console.error("Guests of a pilgrimage:", problem);
    return NextResponse.json(
      { error: "Não foi possível acertar os lugares. Tente outra vez." },
      { status: 500 },
    );
  }
};
const bodyOf = (req: Request) =>
  req.json().catch(() => ({})) as Promise<Record<string, unknown>>;

export const GET = handle((db, trip) => loadGuests(db, trip));
export const POST = handle(async (db, trip, req) => {
  const body = await bodyOf(req);
  return addGuest(db, trip, readGuest(body), body.unnamed === true);
});
export const PATCH = handle(async (db, trip, req) => {
  const body = await bodyOf(req);
  return changeGuest(db, trip, String(body.id || ""), readGuest(body));
});
export const DELETE = handle((db, trip, req) =>
  removeGuest(db, trip, new URL(req.url).searchParams.get("id")),
);
/** Counts the names that are in the list but take no seat yet. */
export const PUT = handle((db, trip) => settleGuests(db, trip));
