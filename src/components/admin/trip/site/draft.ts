import { parseCountryBasedFlightPolicy } from "../../../../lib/pilgrimage-flight-policy";
import { isRichTextEmpty } from "../../../../lib/rich-text";
import {
  getCivilDateInputValue,
  serializeCivilDateForStorage,
} from "../../../../lib/utils";

/**
 * What the site shows about a trip, as the editor holds it. Nothing here talks
 * to the database: it compares what was loaded with what is on screen, so that
 * saving writes only what the admin changed.
 */

const TEXTS = [
  "title",
  "title_en",
  "slug",
  "status",
  "itinerary_summary",
  "itinerary_summary_en",
  "description",
  "description_en",
  "cover_image",
  "cover_image_en",
  "payment_plan_text",
  "payment_plan_text_en",
  "cancellation_policy_text",
  "cancellation_policy_text_en",
  "accommodation_rating",
  "accommodation_description",
  "accommodation_description_en",
  "transport_type",
  "transport_description",
  "transport_description_en",
  "meeting_point_text",
  "meeting_point_text_en",
  "meeting_end_text",
  "meeting_end_text_en",
  "group_flight_details",
  "group_flight_details_en",
  "flight_info_text",
  "flight_info_text_en",
] as const;
/** One item per line on screen, a list in the database. */
const LISTS = [
  "included_items",
  "included_items_en",
  "not_included_items",
  "not_included_items_en",
] as const;
const DATES = ["start_date", "end_date", "registration_deadline"] as const;
const NUMBERS = [
  "base_price",
  "deposit_value",
  "total_vacancies",
  "flight_price_from",
] as const;
export const ROOMS = ["single", "double", "triple", "quadruple"] as const;
const FLIGHTS = ["BR", "PT"] as const;

type Words = (typeof TEXTS)[number] | (typeof LISTS)[number];
type Room = (typeof ROOMS)[number];
export type Form = Record<Words | (typeof DATES)[number], string> &
  Record<(typeof NUMBERS)[number] | Room | "BR" | "PT", number | null> & {
    checkin_form_enabled: boolean;
    early: boolean;
    launch: string | null;
  };
export type Day = {
  id: string;
  day_number: number | null;
  title: string;
  title_en: string;
  description: string;
  description_en: string;
  images: string[];
};
export type Stop = {
  id: string;
  title: string;
  description: string;
  lat: number | null;
  lng: number | null;
  image_url: string;
};
export type Member = {
  id: string;
  name: string;
  role: string;
  role_en: string;
  country: string;
  image_url: string;
  is_special_guest: boolean;
  description: string;
  description_en: string;
};
export type Draft = {
  form: Form;
  days: Day[];
  stops: Stop[];
  team: Member[];
  /** Portugal and Brazil fly with the agency: the page asks for two estimates. */
  byCountry: boolean;
};
export type Row = Record<string, unknown>;

const text = (value: unknown) => (value == null ? "" : String(value));
const number = (value: unknown) =>
  value == null || value === "" || !Number.isFinite(Number(value))
    ? null
    : Number(value);
const record = (value: unknown): Row =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Row)
    : {};
export const lines = (value: string) =>
  value
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

export function readDraft(
  trip: Row,
  days: Row[],
  stops: Row[],
  team: Row[],
): Draft {
  const pricing = record(trip.pricing_config);
  const rooms = record(pricing.room_supplements);
  const early = record(pricing.early_access);
  const policy = parseCountryBasedFlightPolicy(
    pricing.flight_registration_policy,
  );
  const form = {
    checkin_form_enabled: trip.checkin_form_enabled === true,
    early: early.enabled === true,
    launch: typeof early.public_launch_at === "string" ? early.public_launch_at : null,
    BR: policy?.estimates_eur.BR ?? null,
    PT: policy?.estimates_eur.PT ?? null,
  } as Form;
  for (const key of TEXTS) form[key] = text(trip[key]);
  for (const key of LISTS)
    form[key] = Array.isArray(trip[key])
      ? (trip[key] as unknown[]).map(text).join("\n")
      : "";
  for (const key of DATES) form[key] = getCivilDateInputValue(text(trip[key]));
  for (const key of NUMBERS) form[key] = number(trip[key]);
  for (const key of ROOMS) form[key] = number(rooms[key]);
  return {
    form,
    byCountry: !!policy,
    days: days.map((row, i) => {
      const images = (Array.isArray(row.images) ? row.images : [])
        .map((url) => text(url).trim())
        .filter(Boolean);
      const first = text(row.image_url).trim();
      return {
        id: text(row.id),
        day_number: number(row.day_number) ?? i + 1,
        title: text(row.title),
        title_en: text(row.title_en),
        description: text(row.description),
        description_en: text(row.description_en),
        images: images.length ? images : first ? [first] : [],
      };
    }),
    stops: stops.map((row) => ({
      id: text(row.id),
      title: text(row.title),
      description: text(row.description),
      lat: number(row.lat),
      lng: number(row.lng),
      image_url: text(row.image_url),
    })),
    team: team.map((row) => ({
      id: text(row.id),
      name: text(row.name),
      role: text(row.role),
      role_en: text(row.role_en),
      country: text(row.country),
      image_url: text(row.image_url),
      is_special_guest: row.is_special_guest === true,
      description: text(row.description),
      description_en: text(row.description_en),
    })),
  };
}

/** The columns that changed, ready to be written. Settings kept inside
 * `pricing_config` are left out: see `mergePricing`. */
export function changedColumns(base: Form, form: Form): Row {
  const row: Row = {};
  for (const key of TEXTS)
    if (form[key] !== base[key]) {
      row[key] =
        key === "title"
          ? form.title.trim()
          : key === "slug"
            ? slugify(form.slug)
            : form[key] || null;
    }
  for (const key of LISTS)
    if (form[key] !== base[key]) row[key] = lines(form[key]);
  for (const key of DATES)
    if (form[key] !== base[key])
      row[key] = serializeCivilDateForStorage(form[key]);
  for (const key of NUMBERS)
    if (form[key] !== base[key])
      row[key] = form[key];
  if (form.checkin_form_enabled !== base.checkin_form_enabled)
    row.checkin_form_enabled = form.checkin_form_enabled;
  return row;
}

/**
 * Puts the changed settings into the configuration as it is now in the
 * database. It also holds settings this editor does not show (instalment
 * deadline, invoice series, scarcity…), and those must come out untouched.
 * Returns null when nothing in it changed.
 */
export function mergePricing(now: unknown, base: Form, form: Form): Row | null {
  const next = { ...record(now) };
  let changed = false;
  for (const room of ROOMS)
    if (form[room] !== base[room]) {
      next.room_supplements = {
        ...record(next.room_supplements),
        [room]: form[room] || 0,
      };
      changed = true;
    }
  for (const country of FLIGHTS)
    if (form[country] !== base[country]) {
      const policy = record(next.flight_registration_policy);
      next.flight_registration_policy = {
        ...policy,
        estimates_eur: {
          ...record(policy.estimates_eur),
          [country]: form[country],
        },
      };
      changed = true;
    }
  if (form.early !== base.early || form.launch !== base.launch) {
    next.early_access = {
      ...record(next.early_access),
      ...(form.early !== base.early && { enabled: form.early }),
      ...(form.launch !== base.launch && { public_launch_at: form.launch }),
    };
    changed = true;
  }
  return changed ? next : null;
}

const same = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);

/** Every row is written together, so the order on the site is always whole. */
export function listChanges<T extends { id: string }>(
  base: T[],
  now: T[],
  pilgrimage_id: string,
  toRow: (item: T) => Row,
): { save: Row[]; remove: string[] } | null {
  if (same(base, now)) return null;
  const kept = new Set(now.map((item) => item.id));
  return {
    save: now.map((item, i) => ({
      ...toRow(item),
      id: item.id,
      pilgrimage_id,
      display_order: i + 1,
    })),
    remove: base.filter((item) => !kept.has(item.id)).map((item) => item.id),
  };
}
export const dayRow = (day: Day): Row => ({
  ...day,
  image_url: day.images[0] || "",
});
export const stopRow = (stop: Stop): Row => ({ ...stop });
export const memberRow = (member: Member): Row => ({
  ...member,
  name: member.name.trim(),
  country: member.country.trim().toUpperCase(),
});

/* ---------------------------------------------------------------- Parts */

export const PARTS = [
  { key: "essencial", label: "Essencial" },
  { key: "precos", label: "Preços" },
  { key: "viagem", label: "Voos e hotéis" },
  { key: "programa", label: "Programa" },
  { key: "mapa", label: "Mapa" },
  { key: "equipa", label: "Equipa" },
  { key: "lancamento", label: "Lançamento" },
  { key: "ver", label: "Pré-visualização" },
] as const;
export type Part = (typeof PARTS)[number]["key"];
export type Lang = "pt" | "en";

type Pair = { pt: Words; en: Words; rich?: boolean; list?: boolean };
/** The words of the trip that exist in both languages. */
const PAIRS: Partial<Record<Part, Pair[]>> = {
  essencial: [
    { pt: "title", en: "title_en" },
    { pt: "itinerary_summary", en: "itinerary_summary_en" },
    { pt: "description", en: "description_en", rich: true },
  ],
  precos: [
    { pt: "payment_plan_text", en: "payment_plan_text_en", rich: true },
    {
      pt: "cancellation_policy_text",
      en: "cancellation_policy_text_en",
      rich: true,
    },
    { pt: "included_items", en: "included_items_en", list: true },
    { pt: "not_included_items", en: "not_included_items_en", list: true },
  ],
  viagem: [
    {
      pt: "accommodation_description",
      en: "accommodation_description_en",
      rich: true,
    },
    { pt: "transport_description", en: "transport_description_en", rich: true },
    { pt: "meeting_point_text", en: "meeting_point_text_en", rich: true },
    { pt: "meeting_end_text", en: "meeting_end_text_en", rich: true },
    { pt: "group_flight_details", en: "group_flight_details_en", rich: true },
    { pt: "flight_info_text", en: "flight_info_text_en", rich: true },
  ],
};
/** The parts that have words to write in English. */
export const TRANSLATED: Part[] = ["essencial", "precos", "viagem", "programa", "equipa"];

export type Untranslated = {
  source: string;
  list?: boolean;
  /** Puts the English words in the draft, unless someone wrote them meanwhile. */
  apply: (draft: Draft, words: string) => Draft;
};
const blank = isRichTextEmpty;

/** Portuguese words with no English version yet, in one part or in all. */
export function untranslated(draft: Draft, part?: Part): Untranslated[] {
  const found: Untranslated[] = [];
  const wanted = (key: Part) => !part || part === key;
  for (const [key, pairs] of Object.entries(PAIRS))
    if (wanted(key as Part))
      for (const { pt, en, list } of pairs)
        if (!blank(draft.form[pt]) && blank(draft.form[en]))
          found.push({
            source: draft.form[pt],
            list,
            apply: (d, words) =>
              blank(d.form[en])
                ? { ...d, form: { ...d.form, [en]: words } }
                : d,
          });
  const inList = <K extends "days" | "team">(
    list: K,
    pairs: readonly (readonly [string, string])[],
  ) => {
    for (const item of draft[list] as unknown as Record<string, string>[])
      for (const [pt, en] of pairs)
        if (!blank(item[pt]) && blank(item[en]))
          found.push({
            source: item[pt],
            apply: (d, words) => ({
              ...d,
              [list]: (d[list] as unknown as Record<string, string>[]).map(
                (row) =>
                  row.id === item.id && blank(row[en])
                    ? { ...row, [en]: words }
                    : row,
              ),
            }),
          });
  };
  if (wanted("programa"))
    inList("days", [
      ["title", "title_en"],
      ["description", "description_en"],
    ]);
  if (wanted("equipa"))
    inList("team", [
      ["role", "role_en"],
      ["description", "description_en"],
    ]);
  return found;
}

const count = (n: number, one: string, many: string) =>
  `${n} ${n === 1 ? one : many}`;

/** What is still missing in a part, one thing at a time. */
export function gaps(draft: Draft, part: Part): string[] {
  const { form, days, stops, team } = draft;
  const open = (...checks: [boolean, string][]) =>
    checks.filter(([gone]) => gone).map(([, name]) => name);
  const some = (n: number, one: string, many: string, what: string) =>
    n ? [`${count(n, one, many)} ${what}`] : [];
  switch (part) {
    case "essencial":
      return open(
        [!form.title.trim(), "o título"],
        [!form.slug.trim(), "o endereço"],
        [!form.start_date || !form.end_date, "a data"],
        [!form.cover_image.trim(), "a capa"],
        [!form.itinerary_summary.trim(), "o percurso"],
        [blank(form.description), "a descrição"],
        [!form.total_vacancies, "os lugares"],
      );
    case "precos":
      return open(
        [!form.base_price, "o preço"],
        [form.deposit_value === null, "a taxa"],
        [!lines(form.included_items).length, "o que inclui"],
        [blank(form.payment_plan_text), "o plano de pagamento"],
        [blank(form.cancellation_policy_text), "o cancelamento"],
      );
    case "viagem":
      return open(
        [blank(form.accommodation_description), "o hotel"],
        [blank(form.transport_description), "o transporte"],
        [blank(form.meeting_point_text), "o encontro"],
        [blank(form.meeting_end_text), "o regresso"],
        [blank(form.flight_info_text), "o voo próprio"],
      );
    case "programa":
      if (!days.length) return ["Sem dias"];
      return [
        ...some(
          days.filter((d) => !d.title.trim() || blank(d.description)).length,
          "dia",
          "dias",
          "por escrever",
        ),
        ...some(
          days.filter((d) => !d.images.length).length,
          "dia",
          "dias",
          "sem fotos",
        ),
      ];
    case "mapa":
      if (!stops.length) return ["Sem paragens"];
      return [
        ...some(
          stops.filter((s) => s.lat === null || s.lng === null).length,
          "paragem",
          "paragens",
          "sem local",
        ),
        ...some(
          stops.filter((s) => !s.image_url.trim()).length,
          "paragem",
          "paragens",
          "sem foto",
        ),
      ];
    case "equipa":
      if (!team.length) return ["Ninguém ainda"];
      return some(
        team.filter((m) => !m.image_url.trim()).length,
        "pessoa",
        "pessoas",
        "sem foto",
      );
    default:
      return [];
  }
}
/** The parts made of fields name the ones left empty. */
const NAMED: Part[] = ["essencial", "precos", "viagem"];
/** For the menu: a few words, or nothing. */
export function missing(draft: Draft, part: Part): string {
  const open = gaps(draft, part);
  if (!NAMED.includes(part) || !open.length) return open[0] || "";
  return open.length > 1 ? `Faltam ${open.length} coisas` : `Falta ${open[0]}`;
}
/** For the part itself: "Falta o transporte, o encontro e o voo próprio." */
export function missingInFull(draft: Draft, part: Part): string {
  const open = gaps(draft, part);
  const all = open.join(", ").replace(/, ([^,]+)$/, " e $1");
  return all && (NAMED.includes(part) ? `Falta ${all}.` : `${all}.`);
}

/** Reasons why this cannot be saved, with the part where each is fixed. */
export function problems({ form, days, stops, team }: Draft): {
  part: Part;
  text: string;
}[] {
  const found: { part: Part; text: string }[] = [];
  const say = (part: Part, bad: boolean, text: string) => {
    if (bad) found.push({ part, text });
  };
  say("essencial", !form.title.trim(), "Escreva o título.");
  say("essencial", !form.slug.trim(), "Escreva o endereço da página.");
  say(
    "essencial",
    !form.start_date || !form.end_date,
    "Escolha o dia de partida e o de regresso.",
  );
  say(
    "essencial",
    !!form.start_date && !!form.end_date && form.end_date < form.start_date,
    "O regresso é antes da partida.",
  );
  say("essencial", form.total_vacancies === null, "Escreva quantos lugares há.");
  say("precos", form.base_price === null, "Escreva o valor da peregrinação.");
  say(
    "precos",
    form.deposit_value === null,
    "Escreva a taxa de inscrição, mesmo que seja 0.",
  );
  say(
    "programa",
    days.some((day) => !day.day_number || day.day_number < 1),
    "Há um dia sem número.",
  );
  say(
    "mapa",
    stops.some((stop) => stop.lat === null || stop.lng === null),
    "Há uma paragem sem local. Procure o local ou retire-a.",
  );
  say(
    "equipa",
    team.some((member) => !member.name.trim()),
    "Há uma pessoa da equipa sem nome.",
  );
  return found;
}

const PART_OF: Partial<Record<keyof Form, Part>> = {
  base_price: "precos",
  deposit_value: "precos",
  flight_price_from: "viagem",
  accommodation_rating: "viagem",
  transport_type: "viagem",
  checkin_form_enabled: "viagem",
  BR: "viagem",
  PT: "viagem",
  early: "lancamento",
  launch: "lancamento",
};
for (const room of ROOMS) PART_OF[room] = "precos";
for (const [part, pairs] of Object.entries(PAIRS))
  for (const { pt, en } of pairs) PART_OF[pt] = PART_OF[en] = part as Part;

/** The parts with something that is not saved yet, in the order of the menu. */
export function changedParts(base: Draft, now: Draft): Part[] {
  const parts = new Set<Part>();
  for (const key of Object.keys(now.form) as (keyof Form)[])
    if (now.form[key] !== base.form[key]) parts.add(PART_OF[key] || "essencial");
  if (!same(base.days, now.days)) parts.add("programa");
  if (!same(base.stops, now.stops)) parts.add("mapa");
  if (!same(base.team, now.team)) parts.add("equipa");
  return PARTS.map(({ key }) => key).filter((key) => parts.has(key));
}

/** "Caminho Mariano, Outubro 2027" → "caminho-mariano-outubro-2027". */
export const slugify = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
