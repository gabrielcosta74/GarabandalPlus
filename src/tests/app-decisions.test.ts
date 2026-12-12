import { describe, expect, it, vi } from 'vitest';
import { cleanLink, contactState, gateReport, paywallReport, type DecisionEvent } from '../lib/app-decisions';
import { reportWindow, accountReport } from '../lib/app-decisions.server';
vi.mock('server-only', () => ({}));

const event = (event: string, props: Record<string, unknown>, session_id = 's'): DecisionEvent => ({
  event,
  props,
  session_id,
  device_id: 'd',
  user_id: null,
  platform: 'ios',
  occurred_at: '2026-12-01T10:00:00Z',
});
const ready = event('paywall_offer', { state: 'ready' });
const tap = event('paywall_cta', { action: 'subscribe' });
const start = event('checkout_started', { action: 'subscribe', attempt_id: '1' });
const paid = event('purchase', { action: 'subscribe', attempt_id: '1', outcome: 'purchased' });

describe('Rezar+', () => {
  it('counts unique devices and separates membership and subscription', () => {
    const result = paywallReport([
      ready,
      ready,
      tap,
      start,
      paid,
      event('paywall_offer', { state: 'membership' }),
      event('paywall_cta', { action: 'join_member' }),
    ]);
    expect(result.totals).toMatchObject([
      { kind: 'ready', offers: 1, devices: 1, tapped: 1, checkout: 1, purchased: 1, confirmed: 0 },
      { kind: 'membership', devices: 1, tapped: 1, checkout: 0, purchased: 0 },
    ]);
  });
  it('requires ordered events in the same session, source and exposure', () => {
    const result = paywallReport([
      tap,
      ready,
      start,
      paid,
      event('paywall_cta', { action: 'subscribe' }, 's2'),
      event('paywall_cta', { action: 'subscribe', from: 'bible' }),
      event('paywall_cta', { action: 'subscribe', exposure_id: 'other' }),
      event('paywall_dismiss', {}),
      tap,
    ]);
    expect(result.totals[0]).toMatchObject({ tapped: 0, checkout: 0, purchased: 0 });
    expect(result.unlinked).toBe(1);
  });
  it('ignores mismatched attempts and restores, counts cancellation and trial separately', () => {
    const result = paywallReport([
      ready,
      tap,
      start,
      event('purchase', { ...paid.props, attempt_id: 'x' }),
      event('purchase', { ...paid.props, action: 'restore' }),
      event('purchase', { ...paid.props, outcome: 'cancelled' }),
      tap,
      start,
      event('purchase', { ...paid.props, confirmed: true, trial: true }),
    ]);
    expect(result.totals[0]).toMatchObject({ cancelled: 1, confirmed: 1, purchased: 1 });
    expect(result.trials).toBe(1);
  });
});

it('repairs historical invite counts without accepting OAuth or arbitrary paths', () => {
  const link = { source: null, path: '/login', invite: true, opens: 53, devices: 52, newDevices: 0 };
  expect(cleanLink(link).invite).toBe(false);
  expect(cleanLink({ ...link, path: '/community/together' }).invite).toBe(true);
  expect(cleanLink({ ...link, path: '/other' }).invite).toBe(false);
  expect(cleanLink({ ...link, path: '/p/ABC123' })).toMatchObject({ path: '/p/:code', invite: true });
});

it('uses Lisbon calendar dates, including summer and clock changes', () => {
  const w = reportWindow(2, new Date('2026-10-25T18:00Z'));
  expect(w.includes('2026-10-23T23:00Z')).toBe(true);
  expect(w.includes('2026-10-23T22:59Z')).toBe(false);
  expect(w.includes('2026-10-25T18:01Z')).toBe(false);
});

it('never promotes an assumed, missing or suppressed consent', () => {
  expect(contactState('assumed', false)).toBe('assumed');
  expect(contactState(undefined, false)).toBe('unknown');
  expect(contactState('explicit', true)).toBe('suppressed');
  expect(contactState('suppressed', false)).toBe('suppressed');
});

it('deduplicates evidence, masks addresses and only reveals the requested eligible row', async () => {
  const now = new Date(Date.now() - 1000).toISOString();
  const users = ['a', 'b', 'old'].map((id) => ({
    id,
    created_at: now,
    email: id + '@example.test',
    email_confirmed_at: now,
    user_metadata: { signup_source: id === 'old' ? null : 'app_email_code' },
  }));
  const db = {
    auth: { admin: { listUsers: async () => ({ data: { users } }) } },
    from: (table: string) => {
      const data =
        table === 'app_events'
          ? [
              { user_id: 'a', occurred_at: now },
              { user_id: 'a', occurred_at: now },
              { user_id: null, occurred_at: now },
            ]
          : table === 'marketing_contacts'
            ? [{ normalized_email: 'a@example.test', consent_state: 'explicit' }]
            : [{ normalized_email: 'a@example.test' }];
      const chain = {
        select: () => chain,
        in: () => chain,
        eq: () => chain,
        gte: () => chain,
        lte: () => chain,
        order: () => chain,
        range: () => chain,
        data,
      };
      return chain;
    },
  };
  const read = (options: Parameters<typeof accountReport>[2]) => accountReport(db as never, 30, options);
  const a = await read({});
  expect(a).toMatchObject({ total: 2, review: 0, suppressed: 1, unidentified: 1, revealed: null });
  expect(a.accounts.map((r) => r.evidence)).toEqual(['both', 'code']);
  expect(JSON.stringify(a)).not.toContain('a@example.test');
  expect((await read({ reveal: 'b', query: 'a@' })).revealed).toBeNull();
  expect((await read({ reveal: 'a' })).accounts[0].email).toBe('a@example.test');
});

it('links the recovery offer to its own checkout', () => {
  const report = paywallReport([
    event('offer_view', {}),
    event('offer_cta', { trial: true }),
    event('checkout_started', { ...start.props, from: 'recovery' }),
    event('purchase', { ...paid.props, from: 'recovery' }),
  ]);
  expect(report.sources[0]).toMatchObject({ source: 'recovery', devices: 1, checkout: 1, purchased: 1 });
  expect(report.plans[0]).toMatchObject({ trial: 1, taps: 1 });
});
it('counts repeated account requests without counting the same device twice', () => {
  const gate = (result: string) => event('account_gate', { reason: 'plus', result });
  expect(gateReport([gate('view'), gate('dismissed'), gate('view'), gate('signed_in')])).toEqual([
    { reason: 'Rezar+', views: 2, devices: 1, dismissed: 1, signedIn: 1 },
  ]);
});
