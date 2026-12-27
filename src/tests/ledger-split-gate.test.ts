import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ settings: {} as Record<string, unknown>, manual: [] as Record<string, unknown>[], assess: vi.fn() }));
vi.mock('server-only', () => ({}));
vi.mock('../lib/ledger/server', () => ({
  db: () => ({ from: (table: string) => {
    const data = table === 'bank_accounts' ? { app_donation_fr_from: '2026-11-05' } : table === 'factpt_settings' ? state.settings : [];
    const self: Record<string, unknown> = {};
    for (const method of ['select', 'eq']) self[method] = () => self;
    self.maybeSingle = async () => ({ data, error: null });
    self.then = (resolve: (value: unknown) => void) => resolve({ data, error: null });
    return self;
  } }),
}));
vi.mock('../lib/ledger/factpt-mirror', () => ({
  mirrorFreshness: async () => ({ fresh: true, updatedAt: null }), loadManualInvoices: async () => state.manual, factptReadClient: vi.fn(),
}));
vi.mock('../lib/factpt/series-store', () => ({ emissionNotice: async () => null }));
vi.mock('../lib/ledger/invoice-assessment', () => ({ assessInvoice: state.assess }));

import { splitGate } from '../lib/ledger/donation-issue';

const movement = { id: 'm', amount: 100, booking_date: '2026-12-21', counterparty_name: 'Rui Costa', account_id: 'a', parsed_kind: 'incoming_transfer' };
const split = { donationAmount: 75, quotaAmount: 25, memberName: 'Ana Maria Costa' };
const free = { issued: null, pending: null, ambiguous: false, nearbyIssuedCount: 0 };
const manual = (number: string, amount: number, customer: string) => ({ number, amount, customer, date: '2026-12-21' });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-22T12:00:00Z') });
  state.settings = {
    auto_enabled: true, production_donations_enabled: true, donations_go_live_at: '2026-01-01',
    production_quotas_enabled: true, quotas_go_live_at: '2026-01-01',
  };
  state.manual = [];
  state.assess.mockReset();
  state.assess.mockResolvedValue(free);
});

describe('no part of a split is invoiced twice', () => {
  it('is free when nothing exists, for the payer and for the member', async () => {
    await expect(splitGate(movement, split)).resolves.toMatchObject({ available: true, nearbyManual: [] });
    expect(state.assess.mock.calls.map(([row, category]) => `${category}:${row.amount}:${row.counterparty_name}`)).toEqual([
      'doacao:100:Rui Costa', 'doacao:75:Rui Costa', 'quota:25:Rui Costa', 'doacao:75:Ana Maria Costa', 'quota:25:Ana Maria Costa',
    ]);
  });

  it('stops when a fee FR was issued by hand to the member, even if a relative paid', async () => {
    state.manual = [manual('FR 2026Q/9', 25, 'Ana Maria Costa')];
    const gate = await splitGate(movement, split);
    expect(gate.available).toBe(false);
    expect(gate.blockedReason).toContain('FR 2026Q/9');
  });

  it('stops when one FR already covers the whole transfer, or only the donation', async () => {
    state.manual = [manual('FR 2026D/9', 100, 'Rui Costa')];
    expect((await splitGate(movement, split)).available).toBe(false);
    state.manual = [manual('FR 2026D/9', 75, 'Ana Maria Costa')];
    expect((await splitGate(movement, split)).available).toBe(false);
  });

  it('stops when the site already has the fee', async () => {
    state.assess.mockImplementation(async (_row: unknown, category: string) => category === 'quota' ? { ...free, issued: { id: 'x' } } : free);
    expect((await splitGate(movement, split)).blockedReason).toContain('Quota');
  });

  it('stops when automatic fee FRs are off', async () => {
    state.settings.production_quotas_enabled = false;
    expect((await splitGate(movement)).available).toBe(false);
  });
});

it('leaves last year’s movements to be invoiced by hand', async () => {
  vi.setSystemTime(new Date('2027-01-02T12:00:00Z'));
  expect(await splitGate(movement, split)).toMatchObject({ available: false, blockedReason: expect.stringContaining('à mão') });
});
