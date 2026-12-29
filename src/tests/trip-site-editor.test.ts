import { describe, expect, it, vi } from "vitest";
import {
  changedColumns,
  changedParts,
  dayRow,
  listChanges,
  mergePricing,
  missing,
  problems,
  readDraft,
  slugify,
  untranslated,
} from "../components/admin/trip/site/draft";
import { saveSite } from "../components/admin/trip/site/save";

const trip = {
  title: "Caminho Mariano",
  slug: "caminho-mariano",
  status: "open",
  start_date: "2027-10-11T09:00:00+00:00",
  end_date: "2027-10-24T00:00:00+00:00",
  base_price: 1850,
  deposit_value: 500,
  total_vacancies: 80,
  manual_occupied_pax: 1,
  included_items: ["Hotel", "Guia"],
  description: "<p>Fé</p>",
  pricing_config: {
    room_supplements: { single: 900 },
    installment_deadline: "2027-08-15",
    factpt_series: "2026D",
    early_access: { enabled: true, public_launch_at: "2026-10-16T11:00:00Z" },
  },
};
const day = (id: string, day_number: number) => ({
  id,
  day_number,
  title: "Dia",
  description: "Texto",
  image_url: "a.jpg",
  images: [],
});
const make = () => readDraft(trip, [day("d1", 14), day("d2", 14)], [], []);

describe("changedColumns", () => {
  it("writes nothing when nothing changed", () => {
    const base = make();
    expect(changedColumns(base.form, { ...base.form })).toEqual({});
    expect(mergePricing(trip.pricing_config, base.form, base.form)).toBeNull();
    expect(changedParts(base, make())).toEqual([]);
  });
  it("writes only the changed columns, each in its own shape", () => {
    const { form } = make();
    expect(
      changedColumns(form, {
        ...form,
        included_items: "Hotel \n\nBebidas",
        end_date: "2027-10-25",
        description: "",
      }),
    ).toEqual({
      included_items: ["Hotel", "Bebidas"],
      end_date: "2027-10-25T00:00:00+00:00",
      description: null,
    });
  });
});

describe("mergePricing", () => {
  it("keeps every setting the editor does not show", () => {
    const { form } = make();
    const now = { ...trip.pricing_config, scarcity_fill_pct: 75 };
    expect(mergePricing(now, form, { ...form, single: 950 })).toEqual({
      ...now,
      room_supplements: { single: 950 },
    });
    expect(mergePricing(now, form, { ...form, early: false })).toEqual({
      ...now,
      early_access: { enabled: false, public_launch_at: "2026-10-16T11:00:00Z" },
    });
  });
});

describe("lists", () => {
  it("keeps days that share a number and removes only what was taken out", () => {
    const base = make();
    expect(listChanges(base.days, make().days, "p", dayRow)).toBeNull();
    const changes = listChanges(base.days, [base.days[1]], "p", dayRow)!;
    expect(changes.remove).toEqual(["d1"]);
    expect(changes.save).toMatchObject([
      { id: "d2", day_number: 14, display_order: 1, image_url: "a.jpg", images: ["a.jpg"] },
    ]);
  });
});

describe("what is missing", () => {
  it("counts untranslated words and fills them without touching written ones", () => {
    let draft = make();
    const open = untranslated(draft, "programa");
    expect(open).toHaveLength(4);
    draft = { ...draft, days: draft.days.map((d) => ({ ...d, title_en: "Mine" })) };
    for (const item of open) draft = item.apply(draft, `EN ${item.source}`);
    expect(draft.days[0]).toMatchObject({ title_en: "Mine", description_en: "EN Texto" });
    expect(untranslated(draft, "programa")).toEqual([]);
  });
  it("says what stops a save and where", () => {
    const draft = make();
    expect(problems(draft)).toEqual([]);
    draft.form.end_date = "2027-10-01";
    draft.stops = [{ id: "s", title: "", description: "", lat: null, lng: 1, image_url: "" }];
    expect(problems(draft).map((p) => p.part)).toEqual(["essencial", "mapa"]);
    expect(missing(draft, "mapa")).toBe("1 paragem sem local");
  });
  it("makes an address from a title", () =>
    expect(slugify("  Itália & Medjugorje - Abril 2027!")).toBe(
      "italia-medjugorje-abril-2027",
    ));
});

describe("saveSite", () => {
  const database = (fail?: string) => {
    const calls: unknown[][] = [];
    const from = (table: string) => {
      let verb = "select";
      let rows: unknown[] = [];
      const result = () => ({
        data: verb === "upsert" ? rows : { pricing_config: trip.pricing_config },
        error: fail === `${verb} ${table}` ? { message: "falhou" } : null,
      });
      const chain: Record<string, unknown> = {
        then: (ok: (v: unknown) => unknown) => Promise.resolve(result()).then(ok),
      };
      for (const name of ["eq", "single", "in", "select"]) chain[name] = () => chain;
      for (const name of ["update", "upsert", "delete"])
        chain[name] = (body: unknown) => {
          verb = name;
          rows = Array.isArray(body) ? body : [];
          calls.push([name, table, body]);
          return chain;
        };
      return chain;
    };
    return { db: { from } as never, calls };
  };
  it("does not touch the tables that did not change", async () => {
    const base = make();
    const { db, calls } = database();
    const recount = vi.fn(async () => null);
    const now = { ...base, form: { ...base.form, title: "Novo" } };
    await saveSite(db, "p", base, now, () => {}, recount);
    expect(calls).toEqual([["update", "pilgrimages", { title: "Novo" }]]);
    expect(recount).not.toHaveBeenCalled();
  });
  it("removes nothing when writing the new rows fails", async () => {
    const base = make();
    const { db, calls } = database("upsert pilgrimage_itinerary_items");
    const saved = vi.fn();
    const now = {
      ...base,
      form: { ...base.form, total_vacancies: 90 },
      days: [base.days[0]],
    };
    await expect(
      saveSite(db, "p", base, now, saved, async () => null),
    ).rejects.toThrow("o programa");
    expect(calls.some(([name]) => name === "delete")).toBe(false);
    expect(saved).toHaveBeenCalledTimes(1);
  });
});
