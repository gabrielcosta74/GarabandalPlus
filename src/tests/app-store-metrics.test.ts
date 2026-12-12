import { it, expect } from "vitest";
import {
  csvHeader,
  parseStoreDays,
  storeTotals,
  lisbonDate,
  shiftDay,
} from "../lib/app-store-metrics";
const parse = (csv: string) => parseStoreDays(csv, "2026-12-12");
it("distinguishes missing data and actual zeroes", () => {
  const rows = parse(csvHeader + "\r\n2026-12-11;iOS;0");
  expect(storeTotals(rows, "android")).toEqual({ count: 0, total: null });
  expect(storeTotals(rows, "ios")).toEqual({ count: 1, total: 0 });
});
it("keeps acquisition units separate for the same date", () => {
  const rows = parse(
    "2026-12-11,ios,2\n2026-12-11,android,5\n2026-12-09,ios,15",
  );
  expect(storeTotals(rows, "ios")).toEqual({ count: 2, total: 17 });
  expect(storeTotals(rows, "android")).toEqual({ count: 1, total: 5 });
});
it.each([
  "",
  csvHeader,
  "2026-12-11,ios,2\n2026-12-11,ios,1",
  "2026-02-29,ios,9",
  "2026-12-12,android,5",
  "2027-01-02,ios,1",
  "2026-10-10,ios,-1",
  "2026-10-10,ios,1.3",
  "2026-10-10,ios,1,email",
  "2026-10-10,web,1",
])("rejects invalid import %s", (input) =>
  expect(() => parse(input)).toThrow(),
);
it("uses Lisbon calendar dates across DST", () => {
  expect(lisbonDate(new Date("2026-06-01T23:30:00Z"))).toBe("2026-06-02");
  expect(shiftDay("2026-03-30", -1)).toBe("2026-03-29");
});
