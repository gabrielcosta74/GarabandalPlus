import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * People who travel without a booking: priest, driver, staff, held seats.
 *
 * Their names live in `pilgrimage_seats` (the same list Logística uses for
 * rooms). The site only discounts the number in `manual_occupied_pax`, so
 * every change to the names here also brings that number along.
 */
export type Guest = {
  id: string;
  kind: "courtesy" | "held";
  name: string;
  role: string | null;
  room: string | null;
  until: string | null;
};
export type Guests = {
  people: Guest[];
  /** Seats the site discounts for people without a booking. */
  counted: number;
};
export type GuestInput = { name: string; role: string | null; room: string };

type Db = Pick<SupabaseClient, "from" | "rpc">;
export class GuestError extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
  }
}

const ROOMS = ["single", "double", "triple", "quadruple", "family"];
export function readGuest(body: unknown): GuestInput {
  const { name, role, room } = (body || {}) as Record<string, unknown>;
  const text = (value: unknown, max: number) =>
    typeof value === "string"
      ? value.replace(/\s+/g, " ").trim().slice(0, max)
      : "";
  if (!text(name, 120)) throw new GuestError("Escreva o nome.");
  return {
    name: text(name, 120),
    role: text(role, 60) || null,
    room: ROOMS.includes(String(room)) ? String(room) : "single",
  };
}

export async function loadGuests(db: Db, trip: string): Promise<Guests> {
  const [seats, row] = await Promise.all([
    db
      .from("pilgrimage_seats")
      .select("id, kind, full_name, role, room_type, hold_until, display_order")
      .eq("pilgrimage_id", trip)
      .order("display_order", { ascending: true }),
    db
      .from("pilgrimages")
      .select("manual_occupied_pax")
      .eq("id", trip)
      .maybeSingle(),
  ]);
  if (seats.error) throw seats.error;
  if (row.error) throw row.error;
  if (!row.data) throw new GuestError("Esta peregrinação já não existe.", 404);
  return {
    people: (seats.data || []).map((seat) => ({
      id: seat.id,
      kind: seat.kind === "held" ? "held" : "courtesy",
      name: seat.full_name,
      role: seat.role || null,
      room: seat.room_type || null,
      until: seat.hold_until || null,
    })),
    counted: Math.max(0, Number(row.data.manual_occupied_pax) || 0),
  };
}

/** Stores how many seats go to people without a booking, never fewer than the names. */
async function count(db: Db, trip: string, wanted: number) {
  const now = await loadGuests(db, trip);
  const counted = Math.max(0, wanted, now.people.length);
  if (counted !== now.counted) {
    const { error } = await db
      .from("pilgrimages")
      .update({ manual_occupied_pax: counted })
      .eq("id", trip);
    if (error) throw error;
  }
  // Always: an earlier attempt may have stored the number and failed here.
  const { error } = await db.rpc("recalculate_pilgrimage_vacancies", {
    p_pilgrimage_id: trip,
  });
  if (error) throw error;
  return { ...now, counted };
}

/** `unnamed` gives a name to a seat that was already discounted. */
export async function addGuest(
  db: Db,
  trip: string,
  guest: GuestInput,
  unnamed = false,
) {
  const before = await loadGuests(db, trip);
  const { error } = await db.from("pilgrimage_seats").insert({
    pilgrimage_id: trip,
    kind: "courtesy",
    full_name: guest.name,
    role: guest.role,
    room_type: guest.room,
    amount_due: 0,
    display_order: before.people.length,
  });
  if (error) throw error;
  // Names nobody had counted yet are counted now, together with this one.
  const counted = Math.max(before.counted, before.people.length);
  const spare = counted > before.people.length;
  return count(db, trip, counted + (unnamed && spare ? 0 : 1));
}

export async function changeGuest(
  db: Db,
  trip: string,
  id: string,
  guest: GuestInput,
) {
  const { data, error } = await db
    .from("pilgrimage_seats")
    .update({ full_name: guest.name, role: guest.role, room_type: guest.room })
    .eq("id", id)
    .eq("pilgrimage_id", trip)
    .select("id");
  if (error) throw error;
  if (!data?.length) throw new GuestError("Esta pessoa já não está na lista.", 404);
  return loadGuests(db, trip);
}

/** Without an id, frees one of the seats that have no name. */
export async function removeGuest(db: Db, trip: string, id: string | null) {
  const before = await loadGuests(db, trip);
  if (id) {
    // Two clicks, or two people at once, must not free two seats.
    if (!before.people.some((person) => person.id === id)) return before;
    const { data, error } = await db
      .from("pilgrimage_seats")
      .delete()
      .eq("id", id)
      .eq("pilgrimage_id", trip)
      .select("id");
    if (error) throw error;
    if (!data?.length) return loadGuests(db, trip);
  } else if (before.counted <= before.people.length) return before;
  return count(db, trip, before.counted - 1);
}

/** Takes the seat of a name that was just stored by someone else. */
export async function countNewGuest(db: Db, trip: string) {
  const now = await loadGuests(db, trip);
  return count(db, trip, Math.max(now.counted, now.people.length - 1) + 1);
}

/** Discounts every name of the list, for those added somewhere else. */
export const settleGuests = async (db: Db, trip: string) =>
  count(db, trip, (await loadGuests(db, trip)).counted);
