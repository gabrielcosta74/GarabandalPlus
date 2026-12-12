import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  upsert: vi.fn(),
  accounts: vi.fn(),
  rpc: vi.fn(),
  events: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("../lib/admin-auth", () => ({ verifyAdmin: mocks.auth }));
vi.mock("../lib/supabase", () => ({
  supabaseServer: { rpc: mocks.rpc, from: () => ({ upsert: mocks.upsert }) },
}));
vi.mock("../lib/app-decisions.server", () => ({
  accountReport: mocks.accounts,
  readDecisionEvents: mocks.events,
}));
import { GET, POST } from "../app/api/admin/app-usage/route";
const url = "https://example.test/api/admin/app-usage?days=30";
const request = () =>
  new Request(url, {
    method: "POST",
    body: JSON.stringify({ report: "contas" }),
  });
beforeEach(() => {
  vi.clearAllMocks();
  mocks.auth.mockResolvedValue({ authorized: true, user: { id: "admin" } });
});
it("checks administrator access before reading events or personal data", async () => {
  mocks.auth.mockResolvedValue({ authorized: false });
  expect((await GET(new Request(url + "&report=rezar"))).status).toBe(401);
  expect((await POST(request())).status).toBe(401);
  expect(mocks.events).not.toHaveBeenCalled();
  expect(mocks.accounts).not.toHaveBeenCalled();
  expect(mocks.rpc).not.toHaveBeenCalled();
});
it("does not cache authenticated account reports", async () => {
  mocks.accounts.mockResolvedValue({ accounts: [], revealed: null });
  const result = await POST(request());
  expect(result.headers.get("cache-control")).toContain("no-store");
  expect(await result.json()).toEqual({ accounts: [], revealed: null });
});
it("handles unavailable marketing data without revealing server errors", async () => {
  mocks.accounts.mockRejectedValue(new Error("private data"));
  const response = await POST(request());
  expect(response.status).toBe(500);
  expect(await response.text()).not.toContain("private data");
});
it("separates membership and subscription activity without forwarding raw identifiers", async () => {
  mocks.events.mockResolvedValue([
    {
      device_id: "private-device",
      user_id: "private-account",
      session_id: "private-session",
      event: "paywall_offer",
      platform: "ios",
      props: { state: "membership" },
      occurred_at: "2026-12-01",
    },
  ]);
  const response = await GET(new Request(url + "&report=rezar"));
  const report = await response.json();
  expect(report.totals[0]).toMatchObject({ kind: "membership", devices: 1 });
  expect(JSON.stringify(report)).not.toContain("private-");
});

const upload = (csv: string) =>
  new Request(url, {
    method: "POST",
    body: JSON.stringify({ report: "stores", csv }),
  });
it("writes only validated store rows on behalf of an administrator", async () => {
  mocks.auth.mockResolvedValueOnce({ authorized: false });
  expect((await POST(upload("2020-06-11,ios,4"))).status).toBe(401);
  expect((await POST(upload("bad"))).status).toBe(400);
  expect(mocks.upsert).not.toHaveBeenCalled();
  mocks.upsert.mockResolvedValue({ error: null });
  expect((await POST(upload("2020-06-11,ios,4"))).status).toBe(200);
  expect(mocks.upsert).toHaveBeenCalledWith(
    [
      expect.objectContaining({
        day: "2020-06-11",
        platform: "ios",
        acquisitions: 4,
        imported_by: "admin",
      }),
    ],
    { onConflict: "day,platform" },
  );
});
it("compares complete weeks independently of the selected chart period", async () => {
  mocks.rpc.mockResolvedValueOnce({ data: [{}, {}] });
  expect(
    (await GET(new Request(url + "&report=weekly&platform=ios"))).status,
  ).toBe(200);
  expect(mocks.rpc).toHaveBeenCalledWith("app_weekly_decisions", {
    p_platform: "ios",
    p_version: null,
    p_audience: null,
  });
});
