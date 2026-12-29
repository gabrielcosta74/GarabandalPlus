import { civilDay } from "../../../lib/admin-dashboard/model";
import type { Guest, Guests } from "../../../lib/pilgrimage-guests";
import { resolveCountryCode } from "../../../lib/country-utils";
import { dayTitle, monthName } from "../dashboard/format";
import {
  byNeed,
  FILTERS,
  matches,
  roomLabel,
  type Entry,
  type Filter,
  type Kind,
} from "./model";
import { normalize } from "../pilgrimages/list";

export const ORDERS = [
  { key: "recentes", label: "Mais recentes" },
  { key: "tratar", label: "Por tratar" },
  { key: "pagamento", label: "Próximo pagamento" },
  { key: "divida", label: "Quem deve mais" },
  { key: "nome", label: "Nome" },
] as const;
export type Order = (typeof ORDERS)[number]["key"];
export type Group = { title: string; items: Entry[] };
export type Narrow = { room: string; country: string };

const NEW_DAYS = 7;
const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(to) - Date.parse(from)) / 86400000);
const madeOn = (entry: Entry) => civilDay(new Date(entry.booking.created_at));
const capital = (text: string) =>
  text.charAt(0).toLocaleUpperCase("pt-PT") + text.slice(1);
/** "Fevereiro", or "Fevereiro de 2028" when it is another year. */
const monthTitle = (month: string, today: string) =>
  capital(monthName(month)) +
  (month.slice(0, 4) === today.slice(0, 4) ? "" : ` de ${month.slice(0, 4)}`);

export const isNew = (entry: Entry, today: string) =>
  daysBetween(madeOn(entry), today) < NEW_DAYS;

/** When the booking was made: "Hoje às 14:30", "Ontem" or "22 de dezembro". */
export function madeWhen(entry: Entry, today: string) {
  const day = madeOn(entry);
  const text = dayTitle(day, today);
  if (day === today)
    return `${text} às ${new Intl.DateTimeFormat("pt-PT", {
      timeZone: "Europe/Lisbon",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(entry.booking.created_at))}`;
  return day.slice(0, 4) === today.slice(0, 4)
    ? text
    : `${text} de ${day.slice(0, 4)}`;
}

const byName = (a: Entry, b: Entry) => a.title.localeCompare(b.title, "pt-PT");
const byRecent = (a: Entry, b: Entry) =>
  Date.parse(b.booking.created_at) - Date.parse(a.booking.created_at);
/** The first day this booking has something to pay. */
const dueOf = (entry: Entry) =>
  entry.late?.since || entry.next?.due || (entry.owed > 0 ? "9998" : "9999");
const COMPARE: Record<Order, (a: Entry, b: Entry) => number> = {
  recentes: (a, b) => byRecent(a, b) || byName(a, b),
  tratar: byNeed,
  pagamento: (a, b) => dueOf(a).localeCompare(dueOf(b)) || byName(a, b),
  divida: (a, b) => b.owed - a.owed || byName(a, b),
  nome: byName,
};

const NEED: Record<Kind, string> = {
  receipt: "A tratar",
  late: "A tratar",
  fee: "A tratar",
  due: "Em dia",
  paid: "Tudo pago",
  cancelled: "Canceladas",
};
function titleOf(entry: Entry, order: Order, today: string) {
  if (entry.kind === "cancelled") return "Canceladas";
  if (order === "tratar") return NEED[entry.kind];
  if (order === "recentes") {
    const day = madeOn(entry);
    const days = daysBetween(day, today);
    if (days <= 0) return "Hoje";
    if (days < NEW_DAYS) return "Últimos 7 dias";
    // The newest of this month are already in the group above.
    return day.slice(0, 7) === today.slice(0, 7)
      ? "Antes, este mês"
      : monthTitle(day.slice(0, 7), today);
  }
  if (order === "pagamento") {
    if (entry.late) return "Em atraso";
    if (entry.next?.due) return monthTitle(entry.next.due.slice(0, 7), today);
    return entry.owed > 0 ? "Sem data" : "Tudo pago";
  }
  if (order === "divida") return entry.owed > 0 ? "Por pagar" : "Tudo pago";
  return "Todas";
}

/** The list as it is on the screen. Cancelled bookings always close it. */
export function arrange(
  entries: Entry[],
  order: Order,
  today: string,
): Group[] {
  const last = (entry: Entry) => Number(entry.kind === "cancelled");
  const groups = new Map<string, Entry[]>();
  for (const entry of [...entries].sort(
    (a, b) => last(a) - last(b) || COMPARE[order](a, b),
  )) {
    const title = titleOf(entry, order, today);
    const items = groups.get(title);
    if (items) items.push(entry);
    else groups.set(title, [entry]);
  }
  return [...groups].map(([title, items]) => ({ title, items }));
}

/** People write "BR", "Brasil" and "Brazil" for the same place. */
const countryOf = (country?: string | null) =>
  resolveCountryCode(country) || country?.trim() || "";
const countryLabel = (key: string) => {
  try {
    return /^[A-Z]{2}$/.test(key)
      ? new Intl.DisplayNames("pt-PT", { type: "region" }).of(key) || key
      : key;
  } catch {
    return key;
  }
};
/** A booking stays when someone in it fits. The two together must fit the same person. */
export const fits = (entry: Entry, { room, country }: Narrow) =>
  (!room && !country) ||
  entry.people.some(
    (person) =>
      (!room || person.room_type === room) &&
      (!country || countryOf(person.country) === country),
  );
export function choices(entries: Entry[]) {
  const count = (of: (person: Entry["people"][number]) => string) => {
    const found = new Map<string, number>();
    for (const entry of entries)
      for (const key of new Set(entry.people.map(of)))
        if (key) found.set(key, (found.get(key) || 0) + 1);
    return [...found].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  };
  return {
    rooms: count((person) => person.room_type || "").map(([key, count]) => ({
      key,
      label: roomLabel(key),
      count,
    })),
    countries: count((person) => countryOf(person.country)).map(
      ([key, count]) => ({ key, label: countryLabel(key), count }),
    ),
  };
}

export type ListView = Narrow & { filter: Filter; order: Order };
export const START: ListView = {
  filter: "all",
  order: "recentes",
  room: "",
  country: "",
};
const PARAMS = {
  order: "ordem",
  filter: "estado",
  room: "quarto",
  country: "pais",
} as const;
type Params = Pick<URLSearchParams, "get">;
const isFilter = (value: string): value is Filter =>
  value === "waitlist" ||
  value === "guests" ||
  /^due:(\d{4}-(0[1-9]|1[0-2]))?$/.test(value) ||
  (FILTERS as readonly string[]).includes(value);

/** What the address asks for. Anything it does not know is ignored. */
export function readView(params: Params): ListView {
  const filter = params.get(PARAMS.filter) || "";
  const order = params.get(PARAMS.order);
  return {
    filter: isFilter(filter) ? filter : START.filter,
    order: ORDERS.find(({ key }) => key === order)?.key || START.order,
    room: params.get(PARAMS.room) || "",
    country: params.get(PARAMS.country) || "",
  };
}
/** The address of a tab, which keeps how the list was left. */
export function tabAddress(tab: string, view: ListView, part?: string) {
  const params = new URLSearchParams({ tab });
  if (part) params.set("parte", part);
  for (const key of ["order", "filter", "room", "country"] as const)
    if (view[key] !== START[key]) params.set(PARAMS[key], view[key]);
  return `?${params}`;
}

/** "1 pessoa", "3 pessoas" */
export const people = (n: number) => `${n} ${n === 1 ? "pessoa" : "pessoas"}`;
/** "Pe. João Mota, Rui Costa e Motorista" */
export const listed = (names: string[]) =>
  names.length > 1
    ? `${names.slice(0, -1).join(", ")} e ${names.at(-1)}`
    : names[0] || "";

const TITLES = new Set([
  "pe",
  "padre",
  "pr",
  "fr",
  "frei",
  "irma",
  "dr",
  "dra",
]);
const wordsOf = (name: string) =>
  normalize(name)
    .split(/[^a-z0-9]+/)
    .filter((word) => word && !TITLES.has(word));
/** Someone already on the trip with this name, who would take two seats. */
export function already(name: string, entries: Entry[], guests?: Guests) {
  const typed = wordsOf(name);
  // One word alone is too common to warn about.
  if (typed.length < 2) return null;
  const same = (other: string) => {
    const words = new Set(wordsOf(other));
    return typed.every((word) => words.has(word));
  };
  for (const entry of entries) {
    if (entry.kind === "cancelled") continue;
    const person = entry.people.find(({ full_name }) => same(full_name));
    if (person) return { name: person.full_name, registered: true };
  }
  const guest = guests?.people.find((person) => same(person.name));
  return guest ? { name: guest.name, registered: false } : null;
}

/** Who leads comes first, then who organises, guides and drives. */
const TEAM = [
  /padre|capel|sacerd|bispo|diacon|frei|irma/,
  /organiz|responsavel|coorden|equipa/,
  /guia/,
  /motorista|condutor/,
];
const place = ({ name, role }: Guest) => {
  const found = TEAM.findIndex((words) => words.test(normalize(role || name)));
  return found < 0 ? TEAM.length : found;
};
/** Only what they do was written down: "Motorista", with nobody's name. */
export const nameless = ({ name, role }: Guest) =>
  !!role && normalize(name) === normalize(role);
/** The team, and apart from it the people whose seat is being kept. */
export const team = (guests: Guest[]) =>
  [
    {
      title: "Equipa",
      items: guests
        .filter(({ kind }) => kind === "courtesy")
        // The order they were added in decides between two of the same kind.
        .sort((a, b) => place(a) - place(b)),
    },
    {
      title: "Lugares guardados",
      items: guests.filter(({ kind }) => kind === "held"),
    },
  ].filter(({ items }) => items.length > 0);

export type SeatUse = ReturnType<typeof seatUse>;
/** Who has each seat. The names count even before the site discounts them. */
export function seatUse(
  { total, taken }: { total: number; taken: number },
  entries: Entry[],
  guests?: Guests,
) {
  const sum = (list: Entry[]) =>
    list.reduce((all, entry) => all + entry.people.length, 0);
  const active = entries.filter((entry) => entry.kind !== "cancelled");
  const registered = sum(active);
  // Until the names arrive, what is taken and has no booking.
  const counted = guests?.counted ?? Math.max(0, taken - registered);
  const named = guests?.people.length ?? 0;
  const outside = Math.max(counted, named);
  return {
    total,
    registered,
    /** Registered people who have not paid the fee yet. */
    unpaid: sum(active.filter((entry) => matches(entry, "fee"))),
    outside,
    unnamed: guests ? outside - named : 0,
    uncounted: Math.max(0, named - counted),
    /** Below zero there are more people than seats. */
    free: total - registered - outside,
  };
}
