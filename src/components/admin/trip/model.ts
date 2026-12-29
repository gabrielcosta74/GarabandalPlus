import type { AdminAutopay } from "../../../lib/reduniq/booking-autopay";
import { calculateInstallmentStatus } from "../../../lib/utils";
import {
  countDepositEligiblePilgrims,
  parsePaymentPlan,
} from "../../../lib/pilgrimage-payment-obligation";
import { getRegistrationFeeDueDate } from "../../../lib/pilgrimage-payment-deadlines";
import { isPaymentAwaitingReceiptValidation } from "../../../lib/pilgrimage-payments";
import {
  contact,
  isCancelled,
  nextPayment,
  owed,
  type TripBooking,
} from "../../../lib/admin-dashboard/trips";
import { civilDay } from "../../../lib/admin-dashboard/model";
import { getDietaryInfo } from "../../../lib/pilgrimage-dietary";
import { normalize } from "../pilgrimages/list";

export type Pilgrim = {
  id: string;
  full_name: string;
  email?: string | null;
  phone?: string | null;
  flight_option?: string | null;
  room_type?: string | null;
  allergies?: string | null;
  dietary_restrictions?: string | null;
  health_notes?: string | null;
  birth_date?: string | null;
  sex?: string | null;
  address?: string | null;
  postal_code?: string | null;
  city?: string | null;
  country?: string | null;
  notes?: string | null;
  cpf_nif?: string | null;
};
export type TripPayment = {
  id: string;
  amount: number | string;
  method: string;
  status: string;
  receipt_url?: string | null;
  notes?: string | null;
  transaction_id?: string | null;
  created_at: string;
  verified_at?: string | null;
};
export type AdminBooking = {
  id: string;
  status: string;
  created_at: string;
  total_amount: number | string | null;
  paid_amount: number | string | null;
  payment_plan?: unknown;
  pilgrims: Pilgrim[] | null;
  payments: TripPayment[] | null;
  autopay?: AdminAutopay | null;
  pilgrimage?: { title?: string; deposit_value?: number | string } | null;
};
export type WaitlistEntry = {
  id: string;
  full_name: string;
  email: string;
  phone?: string | null;
  notes?: string | null;
  created_at: string;
  status?: string | null;
};

const EPS = 0.01;
const PAID = ["verified", "succeeded", "paid", "manual"];
export const isPaid = (payment: TripPayment) =>
  PAID.includes(String(payment.status).toLowerCase());

export type Step = {
  key: string;
  label: string;
  amount: number;
  paid: number;
  missing: number;
  due: string | null;
  state: "paid" | "late" | "next" | "ahead";
};
export type Kind = "late" | "receipt" | "fee" | "due" | "paid" | "cancelled";
export type Entry = {
  id: string;
  booking: AdminBooking;
  title: string;
  initials: string;
  people: Pilgrim[];
  email?: string;
  phone?: string;
  total: number;
  paid: number;
  owed: number;
  steps: Step[];
  next: Step | null;
  /** What should already be here, and since when. */
  late: { amount: number; since: string } | null;
  receipts: TripPayment[];
  kind: Kind;
  search: string;
};

const SMALL = new Set(["de", "da", "do", "das", "dos", "e", "di", "del", "la"]);
/** Names typed all in capitals, or with none, are written like the others. */
export function properName(name: string) {
  const clean = name.replace(/\s+/g, " ").trim();
  if (clean !== clean.toUpperCase() && clean !== clean.toLowerCase())
    return clean;
  return clean
    .toLocaleLowerCase("pt-PT")
    .split(" ")
    .map((word, i) =>
      i && SMALL.has(word)
        ? word
        : word.replace(/(^|[-'’])(\p{L})/gu, (all) =>
            all.toLocaleUpperCase("pt-PT"),
          ),
    )
    .join(" ");
}
const ends = (name: string) => {
  const words = properName(name).split(" ");
  return { first: words[0] || "", last: words.length > 1 ? words.at(-1)! : "" };
};
export const firstName = (name: string) => ends(name).first;
export const initials = (name: string) => {
  const { first, last } = ends(name);
  return (first.slice(0, 1) + last.slice(0, 1)).toLocaleUpperCase("pt-PT");
};
/** "João e Teresa Martins", "Ana Silva e mais 2". */
export function groupName(people: Pilgrim[]) {
  if (!people.length) return "Sem titular";
  if (people.length === 1) return properName(people[0].full_name);
  const [a, b] = people.map((p) => ends(p.full_name));
  const full = (x: { first: string; last: string }) =>
    `${x.first} ${x.last}`.trim();
  if (people.length > 2) return `${full(a)} e mais ${people.length - 1}`;
  return a.last && normalize(a.last) === normalize(b.last)
    ? `${a.first} e ${b.first} ${b.last}`
    : `${full(a)} e ${full(b)}`;
}

const ROOMS: Record<string, string> = {
  single: "Individual",
  double: "Duplo",
  triple: "Triplo",
  quadruple: "Quádruplo",
  family: "Familiar",
};
const FLIGHTS: Record<string, string> = {
  own: "Voo próprio",
  agency: "Voo pela agência",
  group: "Voo de grupo",
  none: "Voo por decidir",
};
export const roomLabel = (type?: string | null) =>
  type ? (ROOMS[type] ?? type) : "Por escolher";
export const flightLabel = (option?: string | null) =>
  option ? (FLIGHTS[option] ?? option) : "Voo por decidir";
export const roomsLabel = (people: Pilgrim[]) => {
  const rooms = [...new Set(people.map((p) => p.room_type).filter(Boolean))];
  return rooms.length === 1
    ? `Quarto ${roomLabel(rooms[0]).toLowerCase()}`
    : rooms.map(roomLabel).join(", ");
};
const phoneOf = (person?: Pilgrim) => person?.phone?.trim() || undefined;
/** The number as WhatsApp wants it; without a country code it cannot be used. */
export const whatsapp = (phone?: string | null, text = "") => {
  const digits = (phone || "").replace(/\D/g, "").replace(/^00/, "");
  if (digits.length < 10) return undefined;
  return `https://wa.me/${digits}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
};

export function describe(
  booking: AdminBooking,
  trip: { start_date?: string | null; end_date?: string | null },
  now = new Date(),
): Entry {
  const people = booking.pilgrims || [];
  const payments = booking.payments || [];
  const like = {
    ...booking,
    pilgrims: people,
    payments,
    pilgrimage: { ...booking.pilgrimage, ...trip },
  } as unknown as TripBooking;
  const total = Number(booking.total_amount) || 0;
  const paid = Number(booking.paid_amount) || 0;
  const missing = owed(like);
  const cancelled = isCancelled(like);
  const today = civilDay(now);
  const { obligation, late } = nextPayment(like, now);
  const settled = missing <= EPS;
  const fee =
    (Number(booking.pilgrimage?.deposit_value) || 0) *
    countDepositEligiblePilgrims(people, now);

  const steps: Step[] = calculateInstallmentStatus(
    paid,
    fee,
    parsePaymentPlan(booking.payment_plan),
    payments as never,
  )
    .map((item, i): Step => {
      const left = settled ? 0 : item.remainingAmount;
      const due = i ? item.dueDate : getRegistrationFeeDueDate(booking.created_at);
      const day = due ? civilDay(new Date(due)) : null;
      return {
        key: i ? `installment_${i}` : "deposit",
        label: i ? `Prestação ${i}` : "Taxa de inscrição",
        amount: item.expectedAmount,
        paid: settled ? item.expectedAmount : item.paidAmount,
        missing: left <= EPS ? 0 : left,
        due: day,
        state:
          left <= EPS ? "paid" : late && day && day < today ? "late" : "ahead",
      };
    })
    .filter((step) => step.amount > EPS);
  const next = steps.find((step) => step.missing > 0) || null;
  if (next?.state === "ahead") next.state = "next";

  const lateSteps = steps.filter((step) => step.state === "late");
  const receipts = payments.filter(isPaymentAwaitingReceiptValidation);
  const kind: Kind = cancelled
    ? "cancelled"
    : receipts.length
      ? "receipt"
      : settled && total > 0
        ? "paid"
        : next?.key === "deposit"
          ? "fee"
          : obligation && lateSteps.length
            ? "late"
            : "due";
  const lead = people[0];
  const email = contact(people.find((p) => contact(p.email))?.email);
  const phone = people.map(phoneOf).find(Boolean);
  return {
    id: booking.id,
    booking,
    title: groupName(people),
    initials: lead ? initials(lead.full_name) : "?",
    people,
    email,
    phone,
    total,
    paid,
    owed: cancelled ? 0 : missing,
    steps,
    next,
    late:
      !cancelled && lateSteps.length
        ? {
            amount: lateSteps.reduce((sum, step) => sum + step.missing, 0),
            since: lateSteps[0].due!,
          }
        : null,
    receipts,
    kind,
    search: [
      booking.id.slice(0, 8),
      ...people.flatMap((p) => [
        p.full_name,
        contact(p.email),
        p.phone,
        p.phone?.replace(/\D/g, ""),
      ]),
    ]
      .filter(Boolean)
      .map((text) => normalize(text!))
      .join(" "),
  };
}

const ORDER: Kind[] = ["receipt", "late", "fee", "due", "paid", "cancelled"];
/** What needs the admin comes first, then by date. */
export const byNeed = (a: Entry, b: Entry) =>
  ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) ||
  (a.next?.due || "9999").localeCompare(b.next?.due || "9999") ||
  a.title.localeCompare(b.title, "pt-PT");

export const FILTERS = [
  "all",
  "late",
  "fee",
  "receipt",
  "paid",
  "cancelled",
] as const;
export type Filter = (typeof FILTERS)[number] | "waitlist" | "guests" | `due:${string}`;

export const matches = (entry: Entry, filter: Filter) => {
  if (filter === "all") return true;
  if (filter === "late") return !!entry.late;
  if (filter === "fee")
    return entry.kind !== "cancelled" && entry.next?.key === "deposit";
  if (filter === "receipt")
    return entry.kind !== "cancelled" && entry.receipts.length > 0;
  if (filter.startsWith("due:"))
    return (
      entry.kind !== "cancelled" &&
      entry.steps.some((step) => step.missing > 0 && bucket(step) === filter)
    );
  return entry.kind === filter;
};
export const search = (entry: Entry, query: string) =>
  normalize(query)
    .split(" ")
    .every((word) => entry.search.includes(word));

const bucket = (step: Step): Filter =>
  step.state === "late" ? "late" : `due:${(step.due || "").slice(0, 7)}`;
/** What is still to come in, by month. What is already late comes first. */
export function calendar(entries: Entry[]) {
  const months = new Map<Filter, { amount: number; people: Set<string> }>();
  for (const entry of entries) {
    if (entry.kind === "cancelled") continue;
    for (const step of entry.steps) {
      if (!step.missing) continue;
      const key = bucket(step);
      const month = months.get(key) || { amount: 0, people: new Set() };
      month.amount += step.missing;
      month.people.add(entry.id);
      months.set(key, month);
    }
  }
  return [...months]
    .map(([key, { amount, people }]) => ({ key, amount, bookings: people.size }))
    .sort((a, b) =>
      a.key === "late" ? -1 : b.key === "late" ? 1 : a.key.localeCompare(b.key),
    );
}
export function totals(entries: Entry[]) {
  const active = entries.filter((entry) => entry.kind !== "cancelled");
  return {
    received: active.reduce((sum, entry) => sum + entry.paid, 0),
    owed: active.reduce((sum, entry) => sum + entry.owed, 0),
  };
}

export type Traveller = Pilgrim & {
  entry: Entry;
  name: string;
  food: ReturnType<typeof getDietaryInfo>;
};
export const travellers = (entries: Entry[]): Traveller[] =>
  entries
    .filter((entry) => entry.kind !== "cancelled")
    .flatMap((entry) =>
      entry.people.map((person) => ({
        ...person,
        entry,
        name: properName(person.full_name),
        food: getDietaryInfo(person),
      })),
    )
    .sort((a, b) => a.name.localeCompare(b.name, "pt-PT"));

const cell = (value: unknown) => {
  const text = String(value ?? "");
  // Phone numbers start with "+" too, and those are harmless.
  const formula = /^\s*[=+@-]/u.test(text) && !/^\+?[\d\s().-]+$/.test(text);
  const safe = formula ? `'${text}` : text;
  return `"${safe.replace(/"/g, '""')}"`;
};
/** One line per person, ready for Excel. */
export const bookingsCsv = (entries: Entry[]) =>
  "\uFEFF" +
  [
    [
      "Reserva",
      "Nome",
      "Email",
      "Telemóvel",
      "Quarto",
      "Voo",
      "Pago",
      "Total",
      "Em falta",
      "Em atraso",
      "Alergias",
      "Notas",
      "Inscrição",
    ],
    ...entries.flatMap((entry) =>
      entry.people.map((p) => [
        entry.id.slice(0, 8),
        p.full_name,
        contact(p.email) || "",
        p.phone || "",
        roomLabel(p.room_type),
        flightLabel(p.flight_option),
        entry.paid,
        entry.total,
        entry.owed,
        entry.late?.amount || 0,
        getDietaryInfo(p).answer,
        p.notes || "",
        civilDay(new Date(entry.booking.created_at)),
      ]),
    ),
  ]
    .map((row) => row.map(cell).join(";"))
    .join("\r\n");
