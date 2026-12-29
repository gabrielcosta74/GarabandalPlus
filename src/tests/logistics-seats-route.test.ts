import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeSupabase } from "./fake-supabase";

const state = vi.hoisted(() => ({ db: null as unknown, admin: true }));
vi.mock("../lib/supabase", () => ({
  get supabaseServer() {
    return state.db;
  },
}));
vi.mock("../lib/admin-auth", () => ({
  verifyAdmin: async () => ({ authorized: state.admin }),
}));
import { DELETE, POST } from "../app/api/admin/logistics/[pilgrimageId]/seats/route";

const context = { params: Promise.resolve({ pilgrimageId: "trip" }) };
const url = "http://localhost/api/admin/logistics/trip/seats";
const create = (body: object) =>
  POST(new Request(url, { method: "POST", body: JSON.stringify(body) }), context);
const remove = (id: string) =>
  DELETE(new Request(`${url}?id=${id}`, { method: "DELETE" }), context);

let trip: Record<string, unknown>;
let seats: Record<string, unknown>[];
let recount: () => unknown;
beforeEach(() => {
  state.admin = true;
  trip = { id: "trip", manual_occupied_pax: 1 };
  seats = [{ id: "priest", pilgrimage_id: "trip", kind: "courtesy", full_name: "Padre" }];
  recount = () => null;
  state.db = fakeSupabase(
    { pilgrimages: [trip], pilgrimage_seats: seats },
    { recalculate_pilgrimage_vacancies: () => recount() },
  );
});

describe("seats created in Logística", () => {
  it("takes a seat and keeps every detail of a held one", async () => {
    const held = {
      kind: "held", full_name: "Roberta", room_type: "double", amount_due: 2350,
      hold_until: "2027-01-12", hold_reason: "Confirma em janeiro", notes: "Ligar",
    };
    const response = await create(held);
    expect(await response.json()).toMatchObject(held);
    expect(seats[1]).toMatchObject(held);
    expect(trip.manual_occupied_pax).toBe(2);
  });
  it("takes a new seat even when others have no name yet", async () => {
    trip.manual_occupied_pax = 5;
    await create({ kind: "courtesy", full_name: "Motorista" });
    expect(trip.manual_occupied_pax).toBe(6);
  });
  it("answers with the person when only the count failed, so nobody creates it twice", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    recount = () => {
      throw new Error("down");
    };
    const response = await create({ kind: "courtesy", full_name: "Motorista" });
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ full_name: "Motorista", seat_not_counted: true });
  });
  it("gives the seat back once, even if asked twice", async () => {
    expect(await (await remove("priest")).json()).toEqual({ ok: true });
    expect([seats.length, trip.manual_occupied_pax]).toEqual([0, 0]);
    trip.manual_occupied_pax = 3;
    expect(await (await remove("priest")).json()).toEqual({ ok: true });
    expect(trip.manual_occupied_pax).toBe(3);
  });
  it("changes nothing without a name or without an admin", async () => {
    expect((await create({ kind: "courtesy" })).status).toBe(400);
    state.admin = false;
    expect((await create({ kind: "courtesy", full_name: "x" })).status).toBe(401);
    expect((await remove("priest")).status).toBe(401);
    expect([seats.length, trip.manual_occupied_pax]).toEqual([1, 1]);
  });
});
