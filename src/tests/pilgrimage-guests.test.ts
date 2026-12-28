import { describe, expect, it } from "vitest";
import {
  addGuest,
  changeGuest,
  loadGuests,
  readGuest,
  removeGuest,
  settleGuests,
} from "../lib/pilgrimage-guests";
import { fakeSupabase } from "./fake-supabase";

const trip = "italy";
/** The same sum the database makes: seats, minus those by hand, minus the registered. */
const world = (names: string[], counted: number, registered = 79) => {
  const tables = {
    pilgrimages: [
      { id: trip, total_vacancies: 82, manual_occupied_pax: counted, current_vacancies: 82 - counted - registered },
      { id: "other", total_vacancies: 10, manual_occupied_pax: 0, current_vacancies: 10 },
    ] as Record<string, unknown>[],
    pilgrimage_seats: names.map((full_name, i) => ({
      id: full_name, pilgrimage_id: trip, kind: "courtesy", full_name, display_order: i,
    })) as Record<string, unknown>[],
  };
  const db = fakeSupabase(tables, {
    recalculate_pilgrimage_vacancies: ({ p_pilgrimage_id }) => {
      const row = tables.pilgrimages.find(({ id }) => id === p_pilgrimage_id)!;
      row.current_vacancies = Math.max(0, 82 - Number(row.manual_occupied_pax) - registered);
    },
  });
  return { db, free: () => tables.pilgrimages[0].current_vacancies, seats: tables.pilgrimage_seats };
};
const driver = { name: "Motorista", role: "Motorista", room: "single" };

describe("seats of people without a booking", () => {
  it("takes one seat for each person added, and gives it back", async () => {
    const { db, free } = world(["Padre"], 1);
    expect(free()).toBe(2);
    expect((await addGuest(db, trip, driver)).counted).toBe(2);
    expect(free()).toBe(1);
    expect((await removeGuest(db, trip, "Padre")).counted).toBe(1);
    expect(free()).toBe(2);
  });
  it("counts everyone when the names were ahead of the number", async () => {
    const { db, free } = world(["Padre", "Rui", "Motorista"], 1);
    expect((await settleGuests(db, trip)).counted).toBe(3);
    expect(free()).toBe(0);
    // Doing it again changes nothing.
    expect((await settleGuests(db, trip)).counted).toBe(3);
  });
  it("removes one of three when only one was counted, and the other two count", async () => {
    const { db } = world(["Padre", "Rui", "Motorista"], 1);
    expect((await removeGuest(db, trip, "Rui")).counted).toBe(2);
  });
  it("gives a name to a seat already discounted without taking another", async () => {
    const { db, free } = world([], 2);
    const { people, counted } = await addGuest(db, trip, driver, true);
    expect([people.length, counted, free()]).toEqual([1, 2, 1]);
    await addGuest(db, trip, { ...driver, name: "Outro" }, true);
    // No unnamed seat is left, so this one takes its own.
    expect((await addGuest(db, trip, { ...driver, name: "Mais um" }, true)).counted).toBe(3);
  });
  it("frees unnamed seats one by one and never a named one", async () => {
    const { db } = world(["Padre"], 2);
    expect((await removeGuest(db, trip, null)).counted).toBe(1);
    expect((await removeGuest(db, trip, null)).counted).toBe(1);
  });
  it("does not free a second seat when the person is already gone", async () => {
    const { db } = world(["Padre", "Rui"], 2);
    await removeGuest(db, trip, "Rui");
    expect((await removeGuest(db, trip, "Rui")).counted).toBe(1);
  });
  it("only changes people of this trip, and keeps the seats as they were", async () => {
    const { db, seats } = world(["Padre"], 1);
    const changed = await changeGuest(db, trip, "Padre", { ...driver, name: "Pe. João" });
    expect([changed.people[0].name, changed.counted]).toEqual(["Pe. João", 1]);
    await expect(changeGuest(db, "other", "Padre", driver)).rejects.toThrow("já não está");
    expect(seats[0].full_name).toBe("Pe. João");
    await expect(loadGuests(db, "nope")).rejects.toThrow("já não existe");
  });
  it("asks for a name and cleans what was typed", () => {
    expect(() => readGuest({ name: "  " })).toThrow("Escreva o nome.");
    expect(readGuest({ name: " Pe.  João ", role: "", room: "x" })).toEqual({
      name: "Pe. João", role: null, room: "single",
    });
  });
});
