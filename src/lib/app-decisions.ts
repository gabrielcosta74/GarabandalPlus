import type { Insights } from './app-usage-insights';

export type RetentionReport = {
  gates: ReturnType<typeof gateReport> | null;
  start: string;
  end: string;
  habit: number;
  active: number;
  previousHabit: number;
  previousActive: number;
  cohorts: {
    activated: boolean | null;
    devices: number;
    base1: number;
    day1: number;
    base7: number;
    day7: number;
    base30: number;
    day30: number;
  }[];
};

export type AppAccount = {
  id: string;
  name: string;
  email: string;
  created: string;
  verified: boolean;
  provider: string;
  evidence: 'both' | 'code' | 'event';
  consent: 'explicit' | 'assumed' | 'suppressed' | 'unknown';
};

export type AccountReport = {
  accounts: AppAccount[];
  total: number;
  verified: number;
  review: number;
  suppressed: number;
  unidentified: number;
  matches: number;
  page: number;
  pages: number;
  revealed: string | null;
};

export function contactState(value: string | undefined, blocked: boolean): AppAccount['consent'] {
  if (blocked || value === 'suppressed') return 'suppressed';
  return value === 'explicit' || value === 'assumed' ? value : 'unknown';
}

// Older builds marked any ?code= as an invite, including OAuth callbacks.
export function cleanLink(row: Insights['links'][number]) {
  const raw = row.path ?? '';
  const management = /^\/parish\/manage(?:\/|$)/i.test(raw);
  const path = management
    ? '/parish/manage'
    : (row.path?.replace(/^(\/(?:en\/)?(?:rezar|parish|p))\/[^/]+/i, '$1/:code') ?? null);
  const invite =
    !management &&
    (/^\/(?:en\/)?(?:rezar\/[a-z0-9]{6,12}|(?:parish|p)\/[a-z0-9]{6})$/i.test(raw) ||
      (row.invite === true &&
        (/^\/(?:en\/)?(?:rezar|parish|p)\/:code$/i.test(raw) ||
          raw === '/community/together' ||
          raw === '/community/people')));
  return { ...row, path, invite };
}

export type DecisionEvent = {
  event: string;
  device_id: string;
  session_id: string;
  platform: string;
  occurred_at: string;
  props: Record<string, unknown>;
  user_id: string | null;
};

type Offer = {
  platform: string;
  source: string;
  kind: 'ready' | 'membership';
  device: string;
  tapped: boolean;
  checkout: boolean;
  cancelled: boolean;
  purchased: boolean;
  confirmed: boolean;
};

// Input ordered by occurred_at and then id. A session can encounter multiple offers.
// Never match a CTA to another source or a restore to a subscription.
export function paywallReport(events: DecisionEvent[]) {
  const offers: Offer[] = [];
  const plans = new Map<string, { plan: string; platform: string; changes: number; taps: number; trial: number }>();
  const active = new Map<string, Offer>();
  const checkouts = new Map<string, Offer>();
  let dismissed = 0,
    errors = 0,
    plansReady = 0,
    unlinked = 0,
    trials = 0;
  let firstOffer: string | null = null;
  const label = (v: unknown) => (typeof v === 'string' && /^[a-z0-9_-]{1,48}$/i.test(v) ? v : 'other');
  for (const row of events) {
    const { device_id: device, session_id, platform, occurred_at } = row;
    let { event, props } = row;
    // The recovery screen has its own events but shares the same checkout.
    if (event === 'offer_view' || event === 'offer_cta' || event === 'offer_dismiss') {
      props = { ...props, from: 'recovery', state: 'ready', action: 'subscribe', plan: 'annual' };
      event = event === 'offer_view' ? 'paywall_offer' : event === 'offer_cta' ? 'paywall_cta' : 'paywall_dismiss';
    }
    if (event === 'paywall_plan' || (event === 'paywall_cta' && props.action === 'subscribe')) {
      const plan = props.plan === 'annual' ? 'Anual' : props.plan === 'monthly' ? 'Mensal' : 'Sem informação';
      const id = platform + plan;
      const choice = plans.get(id) ?? { plan, platform, changes: 0, taps: 0, trial: 0 };
      if (event === 'paywall_plan') choice.changes++;
      else {
        choice.taps++;
        if (props.trial === true) choice.trial++;
      }
      plans.set(id, choice);
    }
    const source = label(props.from);
    const key = JSON.stringify([device, session_id, platform, source, props.exposure_id ?? null]);
    const attempt = JSON.stringify([key, props.attempt_id ?? null]);
    const current = active.get(key);
    if (event === 'paywall_view') active.delete(key);
    if (event === 'paywall_dismiss' || (event === 'paywall_cta' && props.action === 'close')) {
      dismissed++;
      active.delete(key);
    }
    if (event === 'paywall_offer') {
      firstOffer ??= occurred_at;
      if (['plans_error', 'plans_empty', 'store_unavailable'].includes(String(props.state))) errors++;
      if (props.state !== 'ready' && props.state !== 'membership') {
        active.delete(key);
        continue;
      }
      if (current?.kind === props.state) continue;
      if (props.state === 'ready') plansReady++;
      const offer: Offer = {
        device,
        platform,
        source,
        kind: props.state,
        tapped: false,
        checkout: false,
        cancelled: false,
        purchased: false,
        confirmed: false,
      };
      offers.push(offer);
      active.set(key, offer);
    }
    if (
      event === 'paywall_cta' &&
      current &&
      props.action === (current.kind === 'ready' ? 'subscribe' : 'join_member')
    ) {
      current.tapped = true;
    }
    if (event === 'checkout_started' && props.action === 'subscribe') {
      checkouts.delete(attempt);
      if (current?.kind === 'ready' && current.tapped) {
        current.checkout = true;
        checkouts.set(attempt, current);
      } else unlinked++;
    }
    if (event === 'purchase' && props.action === 'subscribe') {
      const offer = checkouts.get(attempt);
      if (!offer) continue;
      if (props.outcome === 'cancelled') offer.cancelled = true;
      if (props.outcome === 'purchased') {
        offer.purchased = true;
        if (props.confirmed === true) offer.confirmed = true;
        if (props.trial === true) trials++;
      }
      checkouts.delete(attempt);
    }
  }
  function summarize(detailed: boolean) {
    const groups = new Map<string, Offer[]>();
    for (const row of offers) {
      const key = JSON.stringify([row.platform, row.kind, detailed ? row.source : null]);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(row);
    }
    return [...groups.values()]
      .map((rows) => {
        const devices = (step?: keyof Offer) => new Set(rows.filter((r) => !step || r[step]).map((r) => r.device)).size;
        return {
          platform: rows[0].platform,
          kind: rows[0].kind,
          source: detailed ? rows[0].source : null,
          offers: rows.length,
          devices: devices(),
          tapped: devices('tapped'),
          checkout: devices('checkout'),
          cancelled: devices('cancelled'),
          purchased: devices('purchased'),
          confirmed: devices('confirmed'),
        };
      })
      .sort((a, b) => b.devices - a.devices);
  }
  return {
    plans: [...plans.values()],
    totals: summarize(false),
    sources: summarize(true),
    dismissed,
    errors,
    plansReady,
    unlinked,
    firstOffer,
    trials,
  };
}
export type PaywallReport = ReturnType<typeof paywallReport>;

const reasons: Record<string, string> = {
  plus: 'Rezar+',
  prayer: 'Oração',
  community: 'Comunidade',
  streak: 'Sequência',
  profile: 'Perfil',
  member: 'Membro',
  pray_for: 'Rezar por alguém',
  novena: 'Novena',
  challenge: 'Desafio',
  parish: 'Paróquia',
};
export function gateReport(events: DecisionEvent[]) {
  const groups = new Map<
    string,
    { reason: string; views: number; dismissed: number; signedIn: number; devices: Set<string> }
  >();
  for (const { props, device_id } of events) {
    const key = String(props.reason);
    const reason = Object.prototype.hasOwnProperty.call(reasons, key) ? reasons[key] : 'Outro';
    const group = groups.get(reason) ?? { reason, views: 0, dismissed: 0, signedIn: 0, devices: new Set<string>() };
    if (props.result === 'view') {
      group.views++;
      group.devices.add(device_id);
    }
    if (props.result === 'dismissed') group.dismissed++;
    if (props.result === 'signed_in') group.signedIn++;
    groups.set(reason, group);
  }
  return [...groups.values()].map((g) => ({ ...g, devices: g.devices.size })).sort((a, b) => b.views - a.views);
}
