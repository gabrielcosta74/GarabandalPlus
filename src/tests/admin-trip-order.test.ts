import { describe, expect, it } from "vitest";
import {
  describe as describeBooking,
  type AdminBooking,
  type Entry,
} from "../components/admin/trip/model";
import {
  already,
  arrange,
  choices,
  fits,
  isNew,
  nameless,
  madeWhen,
  ORDERS,
  readView,
  seatUse,
  START,
  tabAddress,
  team,
} from "../components/admin/trip/order";

const now = new Date("2026-12-28T12:00:00Z");
const today = "2026-12-28";
const trip = { start_date: "2027-04-05T00:00:00Z", end_date: "2027-04-17T00:00:00Z" };
const person = (full_name: string, more = {}) => ({
  id: full_name,
  full_name,
  room_type: "double",
  country: "BR",
  ...more,
});
const entry = (name: string, created_at: string, more: Partial<AdminBooking> = {}): Entry => {
  const paid = Number(more.paid_amount ?? 500);
  return describeBooking(
    {
      id: name,
      status: "confirmed",
      created_at,
      total_amount: 1000,
      paid_amount: paid,
      payment_plan: [
        { date: "2027-01-10T15:00:00Z", amount: 250 },
        { date: "2027-02-10T15:00:00Z", amount: 250 },
      ],
      pilgrims: [person(name)],
      payments: paid
        ? [{ id: `${name}-p`, amount: paid, status: "verified", method: "transfer", created_at }]
        : [],
      pilgrimage: { deposit_value: 500 },
      ...more,
    },
    trip,
    now,
  );
};
const outline = (entries: Entry[], order: Parameters<typeof arrange>[1]) =>
  arrange(entries, order, today).map(({ title, items }) => [title, ...items.map((e) => e.id)]);

describe("order of the bookings", () => {
  const a = entry("Ana", "2026-12-28T09:30:00Z");
  const b = entry("Bento", "2026-12-22T10:00:00Z", { paid_amount: 750 });
  const c = entry("Carla", "2026-12-10T10:00:00Z", { paid_amount: 1000 });
  const d = entry("Duarte", "2026-07-25T10:00:00Z", {
    payment_plan: [{ date: "2026-12-01T15:00:00Z", amount: 500 }],
  });
  const e = entry("Eva", "2025-12-25T10:00:00Z", { total_amount: 2000 });
  const gone = entry("Zita", "2026-12-28T11:00:00Z", { status: "cancelled" });
  const all = [e, gone, c, a, d, b];

  it("puts the newest first, by the time they were made", () => {
    expect(outline(all, "recentes")).toEqual([
      ["Hoje", "Ana"],
      ["Últimos 7 dias", "Bento"],
      ["Antes, este mês", "Carla"],
      ["Julho", "Duarte"],
      ["Dezembro de 2025", "Eva"],
      ["Canceladas", "Zita"],
    ]);
  });
  it("counts days in Lisbon, so a booking after midnight there is of that day", () => {
    const summer = entry("Noite", "2026-08-01T23:30:00Z");
    expect(madeWhen(summer, "2026-08-02")).toBe("Hoje às 00:30");
    expect(madeWhen(summer, "2026-08-03")).toBe("Ontem");
    expect(madeWhen(e, today)).toBe("25 de dezembro de 2025");
  });
  it("is new for seven days", () => {
    expect(isNew(b, today)).toBe(true);
    expect(isNew(entry("x", "2026-12-21T10:00:00Z"), today)).toBe(false);
  });
  it("orders by the next payment, late ones first", () => {
    expect(outline(all, "pagamento").map((group) => group.slice(0, 2))).toEqual([
      ["Em atraso", "Duarte"],
      ["Janeiro de 2027", "Ana"],
      ["Fevereiro de 2027", "Bento"],
      ["Tudo pago", "Carla"],
      ["Canceladas", "Zita"],
    ]);
  });
  it("orders by what is owed", () => {
    expect(outline(all, "divida")).toEqual([
      ["Por pagar", "Eva", "Ana", "Duarte", "Bento"],
      ["Tudo pago", "Carla"],
      ["Canceladas", "Zita"],
    ]);
  });
  it("keeps the old order by what needs the admin", () => {
    expect(outline(all, "tratar").map(([title]) => title)).toEqual([
      "A tratar",
      "Em dia",
      "Tudo pago",
      "Canceladas",
    ]);
  });
  it("never loses or repeats a booking, whatever the order", () => {
    for (const { key } of ORDERS)
      expect(arrange(all, key, today).flatMap((g) => g.items.map((x) => x.id)).sort()).toEqual(
        all.map((x) => x.id).sort(),
      );
  });
});

describe("filters by room and country", () => {
  const pair = entry("Par", "2026-12-01T10:00:00Z", {
    pilgrims: [
      person("Um", { room_type: "single", country: "Brasil" }),
      person("Dois", { country: "United States" }),
    ],
  });
  const one = entry("Só", "2026-12-01T10:00:00Z", { pilgrims: [person("Três", { country: "US" })] });

  it("joins the ways people write the same country", () => {
    expect(choices([pair, one]).countries).toEqual([
      { key: "US", label: "Estados Unidos", count: 2 },
      { key: "BR", label: "Brasil", count: 1 },
    ]);
    expect(choices([pair, one]).rooms[0]).toEqual({ key: "double", label: "Duplo", count: 2 });
  });
  it("asks for both in the same person", () => {
    expect(fits(pair, { room: "single", country: "BR" })).toBe(true);
    expect(fits(pair, { room: "single", country: "US" })).toBe(false);
    expect(fits(pair, { room: "", country: "" })).toBe(true);
  });
});

describe("the list in the address", () => {
  it("comes back as it was left", () => {
    const view = { filter: "due:2027-02", order: "nome", room: "single", country: "BR" } as const;
    expect(readView(new URLSearchParams(tabAddress("bookings", view)))).toEqual(view);
  });
  it("stays short when nothing was changed", () => {
    expect(tabAddress("bookings", START)).toBe("?tab=bookings");
    expect(tabAddress("site", START, "viagem")).toBe("?tab=site&parte=viagem");
  });
  it("ignores what it does not know", () => {
    expect(readView(new URLSearchParams("estado=due:9999-99&ordem=x"))).toEqual(START);
  });
});

describe("who has each seat", () => {
  const list = [
    entry("a", "2026-12-01T10:00:00Z", { pilgrims: [person("1"), person("2")], paid_amount: 1000 }),
    entry("b", "2026-12-01T10:00:00Z", { status: "cancelled" }),
    entry("c", "2026-12-27T10:00:00Z", { paid_amount: 0 }),
  ];
  const guest = (name: string) =>
    ({ id: name, name, kind: "courtesy", role: null, room: null, until: null }) as const;
  const names = [guest("Padre"), guest("Rui"), guest("Motorista")];

  it("adds registered people and the ones without a booking", () => {
    expect(seatUse({ total: 6, taken: 6 }, list, { people: names, counted: 3 })).toEqual({
      total: 6, registered: 3, unpaid: 1, outside: 3, unnamed: 0, uncounted: 0, free: 0,
    });
  });
  it("counts a name the site has not discounted yet, and says so", () => {
    expect(seatUse({ total: 6, taken: 4 }, list, { people: names, counted: 1 })).toMatchObject({
      outside: 3, uncounted: 2, free: 0,
    });
  });
  it("shows seats with no name and people over the limit", () => {
    expect(seatUse({ total: 7, taken: 7 }, list, { people: names, counted: 5 })).toMatchObject({
      outside: 5, unnamed: 2, free: -1,
    });
  });
  it("uses what is taken while the names are not here", () => {
    expect(seatUse({ total: 10, taken: 4 }, list)).toMatchObject({ registered: 3, outside: 1, unnamed: 0, free: 6 });
  });
});

describe("the same person twice", () => {
  const rui = entry("Rui Manuel Costa", "2026-12-01T10:00:00Z");
  const gone = entry("Eva Pinto", "2026-12-01T10:00:00Z", { status: "cancelled" });
  const guests = {
    counted: 1,
    people: [{ id: "1", kind: "courtesy" as const, name: "Pe. João Mota", role: null, room: null, until: null }],
  };
  const find = (name: string) => already(name, [rui, gone], guests);
  it("finds who already has a booking, even with part of the name and no accents", () => {
    expect(find("rui costa")).toEqual({ name: "Rui Manuel Costa", registered: true });
  });
  it("finds who is already going without one, whatever the title", () => {
    expect(find("Padre Joao Mota")).toEqual({ name: "Pe. João Mota", registered: false });
  });
  it("says nothing about one word, someone else or a cancelled booking", () => {
    expect([find("Rui"), find("Padre João"), find("Rui Pinto"), find("Eva Pinto"), find("")]).toEqual([null, null, null, null, null]);
  });
});

describe("the team among the travellers", () => {
  const guest = (name: string, role: string | null, kind: "courtesy" | "held" = "courtesy") =>
    ({ id: name, kind, name, role, room: "single", until: null });
  it("puts the priest first, then who organises, guides and drives, and the rest at the end", () => {
    const list = [guest("Ana", null), guest("Motorista", "Motorista"), guest("Zé", "Guia"), guest("Rui Costa", "Organização"), guest("Pe. João Mota", "Capelão")];
    expect(team(list)).toEqual([
      { title: "Equipa", items: [list[4], list[3], list[2], list[1], list[0]] },
    ]);
  });
  it("keeps apart the seats being held for someone who will pay", () => {
    const list = [guest("Roberta", null, "held"), guest("Padre Paulo", null)];
    expect(team(list).map(({ title, items }) => [title, items[0].name])).toEqual([
      ["Equipa", "Padre Paulo"],
      ["Lugares guardados", "Roberta"],
    ]);
    expect(team([])).toEqual([]);
  });
  it("knows when only the role was written", () => {
    expect([nameless(guest("motorista", "Motorista")), nameless(guest("Rui", "Motorista")), nameless(guest("Rui", null))]).toEqual([true, false, false]);
  });
});
