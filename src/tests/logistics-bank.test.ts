import { describe, expect, it } from "vitest";
import { matchPayments, monthsIn, saidOf, type BankOut } from "../lib/logistics/bank-match";
import { costTotalOf, stayCostOf, type CostRow, type HotelStayRow, type StayAgreement } from "../lib/logistics-accounts";

const out = (id: string, amount: number, date: string, values: Partial<BankOut> = {}): BankOut => ({
  id, amount, date, who: null, note: null, files: [], raw: "ORD.PAG. SEPA 7425312148994 7425312148994", ...values,
});
const cost = (key: string, text: string, left = 10000) => ({ key, text, left });
const ITALY = { title: "Peregrinação a Itália e Medjugorje - Abril 2027", start: "2027-04-05" };
const NOVEMBER = { title: "Caminho Mariano - Novembro 2026", start: "2026-11-20" };
const COSTS = [
  cost("roma", "iH Hotels Roma Z3 Roma", 30000),
  cost("perugia", "La Meridiana Bleisure Hotel Perugia / Assis"),
  cost("caserta", "Royal Caserta Nápoles / Pompeia", 14000),
  cost("leone", "Hotel Leone Medjugorje"),
  cost("bus", "Autocarro Itália (53 lugares) Transviagens", 16000),
];
const find = (payment: BankOut, others = [NOVEMBER]) => {
  const [{ line, level, reason }] = matchPayments([payment], COSTS, ITALY, others);
  return { line, level, reason };
};

describe("os pagamentos do banco de uma viagem", () => {
  it("lê o mês escrito de várias maneiras", () => {
    expect(monthsIn("CP_hotel_Meridiana_perugia_abr27.pdf")).toEqual(["2027-04"]);
    expect(monthsIn("peregrinação Abril 2027")).toEqual(["2027-04"]);
    expect(monthsIn("autocarro outubro de 26")).toEqual(["2026-10"]);
    expect(monthsIn("março 2027 e março de 2027")).toEqual(["2027-03"]);
    expect(monthsIn("fatura 2027 do hotel")).toEqual([]);
  });

  it("reconhece o hotel pela nota ou pelo nome do ficheiro", () => {
    expect(find(out("1", 3000, "2026-10-02", { note: "Excel: Despesa - peregrinação italia - hotel Leone" }))).toMatchObject({ line: "leone", level: "sure" });
    expect(find(out("2", 7240, "2026-10-06", { note: "1º pagamento hotel Napoles - peregrinação Abril 2027" }))).toMatchObject({ line: "caserta", level: "sure" });
    expect(find(out("3", 3900, "2026-11-05", { files: ["CP_hotel_Meridiana_perugia_abr27.pdf"] }))).toMatchObject({ line: "perugia", level: "sure" });
    expect(find(out("4", 6604.8, "2026-12-10", { files: ["CP_Hotel_romez3.pdf"] }))).toMatchObject({ line: "roma", level: "sure" });
  });

  it("explica porque associou, com as palavras do próprio pagamento", () => {
    const [meridiana] = matchPayments([out("3", 3900, "2026-11-05", { files: ["CP_hotel_Meridiana_perugia_abr27.pdf"] })], COSTS, ITALY, []);
    expect(meridiana.why).toEqual(["O comprovativo diz «Meridiana» e «perugia»", "Diz abril 2027, o mês desta viagem"]);
    const [roma] = matchPayments([out("4", 6604.8, "2026-12-10", { files: ["CP_Hotel_romez3.pdf"] })], COSTS, ITALY, []);
    expect(roma.why).toEqual(["O comprovativo diz «romez3»"]);
    const [leone] = matchPayments([out("1", 3000, "2026-10-02", { note: "Excel: Despesa - peregrinação italia - hotel Leone" })], COSTS, ITALY, []);
    expect(leone.why).toEqual(["A nota diz «Leone»", "Fala de «italia», o destino desta viagem"]);
  });

  it("mostra os outros custos do mesmo fornecedor", () => {
    const two = [cost("split", "Split Transviagens", 1340), cost("bus", "Autocarro Itália Transviagens", 16000)];
    expect(matchPayments([out("c", 5700, "2027-01-02", { who: "Transviagens" })], two, ITALY, [])[0]).toMatchObject({ line: "bus", also: ["split"] });
  });

  it("não sugere o que diz ser de outra viagem", () => {
    expect(find(out("5", 13500, "2026-10-06", { who: "Transviagens", note: "autocarro peregrinação outubro 2026" })))
      .toEqual({ line: null, level: "none", reason: "Diz outubro 2026" });
  });

  it("pede para rever quando só tem o fornecedor e há outra viagem perto", () => {
    expect(find(out("6", 5700, "2026-11-18", { who: "Transviagens" })))
      .toEqual({ line: "bus", level: "check", reason: "Pode ser da viagem de novembro 2026" });
    expect(find(out("6", 5700, "2027-02-18", { who: "Transviagens" })).level).toBe("sure");
  });

  it("mostra o que é da viagem mas ainda não tem custo", () => {
    expect(find(out("7", 1728, "2026-09-24", { who: "Omnitur", note: "pagamento aereo peregrinação Italia" })))
      .toEqual({ line: null, level: "check", reason: "Ainda não está nos custos" });
  });

  it("uma palavra que serve para qualquer viagem não chega", () => {
    const flight = [cost("voo", "Pagamento aereo peregrinação Italia Omnitur", 0)];
    expect(matchPayments([out("8", 990, "2026-09-01", { note: "Excel: Despesa - pagamento aéreo Sacerdote peregrinação" })], flight, ITALY, [])[0])
      .toMatchObject({ line: null, level: "none" });
  });

  it("nunca dá como certo um valor acima do que falta pagar", () => {
    expect(matchPayments([out("9", 3000, "2026-10-02", { note: "hotel Leone" })], [cost("leone", "Hotel Leone", 500)], ITALY, [])[0])
      .toMatchObject({ line: "leone", level: "check", reason: "Veja se o valor está certo" });
  });

  it("deixa o resto para escolher à mão, com os certos primeiro", () => {
    const all = matchPayments(
      [out("a", 48, "2026-12-20", { raw: "COMPRA GALP" }), out("b", 3000, "2026-10-02", { note: "hotel Leone" })],
      COSTS, ITALY, [],
    );
    expect(all.map(({ payment, level }) => [payment.id, level])).toEqual([["b", "sure"], ["a", "none"]]);
  });

  it("com dois custos do mesmo fornecedor escolhe o que ainda tem lugar", () => {
    const two = [cost("cheio", "Transviagens Split", 100), cost("livre", "Transviagens Roma", 9000)];
    expect(matchPayments([out("c", 500, "2027-01-02", { who: "Transviagens" })], two, ITALY, [])[0].line).toBe("livre");
  });

  it("diz o que foi escrito, sem o que é igual em todos", () => {
    expect(saidOf(out("1", 1, "2026-10-02", { note: "Excel: Despesa - peregrinação italia - hotel Leone" }))).toBe("Peregrinação italia - hotel Leone");
    expect(saidOf(out("3", 1, "2026-10-02", { files: ["CP_hotel_Meridiana_perugia_abr27.pdf"] }))).toBe("Hotel Meridiana perugia abr27");
    expect(saidOf(out("4", 1, "2026-10-02"))).toBe("ORD.PAG. SEPA");
  });
});

describe("o custo sem proforma", () => {
  const paid = { id: "a", supplier: "Leone", total: 3000, hasProforma: false, hasFinalInvoice: false } as StayAgreement;
  const row = {
    checkIn: "2027-04-14", checkOut: "2027-04-17", sharedPricePerNight: 50, singleSupplementPerNight: 0,
    paxShared: 10, paxSingle: 0, cityTaxPerPersonNight: 0, freePerN: 0, paidAmount: 3000, lines: [], installments: [],
  } as unknown as HotelStayRow;
  const mix = { shared: 10, single: 0 };

  it("continua a ser o da nossa conta até haver proforma", () => {
    expect(stayCostOf({ ...row, agreement: { ...paid, estimated: true } }, mix).total).toBe(1500);
    expect(stayCostOf({ ...row, agreement: paid }, mix).total).toBe(3000);
    const meal = { unitPrice: 30, pax: 10, discount: 0, agreement: { ...paid, estimated: true } } as CostRow;
    expect(costTotalOf(meal, 10)).toBe(300);
    expect(costTotalOf({ ...meal, agreement: paid }, 10)).toBe(3000);
  });
});
