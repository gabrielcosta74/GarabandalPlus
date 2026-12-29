import { NextResponse } from "next/server";
import { verifyAdmin } from "../../../../../../lib/admin-auth";
import { supabaseServer } from "../../../../../../lib/supabase";
import {
  matchPhotos,
  photoUrl,
  type PhotoAccount,
  type PhotoBooking,
} from "../../../../../../lib/pilgrim-photos";

export const dynamic = "force-dynamic";

/** Profile photos of the people registered in a pilgrimage, by pilgrim id. */
export async function GET(
  req: Request,
  { params }: { params: Promise<{ pilgrimageId: string }> },
) {
  const { authorized, error: authError } = await verifyAdmin(req);
  if (!authorized)
    return NextResponse.json(
      { error: authError || "Unauthorized" },
      { status: 401 },
    );
  const db = supabaseServer;
  if (!db)
    return NextResponse.json({ error: "Server not configured" }, { status: 500 });

  const { pilgrimageId: pilgrimageId } = await params;
  try {
    const { data, error } = await db
      .from("bookings")
      .select("user_id, pilgrims (id, email)")
      .eq("pilgrimage_id", pilgrimageId)
      .not("user_id", "is", null);
    if (error) throw error;
    const bookings = (data || []) as PhotoBooking[];
    const ids = [...new Set(bookings.map((booking) => booking.user_id!))];
    if (!ids.length) return NextResponse.json({ photos: {} });

    const [members, profiles] = await Promise.all([
      db.from("membros").select("id, avatar_url").in("id", ids),
      db.from("community_profiles").select("user_id, avatar_url").in("user_id", ids),
    ]);
    if (members.error) throw members.error;
    if (profiles.error) throw profiles.error;
    // A photo the person chose comes before the one from their Google account.
    const chosen = new Map<string, string>();
    for (const row of profiles.data || [])
      if (photoUrl(row.avatar_url)) chosen.set(row.user_id, row.avatar_url);
    for (const row of members.data || [])
      if (photoUrl(row.avatar_url)) chosen.set(row.id, row.avatar_url);

    const accounts: PhotoAccount[] = [];
    for (let i = 0; i < ids.length; i += 20) {
      const group = await Promise.all(
        ids.slice(i, i + 20).map((id) => db.auth.admin.getUserById(id)),
      );
      for (const { data: found } of group) {
        const user = found?.user;
        const photo =
          user &&
          (chosen.get(user.id) ||
            photoUrl(user.user_metadata?.avatar_url) ||
            photoUrl(user.user_metadata?.picture));
        if (user && photo)
          accounts.push({ id: user.id, email: user.email || null, photo });
      }
    }
    return NextResponse.json(
      { photos: matchPhotos(bookings, accounts) },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("[admin photos] GET failed", error);
    return NextResponse.json(
      { error: "Não foi possível carregar as fotos." },
      { status: 500 },
    );
  }
}
