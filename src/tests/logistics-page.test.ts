import { describe, expect, it } from "vitest";
import { groupRemoved, keptOf, tracesOf } from "../lib/logistics/withdrawals";
import {
  day,
  linesOf,
  paymentsOf,
  quoteTotal,
  quotesFor,
  range,
  simulator,
  stagesOf,
  todosOf,
  weekday,
} from "../components/admin/logistics/model";
import { roomPlan, roomingList, wishes } from "../components/admin/logistics/rooms";
import { calendar, certainty, deadlinesOf, missingOf, unitsOf } from "../components/admin/logistics/widgets";
import { getPilgrimageAccounts } from "../lib/logistics-accounts";
import type {
  CostRow,
  HotelStayRow,
  LogisticsAccounts,
  LogisticsPerson,
  QuoteRow,
} from "../lib/logistics-accounts";

const TODAY = "2026-12-28";
const stay = (values: Partial<HotelStayRow>): HotelStayRow => ({
  id: "h1", hotel: "Hotel", city: "Roma", checkIn: "2027-04-05", checkOut: "2027-04-08",
  board: "Meia pensão", status: "idea", sharedPricePerNight: 100, singleSupplementPerNight: 40,
  paxShared: null, paxSingle: null, cityTaxPerPersonNight: 0, freePerN: 0, paidAmount: 0,
  dueDate: null, notes: null, agreement: null, lines: [], installments: [], contactName: null,
  contactEmail: null, contactPhone: null, optionUntil: null, roomingListDue: null, ...values,
});
const cost = (values: Partial<CostRow>): CostRow => ({
  id: "c1", kind: "restaurant", supplier: "", location: "Assis", date: "2027-04-06", unitPrice: 30,
  pax: null, discount: 0, status: "idea", paidAmount: 0, dueDate: null, notes: null, ...values,
});
const person = (id: string, values: Partial<LogisticsPerson> = {}) =>
  ({
    id, bookingId: `b-${id}`, name: `Pessoa ${id}`, email: null, country: null, roomType: "double",
    kind: "pilgrim", totalAmount: 2350, paidAmount: 0, pendingAmount: 0, bookingStatus: "confirmed",
    dietary: null, notes: null, sex: null, roommate: null, ...values,
  }) as LogisticsPerson;
const room = (id: string, memberIds: string[], values = {}) => ({
  id, label: "", roomType: "twin", capacity: 2, notes: null, displayOrder: 0, memberIds, ...values,
});
const trip = (values: Partial<LogisticsAccounts> = {}) =>
  ({
    pilgrimage: {
      id: "x", title: "Itália", status: "open", totalVacancies: 50, currentVacancies: 0,
      basePrice: 1850, depositValue: 500, singleSupplement: 0,
      startDate: "2027-04-05", endDate: "2027-04-10",
    },
    people: [],
    revenue: {
      bookings: 0, paying: 40, courtesy: 0, held: 0, beds: 40, expected: 94000, received: 0,
      outstanding: 94000, awaitingValidation: 0, settled: 0, nothingPaid: 0, avgTicket: 0, heldValue: 0,
    },
    roomMix: { shared: 30, single: 10, byType: {} },
    stays: [], costs: [], quotes: [], rooms: [], notes: {},
    ...values,
  }) as unknown as LogisticsAccounts;

describe("as datas da logística", () => {
  it("escreve o mês por letras", () => {
    expect(day("2027-04-05")).toBe("5 abr");
    expect(weekday("2027-04-09")).toBe("sex, 9 abr");
    expect(range("2027-04-05", "2027-04-08")).toBe("5 a 8 abr");
    expect(range("2027-03-30", "2027-04-02")).toBe("30 mar a 2 abr");
  });
});

describe("as contas vindas da base de dados", () => {
  it("dá as datas da viagem sem horas, como as contas de dias precisam", async () => {
    const row = {
      id: "x", title: "Itália", status: "open", base_price: 1850, deposit_value: 500,
      start_date: "2027-04-05T00:00:00+00:00", end_date: "2027-04-17T00:00:00+00:00",
    };
    const from = (table: string) => {
      const answer = { data: table === "pilgrimages" ? row : [], error: null };
      const query: unknown = new Proxy(
        {},
        { get: (_, key) => (key === "then" ? (ok: (value: unknown) => void) => ok(answer) : () => query) },
      );
      return query;
    };
    const accounts = await getPilgrimageAccounts({ from } as never, "x");
    expect(accounts!.pilgrimage).toMatchObject({ startDate: "2027-04-05", endDate: "2027-04-17" });
  });
});

describe("a viagem dia a dia", () => {
  const nights = [
    stay({ id: "a", checkIn: "2027-04-05", checkOut: "2027-04-06", paidAmount: 100 }),
    stay({ id: "b", checkIn: "2027-04-06", checkOut: "2027-04-07" }),
    stay({ id: "c", hotel: "Outro", city: "Assis", checkIn: "2027-04-08", checkOut: "2027-04-10" }),
  ];
  it("junta noites seguidas no mesmo hotel numa só linha", () => {
    const lines = linesOf(trip({ stays: nights }), TODAY);
    expect(lines).toHaveLength(2);
    expect(lines[0]).toMatchObject({ nights: 2, from: "2027-04-05", to: "2027-04-07", paid: 100 });
    expect(lines[0].total).toBe(2 * (30 * 100 + 10 * 140));
  });
  it("mostra a noite sem hotel no lugar certo", () => {
    const lines = linesOf(trip({ stays: nights, costs: [cost({ date: null }), cost({ id: "c2" })] }), TODAY);
    const stages = stagesOf(lines, { start: "2027-04-05", end: "2027-04-10" });
    expect(stages.map((s) => s.title)).toEqual(["Toda a viagem", "Roma", "Sem hotel", "Assis"]);
    expect(stages[2]).toMatchObject({ gap: true, from: "2027-04-07", to: "2027-04-08", nights: 1 });
    expect(stages[1].lines).toHaveLength(2);
  });
  it("deixa o voo fora das contas", () => {
    const [line] = linesOf(trip({ costs: [cost({ kind: "flight", unitPrice: 900 })] }), TODAY);
    expect(line.outside).toBe(true);
    expect(paymentsOf([line])).toMatchObject({ dated: [], undated: [], withoutDate: 0 });
  });
  it("separa o que tem data do que não tem", () => {
    const lines = linesOf(
      trip({
        stays: [
          stay({
            installments: [{ id: "i", label: "Sinal", dueDate: "2026-12-20", amount: 1000 }] as HotelStayRow["installments"],
          }),
        ],
      }),
      TODAY,
    );
    const { dated, withoutDate } = paymentsOf(lines);
    expect(dated).toHaveLength(1);
    expect(dated[0].daysLeft).toBe(-8);
    expect(withoutDate).toBe(13200 - 1000);
  });
});

describe("o que está por tratar", () => {
  it("avisa quando o autocarro não chega para todos", () => {
    const accounts = trip({
      costs: [cost({ kind: "transport", location: "Autocarro (30 lugares)", pax: 1, date: null, unitPrice: 5000 })],
    });
    const titles = todosOf(accounts, linesOf(accounts, TODAY), TODAY).map((t) => t.title);
    expect(titles).toContain("Faltam 10 lugares no autocarro");
  });
  it("não parte sem inscritos nem custos", () => {
    const empty = trip({
      revenue: { ...trip().revenue, paying: 0, beds: 0, expected: 0 },
      roomMix: { shared: 0, single: 0, byType: {} },
    });
    expect(() => todosOf(empty, [], TODAY)).not.toThrow();
    const result = simulator(empty).at(20);
    expect(Object.values(result).every(Number.isFinite)).toBe(true);
    expect(result.revenue).toBe(20 * 2350);
  });
});

describe("propostas e simulador", () => {
  const quote = { id: "q", city: "Perugia", hotel: "Novo", board: "", sharedPricePerPerson: 80, singlePricePerPerson: 110, cityTax: 2, freePerN: null, status: "shortlist", notes: null } as QuoteRow;
  it("encontra a proposta da cidade", () => {
    expect(quotesFor([quote], "Perugia / Assis")).toHaveLength(1);
    expect(quotesFor([quote], "Roma")).toHaveLength(0);
  });
  it("faz a conta da proposta para as mesmas noites", () => {
    expect(quoteTotal(quote, [stay({})], { shared: 30, single: 10 })).toBe(3 * (30 * 80 + 10 * 110 + 40 * 2));
  });
  it("com as pessoas de hoje dá o mesmo que as contas, e com mais junta autocarros", () => {
    const accounts = trip({
      stays: [stay({})],
      costs: [cost({ kind: "transport", location: "Autocarro (50 lugares)", pax: 1, unitPrice: 5000 })],
    });
    const sim = simulator(accounts);
    expect(sim.at(40)).toMatchObject({ buses: 1, revenue: 94000, expense: 13200 + 5000 });
    expect(sim.at(60).buses).toBe(2);
    expect(sim.at(60).expense).toBe(13200 * 1.5 + 10000);
  });
});

describe("os quartos", () => {
  const people = [
    person("1", { name: "MARIA DA GRAÇA SILVA", sex: "F", roommate: "Ana Rocha" }),
    person("2", { name: "Ana Maria Rocha", sex: "F", dietary: "Sem glúten" }),
    person("3", { name: "Rui Costa", sex: "M" }),
    person("4", { name: "=Fórmula Pinto", sex: "F", roomType: "single" }),
  ];
  it("conta camas, quem falta e dá nomes diferentes", () => {
    const plan = roomPlan({ people, rooms: [room("a", ["1", "2"]), room("b", ["3"])] as LogisticsAccounts["rooms"] });
    expect(plan.rooms.map((r) => r.name)).toEqual(["Duplo com duas camas 1", "Duplo com duas camas 2"]);
    expect(plan).toMatchObject({ freeBeds: 1, problems: 0 });
    expect(plan.waiting.map((g) => g.id)).toEqual(["4"]);
  });
  it("avisa de quem não se conhece e de quem pediu outro quarto", () => {
    const of = (ids: string[], who = people) =>
      roomPlan({ people: who, rooms: [room("a", ids)] as LogisticsAccounts["rooms"] }).rooms[0].problem;
    expect(of(["2", "3"])).toBe("Homem e mulher de inscrições diferentes");
    expect(of(["2", "4"])).toBe("=Fórmula pediu individual");
    expect(of(["1", "2", "3"])).toBe("Uma pessoa a mais");
    const couple = people.map((p) => ({ ...p, bookingId: "mesma" }));
    expect(of(["2", "3"], couple)).toBeNull();
  });
  it("reconhece a pessoa pedida mesmo com o nome incompleto", () => {
    const { guests } = roomPlan({ people, rooms: [] });
    expect(wishes(guests[0], guests).map((g) => g.id)).toEqual(["2"]);
    expect(wishes(guests[1], guests)).toEqual([]);
  });
  it("só põe alergias na lista quando pedido e não deixa correr fórmulas", () => {
    const plan = roomPlan({
      people,
      rooms: [room("a", ["1", "2"]), room("b", ["4"], { roomType: "single", capacity: 1 }), room("c", [])] as LogisticsAccounts["rooms"],
    });
    const plain = roomingList(plan, { english: true, food: false });
    expect(plain).toMatchObject({ rooms: 2, people: 3 });
    expect(plain.text + plain.csv).not.toContain("glúten");
    expect(plain.csv).toContain(`"'=Fórmula Pinto"`);
    expect(roomingList(plan, { english: false, food: true }).text).toContain("Ana Maria Rocha (Sem glúten)");
  });
});

describe("trip widgets", () => {
  const at = (values: Partial<LogisticsAccounts>) => {
    const accounts = trip({ pricing: true, ...values });
    const lines = linesOf(accounts, TODAY);
    return { accounts, lines, units: unitsOf(lines, accounts.roomMix) };
  };

  it("tells prices given by the supplier from our own guesses", () => {
    const { units } = at({
      costs: [
        cost({ id: "a", status: "confirmed", unitPrice: 10 }),
        cost({ id: "b", unitPrice: 10 }),
        // What was said by hand wins over the state of the booking.
        cost({ id: "c", status: "confirmed", unitPrice: 10, priceSource: "estimate" }),
        cost({ id: "d", unitPrice: 0 }),
        cost({ id: "e", kind: "flight", unitPrice: 900 }),
      ],
    });
    expect(units.map(({ source }) => source)).toEqual(["supplier", "estimate", "estimate", "none"]);
    expect(certainty(units)).toMatchObject({ supplier: 400, estimate: 800, missing: 1, share: 33 });
  });

  it("offers a way out of the missing seats and of the forgotten tax", () => {
    const { accounts, lines } = at({
      stays: [stay({})],
      costs: [cost({ id: "bus", kind: "transport", location: "Autocarro (30 lugares)", unitPrice: 1000, pax: 1 })],
      quotes: [{ id: "q", city: "Roma", hotel: "Hotel", board: "", sharedPricePerPerson: 100, singlePricePerPerson: 140, cityTax: 2, freePerN: null, status: "chosen", notes: null }],
    });
    const fixes = todosOf(accounts, lines, TODAY).flatMap((todo) => todo.fixes ?? []);
    expect(fixes.map(({ change }) => change)).toEqual([1000, 240, 0]);
    expect(fixes[0].writes[0]).toMatchObject({ table: "costs", id: "bus", values: { pax: 2 }, before: { pax: 1 } });
    expect(fixes[2].writes[0].values).toEqual({ includes: ["tax"] });
  });

  it("does not offer what the database cannot keep yet, nor changes a proforma", () => {
    const agreement = { id: "g", supplier: "X", total: 900, hasProforma: true, hasFinalInvoice: false };
    const { accounts, lines } = at({
      pricing: false,
      costs: [cost({ kind: "transport", location: "Autocarro (30 lugares)", pax: 1, agreement })],
    });
    expect(todosOf(accounts, lines, TODAY).some((todo) => todo.fixes)).toBe(false);
  });

  it("warns when a tax already in the price is added again", () => {
    const { accounts, lines } = at({ stays: [stay({ includes: ["tax"], cityTaxPerPersonNight: 1.5 })] });
    const todo = todosOf(accounts, lines, TODAY).find(({ key }) => key.startsWith("twice"));
    expect(todo?.fixes?.[0].change).toBe(-180);
  });

  it("puts the days, the hotels and the empty nights side by side", () => {
    const { accounts, lines } = at({ stays: [stay({})], costs: [cost({})] });
    const { days, bands } = calendar(accounts, lines);
    expect(days).toHaveLength(6);
    expect(days[1]).toMatchObject({ date: "2027-04-06", town: "Roma" });
    expect(days[1].items).toHaveLength(1);
    expect(bands.map(({ title, from, to }) => [title, from, to])).toEqual([["Roma", 0, 3], ["Sem hotel", 3, 5]]);
  });

  it("only asks for the usual costs that are not there", () => {
    const { accounts } = at({ costs: [cost({ kind: "other", location: "Guia local" }), cost({ kind: "museum" })] });
    expect(missingOf(accounts).map(({ key }) => key)).toEqual(["insurance", "tips", "material"]);
  });

  it("lists the deadlines in order, leaving out what is paid", () => {
    const { accounts, lines } = at({
      stays: [stay({ roomingListDue: "2027-03-01", optionUntil: "2027-01-10" })],
      costs: [
        cost({ id: "a", dueDate: "2027-02-01" }),
        cost({ id: "b", dueDate: "2027-01-05", paidAmount: 1200 }),
      ],
    });
    expect(deadlinesOf(accounts, lines, TODAY).map(({ date }) => date)).toEqual(["2027-01-10", "2027-02-01", "2027-03-01"]);
  });
});

describe("quem desistiu", () => {
  const doc = (source_id: string, booking_id: string | undefined, amount: number, on: string, extra = {}) => ({
    source_id, factpt_number: `FR ${source_id}`, payment_confirmed_at: `${on}T10:00:00Z`, customer: "Ana",
    source_snapshot: { booking_id, user_id: "u", amount }, ...extra,
  });
  it("soma o que ficou, sem contar o devolvido", () => {
    expect(keptOf([{ paid: 500, refunded: 0 }, { paid: 911.13, refunded: 500 }, { paid: 200, refunded: 200 }])).toBe(911.13);
    expect(keptOf(null)).toBe(0);
  });
  it("junta os pagamentos da reserva eliminada e deixa de fora as que existem", () => {
    const found = groupRemoved(
      [doc("1", "a", 500, "2026-08-03"), doc("2", "a", 205.53, "2026-08-26"), doc("2", "a", 205.53, "2026-08-26"),
        doc("3", "viva", 900, "2026-08-01"), doc("4", undefined, 50, "2026-08-01")],
      new Set(["viva"]),
    );
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ bookingId: "a", name: "Ana", paid: 705.53, first: "2026-08-03", last: "2026-08-26", invoices: ["FR 1", "FR 2"] });
    expect(found[0]).not.toHaveProperty("seen");
  });
  it("sabe a viagem, as pessoas e o que foi pago de uma reserva que já não existe", () => {
    const row = (source_table: string, source_id: string, metadata: object, source_label = "Itália ") => ({ source_table, source_id, source_label, metadata });
    const traces = tracesOf([
      row("pilgrims", "p1", { booking_id: "a" }), row("pilgrims", "p1", { booking_id: "a" }), row("pilgrims", "p2", { booking_id: "a" }),
      row("bookings", "a", { paid_amount: 700 }), row("pilgrims", "p3", { booking_id: "b" }, "Outubro"), row("pilgrims", "p4", {}),
    ]);
    expect(traces.get("a")).toMatchObject({ title: "Itália", paid: 700 });
    expect(traces.get("a")!.people.size).toBe(2);
    expect(traces.get("b")).toMatchObject({ title: "Outubro", paid: 0 });
    expect(traces.size).toBe(2);
  });
  it("o simulador soma-o uma vez, sem mudar o preço por pessoa", () => {
    const plain = trip({ stays: [stay({})] });
    const kept = trip({ stays: [stay({})], revenue: { ...plain.revenue, kept: 1000 } });
    for (const pax of [10, 40, 60])
      expect(simulator(kept).at(pax).revenue - simulator(plain).at(pax).revenue).toBeCloseTo(1000);
  });
});
