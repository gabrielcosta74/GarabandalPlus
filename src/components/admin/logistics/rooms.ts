import type {
  LogisticsAccounts,
  LogisticsPerson,
  RoomRow,
} from "../../../lib/logistics-accounts";
import { nameScore, wantedNames } from "../../../lib/logistics/names";
import { firstName, initials, properName } from "../trip/model";

export const ROOM_TYPES = [
  { key: "double_bed", label: "Duplo casal", en: "Double (1 bed)", capacity: 2 },
  { key: "twin", label: "Duplo com duas camas", en: "Twin (2 beds)", capacity: 2 },
  { key: "triple", label: "Triplo", en: "Triple", capacity: 3 },
  { key: "family", label: "Familiar", en: "Family", capacity: 4 },
  { key: "single", label: "Individual", en: "Single", capacity: 1 },
] as const;
export type RoomType = (typeof ROOM_TYPES)[number];
export const typeOf = (key: string): RoomType =>
  ROOM_TYPES.find((type) => type.key === key) ?? ROOM_TYPES[0];

const ASKED: Record<string, string> = {
  single: "individual",
  double: "duplo",
  double_bed: "duplo casal",
  twin: "duas camas",
  triple: "triplo",
  quadruple: "familiar",
  family: "familiar",
};
export const askedFor = (person: LogisticsPerson) =>
  person.roomType ? (ASKED[person.roomType] ?? person.roomType) : "";
/** What was asked for against what the room is. "Double" fits either kind. */
export const fits = (asked: string | null, room: string) =>
  !asked ||
  asked === room ||
  (asked === "double" && (room === "double_bed" || room === "twin")) ||
  (asked === "quadruple" && room === "family");

export type Guest = LogisticsPerson & {
  full: string;
  short: string;
  initials: string;
  first: string;
};
export type Room = Omit<RoomRow, "memberIds"> & {
  type: RoomType;
  /** Names made by the app are counted again, so that no two are the same. */
  name: string;
  guests: Guest[];
  free: number;
  over: number;
  /** People who asked for another kind of room. */
  other: Guest[];
  /** A man and a woman who did not register together. */
  strangers: boolean;
  problem: string | null;
};

export function guestOf(person: LogisticsPerson): Guest {
  const full = properName(person.name);
  const words = full.split(" ");
  return {
    ...person,
    full,
    short: words.length > 2 ? `${words[0]} ${words[words.length - 1]}` : full,
    first: firstName(full),
    initials: initials(full),
  };
}

const MADE = /^(duplo casal|duplo twin|duplo com duas camas|triplo|familiar|individual)\s*\d*$/i;
const list = (names: string[]) =>
  names.length < 2 ? names[0] || "" : `${names.slice(0, -1).join(", ")} e ${names[names.length - 1]}`;

export function roomPlan(accounts: Pick<LogisticsAccounts, "rooms" | "people">) {
  const guests = accounts.people.map(guestOf);
  const byId = new Map(guests.map((guest) => [guest.id, guest]));
  const count: Record<string, number> = {};
  const rooms = accounts.rooms.map((row): Room => {
    const type = typeOf(row.roomType);
    const inside = row.memberIds
      .map((id) => byId.get(id))
      .filter((guest): guest is Guest => !!guest);
    const made = !row.label.trim() || MADE.test(row.label.trim());
    const n = (count[type.key] = (count[type.key] || 0) + (made ? 1 : 0));
    const over = Math.max(0, inside.length - row.capacity);
    const other = inside.filter((guest) => !fits(guest.roomType, row.roomType));
    const sexes = new Set(inside.map((guest) => guest.sex).filter(Boolean));
    const strangers =
      sexes.size > 1 &&
      new Set(inside.map((guest) => guest.bookingId || guest.id)).size > 1 &&
      // One of them wrote the other's name: they know each other.
      !inside.some((a) =>
        inside.some((b) => a !== b && !!a.roommate && nameScore(b.full, a.roommate) > 1),
      );
    return {
      id: row.id,
      label: row.label,
      roomType: row.roomType,
      capacity: row.capacity,
      notes: row.notes,
      type,
      name: made ? `${type.label} ${n}` : row.label,
      guests: inside,
      free: Math.max(0, row.capacity - inside.length),
      over,
      other,
      strangers,
      problem: over
        ? over === 1
          ? "Uma pessoa a mais"
          : `${over} pessoas a mais`
        : other.length
          ? `${list(other.map((guest) => guest.first))} ${other.length > 1 ? "pediram" : "pediu"} ${askedFor(other[0])}`
          : strangers
            ? "Homem e mulher de inscrições diferentes"
            : null,
    };
  });
  const placed = new Set(accounts.rooms.flatMap((room) => room.memberIds));
  const waiting = guests.filter((guest) => !placed.has(guest.id));
  return {
    guests,
    rooms,
    waiting,
    problems: rooms.filter((room) => room.problem).length,
    empty: rooms.filter((room) => !room.guests.length).length,
    freeBeds: rooms.reduce((sum, room) => sum + room.free, 0),
  };
}
export type Plan = ReturnType<typeof roomPlan>;

/** Who the person asked to stay with, when that name is in the trip. */
export function wishes(guest: Guest, guests: Guest[]): Guest[] {
  if (!guest.roommate) return [];
  return wantedNames(guest.roommate)
    .map((name) =>
      guests
        .filter((other) => other.id !== guest.id)
        .map((other) => ({ other, score: nameScore(other.full, name) }))
        .filter(({ score }) => score > 1)
        .sort((a, b) => b.score - a.score)[0]?.other,
    )
    .filter((other): other is Guest => !!other);
}

/** The list a hotel asks for. Allergies only go in when the admin says so. */
export function roomingList(
  plan: Plan,
  { english, food }: { english: boolean; food: boolean },
) {
  const rooms = plan.rooms.filter((room) => room.guests.length);
  const say = (pt: string, en: string) => (english ? en : pt);
  const groups = ROOM_TYPES.map((type) => ({
    title: say(type.label, type.en),
    rooms: rooms.filter((room) => room.type === type),
  })).filter((group) => group.rooms.length);
  const guest = (person: Guest) =>
    person.full + (food && person.dietary ? ` (${person.dietary})` : "");
  let n = 0;
  const numbered = groups.map((group) => ({
    ...group,
    rooms: group.rooms.map((room) => ({
      n: ++n,
      guests: room.guests.map(guest),
      people: room.guests,
    })),
  }));
  const people = rooms.reduce((sum, room) => sum + room.guests.length, 0);
  const text = [
    `${say("Quartos", "Rooms")}: ${n} · ${say("Pessoas", "Guests")}: ${people}`,
    ...numbered.map((group) =>
      [
        `${group.title} (${group.rooms.length})`,
        ...group.rooms.map((room) => `${room.n}. ${room.guests.join(" / ")}`),
      ].join("\n"),
    ),
  ].join("\n\n");
  // A cell that starts like a formula would run when the file is opened.
  const cell = (value: string | number) => {
    const safe = /^[=+\-@\t]/.test(String(value)) ? `'${value}` : String(value);
    return `"${safe.replace(/"/g, '""')}"`;
  };
  const csv =
    "\uFEFF" +
    [
      [say("Quarto", "Room"), say("Tipo", "Type"), say("Nome", "Name"), ...(food ? [say("Alimentação", "Dietary")] : [])],
      ...numbered.flatMap((group) =>
        group.rooms.flatMap((room) =>
          room.people.map((person) => [room.n, group.title, person.full, ...(food ? [person.dietary || ""] : [])]),
        ),
      ),
    ]
      .map((row) => row.map(cell).join(";"))
      .join("\r\n");
  return { groups: numbered, text, csv, rooms: n, people };
}
