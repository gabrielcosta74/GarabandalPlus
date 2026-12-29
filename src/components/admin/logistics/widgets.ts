import {
  proformaOf,
  stayCostOf,
  type CostRow,
  type HotelStayRow,
  type LogisticsAccounts,
} from "../../../lib/logistics-accounts";
import { daysUntil, uncoveredNights } from "../../../lib/logistics/hotel-rules";
import { euros } from "../dashboard/format";
import { normalize } from "../pilgrimages/list";
import type { Kind, Line } from "./model";

const round = (value: number) => Math.round(value * 100) / 100;
export const later = (iso: string, days: number) =>
  new Date(Date.parse(`${iso}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

/* ---- Where each price comes from ---- */

export type Source = "proforma" | "supplier" | "estimate" | "none";
export const SOURCES: Record<Source, { label: string; short: string }> = {
  proforma: { label: "Com proforma", short: "proforma" },
  supplier: { label: "Dado pelo fornecedor", short: "" },
  estimate: { label: "Estimativa nossa", short: "estimativa" },
  none: { label: "Sem preço", short: "sem preço" },
};
const AGREED = new Set(["prebooked", "confirmed", "paid"]);
/** Until someone says so, a booking already agreed has the supplier's price. */
export const sourceOf = (
  row: Pick<HotelStayRow | CostRow, "agreement" | "priceSource" | "status">,
  total: number,
): Source =>
  proformaOf(row)
    ? "proforma"
    : total <= 0
      ? "none"
      : (row.priceSource ?? (AGREED.has(row.status) ? "supplier" : "estimate"));

/** One price: a stay or a service, even when the list shows them together. */
export type Unit = {
  key: string;
  line: Line;
  stay: HotelStayRow | null;
  cost: CostRow | null;
  total: number;
  source: Source;
};
export const unitsOf = (lines: Line[], mix: LogisticsAccounts["roomMix"]): Unit[] =>
  lines
    .filter((line) => !line.outside)
    .flatMap((line): Unit[] =>
      line.cost
        ? [{ key: line.key, line, stay: null, cost: line.cost, total: line.total, source: sourceOf(line.cost, line.total) }]
        : line.stays.map((stay) => {
            const total = round(stayCostOf(stay, mix).total);
            return { key: `s:${stay.id}`, line, stay, cost: null, total, source: sourceOf(stay, total) };
          }),
    );
const WEAK: Source[] = ["none", "estimate", "supplier", "proforma"];
/** A line is only as sure as the least sure of its prices. */
export const lineSource = (line: Line, units: Unit[]): Source =>
  units
    .filter((unit) => unit.line.key === line.key)
    .map((unit) => unit.source)
    .sort((a, b) => WEAK.indexOf(a) - WEAK.indexOf(b))[0] ?? "none";

export function certainty(units: Unit[]) {
  const sum = (source: Source) =>
    round(units.filter((unit) => unit.source === source).reduce((all, unit) => all + unit.total, 0));
  const proforma = sum("proforma");
  const supplier = sum("supplier");
  const estimate = sum("estimate");
  const total = proforma + supplier + estimate;
  return {
    proforma,
    supplier,
    estimate,
    total,
    missing: units.filter((unit) => unit.source === "none").length,
    // Never says 100% while one price is still a guess.
    share: total ? Math.floor(((proforma + supplier) * 100) / total) : 0,
  };
}

/** What a price may already bring with it. */
export const INCLUDES: Record<Kind, { key: string; label: string }[]> = {
  hotel: [
    { key: "tax", label: "Taxa turística" },
    { key: "water", label: "Água" },
    { key: "wine", label: "Vinho" },
    { key: "coffee", label: "Café" },
    { key: "hall", label: "Sala para o grupo" },
  ],
  restaurant: [
    { key: "water", label: "Água" },
    { key: "wine", label: "Vinho" },
    { key: "coffee", label: "Café" },
    { key: "dessert", label: "Sobremesa" },
  ],
  transport: [
    { key: "tolls", label: "Portagens" },
    { key: "parking", label: "Estacionamento" },
    { key: "driver", label: "Alojamento do motorista" },
  ],
  museum: [
    { key: "guide", label: "Guia" },
    { key: "headsets", label: "Auriculares" },
  ],
  flight: [],
  other: [],
};

/* ---- What comes next ---- */

export type Deadline = {
  key: string;
  date: string;
  daysLeft: number;
  title: string;
  note: string;
  to: { line: string } | { area: "quartos" };
};
export function deadlinesOf(accounts: LogisticsAccounts, lines: Line[], today: string): Deadline[] {
  const list: Omit<Deadline, "daysLeft">[] = [];
  for (const line of lines) {
    for (const item of line.plan.items)
      if (item.left > 0)
        list.push({
          key: `${line.key}:${item.id}`,
          date: item.dueDate,
          title: line.name,
          note: `Pagar ${euros(item.left)}`,
          to: { line: line.key },
        });
    const [stay] = line.stays;
    // What was not done in time is on the list of things to settle instead.
    if (stay?.optionUntil && stay.optionUntil >= today && line.status !== "confirmed")
      list.push({ key: `${line.key}:option`, date: stay.optionUntil, title: line.name, note: "Acaba a opção guardada", to: { line: line.key } });
    if (stay?.roomingListDue && stay.roomingListDue >= today)
      list.push({ key: `${line.key}:rooms`, date: stay.roomingListDue, title: line.name, note: "Enviar a lista de quartos", to: { area: "quartos" } });
  }
  for (const seat of accounts.people)
    if (seat.kind === "held" && seat.holdUntil && seat.holdUntil >= today)
      list.push({ key: `held:${seat.id}`, date: seat.holdUntil, title: seat.name, note: "Acaba o lugar guardado", to: { area: "quartos" } });
  return list
    .map((item) => ({ ...item, daysLeft: daysUntil(item.date, today) }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

/* ---- What trips like this usually need ---- */

export type PresetKey = "guide" | "insurance" | "tips" | "tickets" | "material";
export const PRESETS: {
  key: PresetKey;
  label: string;
  kind: "other" | "museum";
  name: string;
  basis: "each" | "total";
  words: RegExp;
}[] = [
  { key: "guide", label: "Guia", kind: "other", name: "Guia", basis: "total", words: /\bguias?\b/ },
  { key: "insurance", label: "Seguro", kind: "other", name: "Seguro de viagem", basis: "each", words: /\bseguros?\b/ },
  { key: "tips", label: "Gorjetas", kind: "other", name: "Gorjetas", basis: "each", words: /\bgorjetas?\b/ },
  { key: "tickets", label: "Entradas", kind: "museum", name: "", basis: "each", words: /\b(entradas?|bilhetes?|museus?)\b/ },
  { key: "material", label: "Material", kind: "other", name: "Material do peregrino", basis: "each", words: /\b(material|lencos?|cadernos?|livros?|tercos?)\b/ },
];
export const missingOf = (accounts: Pick<LogisticsAccounts, "costs">) =>
  PRESETS.filter(
    (preset) =>
      !accounts.costs.some(
        (cost) =>
          (preset.key === "tickets" && cost.kind === "museum") ||
          preset.words.test(normalize(`${cost.location} ${cost.supplier}`)),
      ),
  );

/* ---- The days, side by side ---- */

export type Band = {
  key: string;
  line: Line | null;
  title: string;
  from: number;
  to: number;
  /** Two hotels in the same nights sit one above the other. */
  lane: number;
};
export type Day = { date: string; items: Line[]; town: string };
export function calendar(accounts: LogisticsAccounts, lines: Line[]) {
  const { startDate, endDate } = accounts.pilgrimage;
  const hotels = lines.filter((line) => line.kind === "hotel" && line.from && line.to);
  const all = [startDate, endDate, ...hotels.flatMap((line) => [line.from, line.to])].filter(
    (date): date is string => !!date,
  );
  if (all.length < 2) return { days: [] as Day[], bands: [] as Band[] };
  const sorted = [...all].sort();
  const first = sorted[0];
  const count = daysUntil(sorted[sorted.length - 1], first) + 1;
  // Longer than this is a date typed wrong, not a pilgrimage.
  if (count < 2 || count > 45) return { days: [] as Day[], bands: [] as Band[] };
  const short = (city: string) => city.split(/[/,]/)[0].trim();
  const days = Array.from({ length: count }, (_, i): Day => {
    const date = later(first, i);
    const here =
      hotels.find((line) => line.from! <= date && date < line.to!) ??
      [...hotels].reverse().find((line) => line.from! <= date);
    return {
      date,
      town: here ? short(here.place) : "",
      items: lines.filter((line) => line.kind !== "hotel" && line.from === date),
    };
  });
  const at = (date: string) => daysUntil(date, first);
  const free: number[] = [];
  const bands: Band[] = [...hotels]
    .sort((a, b) => a.from!.localeCompare(b.from!))
    .map((line) => {
      const from = at(line.from!);
      const to = at(line.to!);
      const open = free.findIndex((end) => end <= from);
      const lane = open < 0 ? free.length : open;
      free[lane] = to;
      return { key: line.key, line, title: short(line.place) || line.name, from, to, lane };
    });
  const gaps = uncoveredNights(
    hotels.map((line) => ({ checkIn: line.from!, checkOut: line.to!, status: "" })),
    startDate,
    endDate,
  );
  for (const night of gaps) {
    const last = bands[bands.length - 1];
    if (last && !last.line && last.to === at(night)) last.to += 1;
    else bands.push({ key: `gap:${night}`, line: null, title: "Sem hotel", from: at(night), to: at(night) + 1, lane: 0 });
  }
  return { days, bands };
}
