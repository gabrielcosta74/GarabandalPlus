import {
  costTotalOf,
  proformaOf,
  stayCostOf,
  type CostRow,
  type HotelStayRow,
  type LogisticsAccounts,
  type QuoteRow,
  type StayAgreement,
} from "../../../lib/logistics-accounts";
import {
  daysUntil,
  hotelAlerts,
  scheduleOf,
  uncoveredNights,
  type HotelAlert,
} from "../../../lib/logistics/hotel-rules";
import { euros, price } from "../dashboard/format";
import { normalize } from "../pilgrimages/list";
import { roomPlan } from "./rooms";
import { missingOf } from "./widgets";

export type Kind = "hotel" | CostRow["kind"];
export const KINDS: Record<Kind, { one: string; many: string }> = {
  hotel: { one: "Hotel", many: "Hotéis" },
  restaurant: { one: "Refeição", many: "Refeições" },
  transport: { one: "Transporte", many: "Transporte" },
  museum: { one: "Visita", many: "Visitas" },
  other: { one: "Outro custo", many: "Outros" },
  flight: { one: "Voo", many: "Voos" },
};
/** "Paid" is not a step: the money says it. Old rows marked paid are confirmed. */
export const STEPS = [
  { key: "idea", label: "A pensar" },
  { key: "requested", label: "Pedido" },
  { key: "prebooked", label: "Pré-reserva" },
  { key: "confirmed", label: "Confirmado" },
] as const;
export const stepOf = (status: string) =>
  STEPS.find(({ key }) => key === status) ??
  (status === "paid" ? STEPS[3] : STEPS[0]);

/** One thing we pay for. Nights in a row at the same hotel are one line. */
export type Line = {
  key: string;
  kind: Kind;
  name: string;
  place: string;
  from: string | null;
  to: string | null;
  nights: number;
  status: string;
  total: number;
  paid: number;
  left: number;
  /** The flight is bought by each pilgrim: it never enters the accounts. */
  outside: boolean;
  stays: HotelStayRow[];
  cost: CostRow | null;
  agreement: StayAgreement | null;
  plan: ReturnType<typeof scheduleOf>;
};

const round = (value: number) => Math.round(value * 100) / 100;
const ORDER = ["idea", "requested", "prebooked", "confirmed"];

function stayLine(
  stays: HotelStayRow[],
  mix: LogisticsAccounts["roomMix"],
  today: string,
): Line {
  const [first] = stays;
  const costs = stays.map((stay) => stayCostOf(stay, mix));
  const total = round(costs.reduce((sum, cost) => sum + cost.total, 0));
  const paid = round(stays.reduce((sum, stay) => sum + stay.paidAmount, 0));
  const left = Math.max(0, round(total - paid));
  const written = stays.flatMap((stay) => stay.installments);
  const due = stays.map((stay) => stay.dueDate).find(Boolean);
  return {
    key: `s:${first.id}`,
    kind: "hotel",
    name: first.hotel || "Hotel por escolher",
    place: first.city,
    from: first.checkIn,
    to: stays[stays.length - 1].checkOut,
    nights: costs.reduce((sum, cost) => sum + cost.nights, 0),
    // The least advanced of them is what is still missing.
    status: [...stays]
      .map((stay) => stepOf(stay.status).key as string)
      .sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b))[0],
    total,
    paid,
    left,
    outside: false,
    stays,
    cost: null,
    agreement: stays.find((stay) => stay.agreement)?.agreement ?? null,
    plan: planOf(written, due, total, left, paid, today),
  };
}
const planOf = (
  written: HotelStayRow["installments"],
  due: string | null | undefined,
  total: number,
  left: number,
  paid: number,
  today: string,
) =>
  scheduleOf(
    written.length || !due || left < 0.5
      ? written
      : [{ id: "due", label: "Pagamento", dueDate: due, amount: total, notes: null }],
    paid,
    today,
  );

function costLine(cost: CostRow, beds: number, today: string): Line {
  const outside = cost.kind === "flight";
  const total = outside ? 0 : round(costTotalOf(cost, beds));
  const paid = outside ? 0 : cost.paidAmount;
  const left = Math.max(0, round(total - paid));
  return {
    key: `c:${cost.id}`,
    kind: cost.kind,
    name: cost.location || cost.supplier || KINDS[cost.kind].one,
    place: cost.location ? cost.supplier : "",
    from: cost.date,
    to: null,
    nights: 0,
    status: stepOf(cost.status).key,
    total,
    paid,
    left,
    outside,
    stays: [],
    cost,
    agreement: cost.agreement ?? null,
    plan: planOf([], cost.dueDate, total, left, paid, today),
  };
}

export function linesOf(accounts: LogisticsAccounts, today: string): Line[] {
  const groups: HotelStayRow[][] = [];
  const stays = [...accounts.stays].sort((a, b) =>
    a.checkIn.localeCompare(b.checkIn),
  );
  for (const stay of stays) {
    const before = groups.find((group) => {
      const last = group[group.length - 1];
      return (
        last.checkOut === stay.checkIn &&
        !!stay.hotel &&
        normalize(last.hotel) === normalize(stay.hotel)
      );
    });
    if (before) before.push(stay);
    else groups.push([stay]);
  }
  return [
    ...groups.map((group) => stayLine(group, accounts.roomMix, today)),
    ...accounts.costs.map((cost) =>
      costLine(cost, accounts.revenue.beds, today),
    ),
  ];
}

export type Stage = {
  key: string;
  title: string;
  from: string | null;
  to: string | null;
  nights: number;
  /** Nights of the trip with nowhere to sleep. */
  gap?: boolean;
  lines: Line[];
};
/** The trip told in order: each place we sleep in, with what happens there. */
export function stagesOf(
  lines: Line[],
  trip: { start: string | null; end: string | null },
): Stage[] {
  const hotels = lines.filter((line) => line.kind === "hotel");
  const stages: Stage[] = [];
  for (const line of hotels) {
    const last = stages[stages.length - 1];
    if (last && line.from! < last.to!) {
      last.lines.push(line);
      if (line.to! > last.to!) last.to = line.to;
      if (line.place && !last.title.includes(line.place))
        last.title += ` e ${line.place}`;
    } else
      stages.push({
        key: line.key,
        title: line.place || line.name,
        from: line.from,
        to: line.to,
        nights: 0,
        lines: [line],
      });
  }
  if (hotels.length) {
    const missing = uncoveredNights(
      hotels.map((line) => ({
        checkIn: line.from!,
        checkOut: line.to!,
        status: "",
      })),
      trip.start,
      trip.end,
    );
    missing.forEach((night, i) => {
      const next = new Date(Date.parse(`${night}T00:00:00Z`) + 86_400_000)
        .toISOString()
        .slice(0, 10);
      const open = stages.find((stage) => stage.gap && stage.to === night);
      if (i && open) open.to = next;
      else
        stages.push({
          key: `gap:${night}`,
          title: "Sem hotel",
          from: night,
          to: next,
          nights: 0,
          gap: true,
          lines: [],
        });
    });
    stages.sort((a, b) => a.from!.localeCompare(b.from!));
  }
  for (const stage of stages)
    stage.nights = daysUntil(stage.to!, stage.from!);
  const whole: Stage = {
    key: "whole",
    title: "Toda a viagem",
    from: null,
    to: null,
    nights: 0,
    lines: [],
  };
  const extra = (key: string, title: string): Stage => ({ ...whole, key, title, lines: [] });
  const before = extra("before", "Antes da partida");
  const after = extra("after", "Regresso");
  const dated = lines
    .filter((line) => line.kind !== "hotel")
    .sort((a, b) => (a.from || "").localeCompare(b.from || ""));
  for (const line of dated) {
    if (!line.from) whole.lines.push(line);
    else if (!stages.length) after.lines.push(line);
    else {
      const stage = [...stages].reverse().find((s) => s.from! <= line.from!);
      if (!stage) before.lines.push(line);
      else if (stage === stages[stages.length - 1] && line.from >= stage.to!)
        after.lines.push(line);
      else stage.lines.push(line);
    }
  }
  if (!stages.length) after.title = "Com data marcada";
  return [whole, before, ...stages, after].filter(
    (stage) => stage.lines.length || stage.gap,
  );
}

/** Proposals for the same town, "Perugia" for "Perugia / Assis". */
export const quotesFor = (quotes: QuoteRow[], city: string) => {
  const parts = city.split(/[/,]/).map(normalize).filter(Boolean);
  return quotes.filter((quote) => {
    const town = normalize(quote.city);
    return !!town && parts.some((p) => p.includes(town) || town.includes(p));
  });
};
/** What a proposal would cost for the nights of a stay. */
export const quoteTotal = (
  quote: QuoteRow,
  stays: HotelStayRow[],
  mix: { shared: number; single: number },
) =>
  round(
    stays.reduce(
      (sum, stay) =>
        sum +
        stayCostOf(
          {
            ...stay,
            sharedPricePerNight: quote.sharedPricePerPerson,
            singleSupplementPerNight: Math.max(
              0,
              quote.singlePricePerPerson - quote.sharedPricePerPerson,
            ),
            cityTaxPerPersonNight: quote.cityTax,
            freePerN: quote.freePerN || 0,
            agreement: null,
            lines: [],
          },
          mix,
        ).total,
      0,
    ),
  );

/** "Autocarro Itália (53 lugares)" says how many fit in each one. */
export const seatsIn = (cost: CostRow) =>
  Number(
    /(\d+)\s*lugares/i.exec(`${cost.location} ${cost.supplier} ${cost.notes || ""}`)?.[1],
  ) || 0;

/** One change to one row, with what was there before so it can be undone. */
export type Write = {
  table: "stays" | "costs";
  id: string;
  values: Record<string, unknown>;
  before: Record<string, unknown>;
};
/** A way out offered with the problem, with what it does to the total. */
export type Fix = { label: string; change: number; writes: Write[] };
export type Todo = {
  key: string;
  level: HotelAlert["level"];
  kind: Kind | "rooms" | "money";
  title: string;
  detail: string;
  to: { line: string } | { area: "quartos" } | { filter: Kind } | { gap: string } | { add: true };
  fixes?: Fix[];
};

const people = (n: number) => (n === 1 ? "1 pessoa" : `${n} pessoas`);

/** Only what asks the admin for something, the most urgent first. */
export function todosOf(
  accounts: LogisticsAccounts,
  lines: Line[],
  today: string,
): Todo[] {
  const { startDate, endDate } = accounts.pilgrimage;
  const ahead = startDate ? daysUntil(startDate, today) : null;
  const near = (days: number) => ahead !== null && ahead >= 0 && ahead <= days;
  // Once the trip is over nothing here can be decided any more, except money.
  const over = endDate ? daysUntil(endDate, today) < 0 : false;

  const alerts = lines
    .filter((line) => !line.outside)
    .flatMap((line) =>
      hotelAlerts(
        [
          {
            id: line.key,
            hotel: line.name,
            checkIn: line.from || "",
            checkOut: line.to || "",
            status: line.status,
            paid: line.paid,
            transferTotal: line.total,
            linesTransfer: line.stays.some((stay) => stay.lines.length)
              ? stayCostOf(line.stays[0], accounts.roomMix).linesTransfer
              : null,
            installments: line.stays.flatMap((stay) => stay.installments),
            agreement: proformaOf(line),
            optionUntil: over ? null : (line.stays[0]?.optionUntil ?? null),
            roomingListDue: over ? null : (line.stays[0]?.roomingListDue ?? null),
            legacyDueDate: line.plan.next?.id === "due" ? line.plan.next.dueDate : null,
          },
        ],
        { start: null, end: null },
        today,
      ),
    )
    .map(
      (alert): Todo => ({
        key: `${alert.kind}:${alert.stayId}:${alert.date || ""}`,
        level: alert.level,
        kind: lines.find((line) => line.key === alert.stayId)!.kind,
        title: alert.title,
        detail: alert.detail,
        to: { line: alert.stayId! },
      }),
    );
  if (over) return alerts;

  const more: Todo[] = [];
  const { beds } = accounts.revenue;
  for (const line of lines) {
    if (line.kind !== "transport" || !line.cost) continue;
    const seats = seatsIn(line.cost);
    const many = Math.max(1, line.cost.pax ?? 1);
    if (seats && seats * many < beds) {
      const need = Math.ceil(beds / seats);
      more.push({
        key: `seats:${line.key}:${beds}`,
        level: "waiting",
        kind: "transport",
        title: `Faltam ${beds - seats * many} lugares no autocarro`,
        detail: `${many === 1 ? `Há 1 no orçamento, com ${seats} lugares` : `Há ${many} no orçamento, com ${seats} lugares cada`}, para ${people(beds)}.`,
        to: { line: line.key },
        // With a proforma the total is the supplier's, not ours to change.
        fixes: proformaOf(line)
          ? undefined
          : [
              {
                label: `Passar para ${need} autocarros`,
                change: line.cost.unitPrice * (need - many),
                writes: [
                  { table: "costs", id: line.cost.id, values: { pax: need }, before: { pax: line.cost.pax } },
                ],
              },
            ],
      });
    }
  }
  for (const line of lines) {
    if (line.kind !== "hotel" || proformaOf(line)) continue;
    const twice = line.stays.filter(
      (stay) => stay.includes?.includes("tax") && stay.cityTaxPerPersonNight > 0 && !stay.lines.length,
    );
    if (twice.length) {
      const extra = twice.reduce((sum, stay) => sum + stayCostOf(stay, accounts.roomMix).cityTax, 0);
      more.push({
        key: `twice:${line.key}`,
        level: "waiting",
        kind: "hotel",
        title: `Taxa contada duas vezes no ${line.name}`,
        detail: `O preço já inclui a taxa turística, e estamos a somar mais ${euros(extra)}.`,
        to: { line: line.key },
        fixes: [
          {
            label: "Deixar de somar a taxa",
            change: -extra,
            writes: twice.map((stay) => ({
              table: "stays" as const,
              id: stay.id,
              values: { city_tax_per_person_night: 0 },
              before: { city_tax_per_person_night: stay.cityTaxPerPersonNight },
            })),
          },
        ],
      });
      continue;
    }
    const quote = accounts.quotes.find(
      (item) => item.cityTax > 0 && normalize(item.hotel) === normalize(line.name),
    );
    const bare = line.stays.filter(
      (stay) => !stay.cityTaxPerPersonNight && !stay.includes?.includes("tax"),
    );
    if (!quote || !bare.length) continue;
    const extra = bare.reduce((sum, stay) => {
      const { pax, nights } = stayCostOf(stay, accounts.roomMix);
      return sum + quote.cityTax * pax * nights;
    }, 0);
    more.push({
      key: `tax:${line.key}`,
      level: "waiting",
      kind: "hotel",
      title: `Taxa turística a zero no ${line.name}`,
      detail: `A proposta dizia ${price(quote.cityTax)} por pessoa e noite${extra ? `: mais ${euros(extra)}` : ""}.`,
      to: { line: line.key },
      fixes: [
        {
          label: `Somar ${price(quote.cityTax)} por pessoa e noite`,
          change: extra,
          writes: bare.map((stay) => ({
            table: "stays" as const,
            id: stay.id,
            values: { city_tax_per_person_night: quote.cityTax },
            before: { city_tax_per_person_night: 0 },
          })),
        },
        ...(accounts.pricing
          ? [
              {
                label: "Já está incluída no preço",
                change: 0,
                writes: bare.map((stay) => ({
                  table: "stays" as const,
                  id: stay.id,
                  values: { includes: [...(stay.includes || []), "tax"] },
                  before: { includes: stay.includes || [] },
                })),
              },
            ]
          : []),
      ],
    });
  }
  const missing = lines.length ? missingOf(accounts) : [];
  if (missing.length)
    more.push({
      key: `usual:${missing.map(({ key }) => key).join()}`,
      level: "neutral",
      kind: "other",
      title: "Custos que costumam faltar",
      detail: missing.map(({ label }) => label).join(", "),
      to: { add: true },
    });
  const gaps = lines.some((line) => line.kind === "hotel")
    ? uncoveredNights(
        lines
          .filter((line) => line.kind === "hotel")
          .map((line) => ({ checkIn: line.from!, checkOut: line.to!, status: "" })),
        startDate,
        endDate,
      )
    : [];
  if (gaps.length)
    more.push({
      key: `gap:${gaps.join()}`,
      level: "waiting",
      kind: "hotel",
      title: gaps.length === 1 ? "Uma noite sem hotel" : `${gaps.length} noites sem hotel`,
      detail: gaps.length === 1 ? day(gaps[0]) : `A primeira é a ${day(gaps[0])}`,
      to: { gap: gaps[0] },
    });
  if (near(150))
    for (const line of lines)
      if (line.kind === "hotel" && line.status === "idea")
        more.push({
          key: `idea:${line.key}`,
          level: "neutral",
          kind: "hotel",
          title: `${line.name} por reservar`,
          detail: `${range(line.from, line.to)}, em ${line.place || "cidade por escolher"}`,
          to: { line: line.key },
        });
  const meals = lines.filter(
    (line) => line.kind === "restaurant" && line.status === "idea" && !line.cost!.supplier,
  );
  if (meals.length && near(150))
    more.push({
      key: `meals:${meals.length}`,
      level: "neutral",
      kind: "restaurant",
      title: meals.length === 1 ? "Uma refeição sem restaurante" : `${meals.length} refeições sem restaurante`,
      detail: meals.map((line) => line.name).join(", "),
      to: meals.length === 1 ? { line: meals[0].key } : { filter: "restaurant" },
    });
  if (accounts.rooms.length) {
    const plan = roomPlan(accounts);
    if (plan.waiting.length)
      more.push({
        key: `rooms:${plan.waiting.length}`,
        level: near(30) ? "waiting" : "neutral",
        kind: "rooms",
        title: `${people(plan.waiting.length)} sem quarto`,
        detail: plan.waiting.slice(0, 3).map((p) => p.short).join(", ") + (plan.waiting.length > 3 ? "…" : ""),
        to: { area: "quartos" },
      });
    if (plan.problems)
      more.push({
        key: `clash:${plan.problems}`,
        level: "neutral",
        kind: "rooms",
        title: plan.problems === 1 ? "Um quarto por rever" : `${plan.problems} quartos por rever`,
        detail: "Gente a mais ou um tipo de quarto que não foi o pedido",
        to: { area: "quartos" },
      });
  }
  for (const seat of accounts.people)
    if (seat.kind === "held" && seat.holdUntil && daysUntil(seat.holdUntil, today) <= 7)
      more.push({
        key: `held:${seat.id}:${seat.holdUntil}`,
        level: seat.holdUntil < today ? "alert" : "waiting",
        kind: "rooms",
        title: `Lugar guardado para ${seat.name}`,
        detail: seat.holdUntil < today ? `O prazo acabou a ${day(seat.holdUntil)}` : `Guardado até ${day(seat.holdUntil)}`,
        to: { area: "quartos" },
      });
  const rank = { alert: 0, waiting: 1, neutral: 2 };
  return [...alerts, ...more].sort((a, b) => rank[a.level] - rank[b.level]);
}

/** Every payment still to make, by date; what has no date comes apart. */
export function paymentsOf(lines: Line[]) {
  const dated = lines
    .flatMap((line) =>
      line.plan.items
        .filter((item) => item.left > 0)
        .map((item) => ({ ...item, line })),
    )
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const undated = lines
    .map((line) => ({
      line,
      amount: round(
        line.left - line.plan.items.reduce((sum, item) => sum + item.left, 0),
      ),
    }))
    .filter(({ amount }) => amount > 0.5);
  return {
    dated,
    undated,
    withoutDate: undated.reduce((sum, item) => sum + item.amount, 0),
  };
}

// Asked one at a time: together, Portuguese turns the month into a number.
const NAMES = (["month", "weekday"] as const).map(
  (part) => new Intl.DateTimeFormat("pt-PT", { timeZone: "UTC", [part]: "short" }),
);
const parts = (iso: string) => {
  const [month, week] = NAMES.map((name) =>
    name.format(new Date(`${iso}T12:00:00Z`)).replace(".", "").slice(0, 3),
  );
  return { day: String(Number(iso.slice(8, 10))), month, week };
};
/** "5 abr" */
export const day = (iso: string) => {
  const p = parts(iso);
  const year = iso.slice(0, 4);
  return `${p.day} ${p.month}${year < String(new Date().getFullYear()) ? ` ${year}` : ""}`;
};
/** "sex, 9 abr" */
export const weekday = (iso: string) => `${parts(iso).week}, ${day(iso)}`;
/** "5 a 8 abr", "30 mar a 2 abr" */
export const range = (from: string | null, to: string | null) => {
  if (!from) return "";
  if (!to || to === from) return day(from);
  return from.slice(0, 7) === to.slice(0, 7)
    ? `${parts(from).day} a ${day(to)}`
    : `${day(from)} a ${day(to)}`;
};
export const nightsLabel = (n: number) => (n === 1 ? "1 noite" : `${n} noites`);

/** The trip with another number of people, starting from today's budget. */
export function simulator(accounts: LogisticsAccounts) {
  const { beds, courtesy, paying, expected, held, heldValue, kept = 0 } = accounts.revenue;
  const { shared, single } = accounts.roomMix;
  const known = shared + single;
  const alone = known ? single / known : 0;
  const { basePrice, depositValue } = accounts.pilgrimage;
  const each = paying ? expected / paying : basePrice + depositValue;
  const at = (pax: number) => {
    const same = pax === beds;
    const one = same ? single : Math.round(pax * alone);
    const mix = same ? { shared, single } : { shared: pax - one, single: one };
    const scale = beds ? pax / beds : 1;
    const hotels = accounts.stays.reduce((sum, stay) => {
      const cost = stayCostOf(stay, mix);
      return sum + (cost.fromProforma || cost.fromLines ? cost.total * scale : cost.total);
    }, 0);
    let buses = 0;
    const services = accounts.costs.reduce((sum, cost) => {
      if (cost.kind === "flight") return sum;
      const seats = cost.kind === "transport" ? seatsIn(cost) : 0;
      if (!seats) {
        const total = costTotalOf(cost, pax);
        return sum + (proformaOf(cost) && cost.pax === null ? total * scale : total);
      }
      // The budget as it is, plus one for each group of seats beyond today.
      const now = Math.max(1, cost.pax ?? 1);
      const many = Math.max(
        1,
        now + Math.ceil(pax / seats) - Math.ceil((beds || seats * now) / seats),
      );
      buses += many;
      return sum + (costTotalOf(cost, beds) / now) * many;
    }, 0);
    const expense = hotels + services;
    const people = Math.max(0, pax - courtesy);
    // Held seats pay the normal price once confirmed, but have not paid yet.
    // What stayed from who gave up is there whoever comes.
    const revenue = kept + (same ? expected : each * Math.max(0, people - held) + heldValue);
    return {
      pax,
      buses,
      expense,
      revenue,
      result: revenue - expense,
      each: pax ? expense / pax : 0,
    };
  };
  let even: number | null = null;
  for (let pax = courtesy + 1; pax <= 300 && even === null; pax++)
    if (at(pax).result >= 0) even = pax;
  return { at, even, each };
}
