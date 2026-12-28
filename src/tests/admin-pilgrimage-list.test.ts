import { describe, expect, it } from "vitest";
import type { AdminPilgrimage } from "../lib/admin-pilgrimages";
import {
  countdown,
  dates,
  groupTrips,
  seats,
  shortTitle,
} from "../components/admin/pilgrimages/list";

const trip = (more: Partial<AdminPilgrimage>) =>
  ({
    id: "a",
    title: "Peregrinação a Itália e Medjugorje -  Abril 2027",
    slug: "italia",
    start_date: "2027-04-05T00:00:00+00:00",
    end_date: "2027-04-17T00:00:00+00:00",
    status: "open",
    total_vacancies: 82,
    current_vacancies: 2,
    ...more,
  }) as AdminPilgrimage;

describe("pilgrimage list", () => {
  it("shortens the titles without losing what tells them apart", () => {
    const names: [string, string][] = [
      ["Peregrinação a Itália e Medjugorje -  Abril 2027", "Itália e Medjugorje"],
      [
        "Peregrinação a Garabandal - Caminho Mariano - Outubro 2027",
        "Garabandal, Caminho Mariano",
      ],
      [
        "Peregrinação a Garabandal +conferência Mariana - Maio de 2026",
        "Garabandal, conferência Mariana",
      ],
      [
        "Peregrinação a Itália e Medjugorje - Abril 2027 (Cópia)",
        "Itália e Medjugorje (Cópia)",
      ],
      ["Lourdes", "Lourdes"],
      ["Maio 2026", "Maio 2026"],
    ];
    for (const [title, short] of names) expect(shortTitle(title)).toBe(short);
  });
  it("writes the dates once each", () => {
    expect(dates(trip({}))).toBe("5 a 17 de abril de 2027");
    expect(dates(trip({ end_date: "2027-05-02" }))).toBe(
      "5 de abril a 2 de maio de 2027",
    );
    expect(dates(trip({ start_date: "", end_date: "" }))).toBe(
      "Datas por definir",
    );
  });
  it("counts the days until it leaves", () => {
    expect(countdown(trip({}), "2026-12-28")).toBe("Faltam 98 dias");
    expect(countdown(trip({}), "2027-04-04")).toBe("Parte amanhã");
    expect(countdown(trip({}), "2027-04-05")).toBe("Parte hoje");
    expect(countdown(trip({}), "2027-04-10")).toBe("A decorrer");
  });
  it("keeps a trip among the next ones until its last day is over", () => {
    const items = [
      trip({ id: "test", title: "[TESTE PRIVADO FACT.pt] Peregrinação" }),
      trip({ id: "later", start_date: "2027-10-11", end_date: "2027-10-24" }),
      trip({ id: "now" }),
      trip({ id: "past", start_date: "2026-05-01", end_date: "2026-05-04" }),
    ];
    const ids = (day: string, query = "") =>
      Object.values(groupTrips(items, day, query)).map((g) =>
        g.map((t) => t.id),
      );
    expect(ids("2027-04-17")).toEqual([["now", "later"], ["past"], ["test"]]);
    expect(ids("2027-04-18")).toEqual([["later"], ["now", "past"], ["test"]]);
    expect(ids("2027-04-17", "italia outubro")).toEqual([[], [], []]);
    expect(ids("2027-04-17", "MAIO")).toEqual([[], ["past"], []]);
  });
  it("uses the same free seats as the public page", () => {
    expect(seats(trip({ effective_vacancies: 2, pending_pax: 3 }))).toEqual({
      total: 82,
      free: 2,
      pending: 3,
      taken: 80,
    });
    expect(seats(trip({ total_vacancies: 0 })).taken).toBe(0);
  });
});
