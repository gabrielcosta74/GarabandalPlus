import { describe, expect, it } from 'vitest';
import {
  attentionItems,
  biggestDrop,
  change,
  featureQuadrant,
  insightsQuery,
  onboardingFunnel,
  parseInsightsFilters,
  prayerItemLabel,
  quadrantThresholds,
  retentionLift,
  screenLabel,
  topMovers,
  type FeatureRow,
  type Insights,
} from '../lib/app-usage-insights';

describe('parseInsightsFilters', () => {
  it('defaults to 30 days with no filters', () => {
    expect(parseInsightsFilters(new URLSearchParams())).toEqual({ days: 30, platform: null, version: null, audience: null, dev: false });
  });

  it('keeps valid filters and clamps the period', () => {
    const filters = parseInsightsFilters(new URLSearchParams('days=900&platform=ios&version=1.2.0&audience=rezar_plus'));
    expect(filters).toEqual({ days: 365, platform: 'ios', version: '1.2.0', audience: 'rezar_plus', dev: false });
  });

  it('drops values it does not know', () => {
    const filters = parseInsightsFilters(new URLSearchParams("days=abc&platform=web&version=1;drop&audience=admin"));
    expect(filters).toEqual({ days: 30, platform: null, version: null, audience: null, dev: false });
  });

  it('round-trips through the query string', () => {
    const filters = parseInsightsFilters(new URLSearchParams('days=7&platform=android&audience=guest&dev=1'));
    expect(parseInsightsFilters(new URLSearchParams(insightsQuery(filters)))).toEqual(filters);
  });
});

describe('change', () => {
  it('compares with the previous period', () => {
    expect(change(150, 100)).toBe(50);
    expect(change(50, 100)).toBe(-50);
  });

  it('has nothing to compare when the previous period was empty', () => {
    expect(change(10, 0)).toBeNull();
    expect(change(10, undefined)).toBeNull();
  });
});

describe('onboardingFunnel', () => {
  it('follows the app order and counts who was lost at each step', () => {
    const funnel = onboardingFunnel([
      { screen: '/onboarding/permissions/notifications', devices: 6 },
      { screen: '/welcome', devices: 10 },
      { screen: '/onboarding/time', devices: 8 },
    ]);
    expect(funnel.slice(0, 4).map((step) => [step.screen, step.devices, step.lost])).toEqual([
      ['/welcome', 10, 0],
      ['/onboarding/time', 8, 2],
      ['/onboarding/permissions/notifications', 6, 2],
      ['/onboarding/first-prayer', 0, 6],
    ]);
    expect(biggestDrop(funnel)?.label).toBe('Primeira oração');
  });

  it('has no drop when nobody started', () => {
    expect(biggestDrop(onboardingFunnel([]))).toBeNull();
  });
});

describe('labels', () => {
  it('names screens by area', () => {
    expect(screenLabel('/')).toBe('Hoje');
    expect(screenLabel('/pray/rosary/daily')).toBe('Rezar · rosary/daily');
  });

  it('names prayers by title, rosary set or feature, never by a raw id', () => {
    expect(prayerItemLabel({ feature: 'prayer', item: 'b572fec9-44f1-4977-9c9a-312b2a9bcdc1', mode: null, title: 'Cântico do Irmão Sol' })).toBe('Cântico do Irmão Sol');
    expect(prayerItemLabel({ feature: 'rosary', item: 'glorious', mode: 'voice', title: null })).toBe('Mistérios Gloriosos (em conversa)');
    expect(prayerItemLabel({ feature: 'prayer', item: 'b572fec9-44f1-4977-9c9a-312b2a9bcdc1', mode: null, title: null })).toBe('Orações');
  });
});

const feature = (overrides: Partial<FeatureRow>): FeatureRow => ({
  feature: 'x', section: 'pray', label: 'X', users: 0, previousUsers: 0, deviceDays: 0, repeaters: 0,
  sessions: 0, views: 0, returnEligible: 0, returned: 0, daily: [], audiences: {}, platforms: {},
  topScreens: [], prayer: null, ...overrides,
});

describe('features', () => {
  const rows = [
    feature({ feature: 'rosary', label: 'Terço', users: 60, repeaters: 40 }),
    feature({ feature: 'bible', label: 'Bíblia', users: 50, repeaters: 5 }),
    feature({ feature: 'adoration', label: 'Adoração', users: 8, repeaters: 6 }),
    feature({ feature: 'live', label: 'Ao vivo', users: 6, repeaters: 0 }),
    feature({ feature: 'house', label: 'Casa', users: 0 }),
  ];
  const thresholds = quadrantThresholds(rows, 100);

  it('places each feature in a quadrant around the app medians', () => {
    expect(rows.map((row) => featureQuadrant(row, 100, thresholds))).toEqual(['core', 'tried', 'niche', 'low', 'unused']);
  });

  it('measures lift against the average return, only with enough devices', () => {
    const baseline = { eligible: 100, returned: 40 };
    expect(retentionLift(feature({ returnEligible: 20, returned: 12 }), baseline)).toBe(20);
    expect(retentionLift(feature({ returnEligible: 3, returned: 3 }), baseline)).toBeNull();
  });

  it('picks the biggest movers and ignores small features', () => {
    const movers = topMovers([
      feature({ feature: 'a', users: 30, previousUsers: 20 }),
      feature({ feature: 'b', users: 10, previousUsers: 20 }),
      feature({ feature: 'c', users: 3, previousUsers: 1 }),
      feature({ feature: 'd', users: 12, previousUsers: 0 }),
    ]);
    expect(movers.up.map((move) => [move.row.feature, move.change])).toEqual([['a', 50]]);
    expect(movers.down.map((move) => [move.row.feature, move.change])).toEqual([['b', -50]]);
  });

  const baseInsights = (overrides: Record<string, unknown> = {}) => ({
    prayers: [],
    prayerExits: [],
    onboarding: { devices: 0, screens: [], permissions: [] },
    paywall: { funnel: { viewed: 0, tappedPlan: 0, purchased: 0, restored: 0 }, purchases: [] },
    bible: { searches: 0, devices: 0, noResults: 0, locked: 0, avgLength: null, avgResults: null },
    assistant: [],
    versions: [],
    ...overrides,
  }) as unknown as Insights;
  const noFeatures = { activeDevices: 0, previousActiveDevices: 0, baseline: { eligible: 0, returned: 0 }, pulse: [], features: [] };

  it('says nothing when samples are too small', () => {
    const insights = baseInsights({
      prayers: [{ feature: 'rosary', started: 4, completed: 0 }],
      onboarding: { devices: 2, screens: [], permissions: [] },
      paywall: { funnel: { viewed: 3, tappedPlan: 0, purchased: 0, restored: 0 }, purchases: [] },
      bible: { searches: 5, devices: 1, noResults: 5, locked: 0, avgLength: 4, avgResults: 0 },
    });
    expect(attentionItems(insights, { ...noFeatures, activeDevices: 9, features: rows.map((row) => ({ ...row, users: Math.min(row.users, 4) })) })).toEqual([]);
  });

  it('flags a prayer most people do not finish, with where they leave', () => {
    const insights = baseInsights({
      prayers: [{ feature: 'rosary', started: 40, completed: 10 }, { feature: 'angelus', started: 30, completed: 27 }],
      prayerExits: [{ feature: 'rosary', mode: 'voice', step: '2', exits: 12, avgSeconds: 70 }],
    });
    expect(attentionItems(insights, noFeatures).map((item) => item.text)).toEqual([
      'Terço: só 25% das começadas são acabadas; a maioria sai no passo 2 (em conversa)',
    ]);
  });

  it('says readings are marked as read, not finished', () => {
    const insights = baseInsights({ prayers: [{ feature: 'readings', started: 20, completed: 2 }] });
    expect(attentionItems(insights, noFeatures)[0].text).toBe('Leituras do dia: só 10% das começadas são marcadas como lidas');
  });

  it('flags empty Bible searches, refused notifications and old versions, problems first', () => {
    const insights = baseInsights({
      bible: { searches: 26, devices: 4, noResults: 10, locked: 2, avgLength: 9, avgResults: 3 },
      onboarding: { devices: 0, screens: [], permissions: [
        { permission: 'notifications', status: 'granted', devices: 4 },
        { permission: 'notifications', status: 'skipped', devices: 8 },
      ] },
      versions: [
        { platform: 'ios', version: '1.2.0', devices: 6, lastSeen: '' },
        { platform: 'ios', version: '1.10.0', devices: 4, lastSeen: '' },
        { platform: 'ios', version: '1.1.5', devices: 2, lastSeen: '' },
      ],
    });
    expect(attentionItems(insights, noFeatures).map((item) => item.text)).toEqual([
      'Notificações: só 33% aceitam no onboarding',
      'Bíblia: 42% das pesquisas não dão resultados',
      'iOS: 67% dos aparelhos ainda não estão na 1.10.0',
    ]);
  });

  it('praises the feature whose users come back the most', () => {
    const features = { ...noFeatures, baseline: { eligible: 50, returned: 20 }, features: [
      feature({ feature: 'rosary', label: 'Terço', users: 30, returnEligible: 20, returned: 14 }),
      feature({ feature: 'bible', label: 'Bíblia', users: 30, returnEligible: 20, returned: 9 }),
    ] };
    expect(attentionItems(baseInsights(), features).map((item) => item.text)).toContain('Quem usa Terço volta à app 30 pp mais do que a média');
  });
});

describe('notifications attention', () => {
  const insights = {
    prayers: [], prayerExits: [], onboarding: { devices: 0, screens: [], permissions: [] },
    paywall: { funnel: { viewed: 0, tappedPlan: 0, purchased: 0, restored: 0 }, purchases: [] },
    bible: { searches: 0, devices: 0, noResults: 0, locked: 0, avgLength: null, avgResults: null }, assistant: [], versions: [],
  } as unknown as Insights;
  const features = { activeDevices: 0, previousActiveDevices: 0, baseline: { eligible: 0, returned: 0 }, pulse: [], features: [] };
  const status = (accounts: number, granted: number) => ({
    totals: { accounts, granted, denied: 0, undetermined: 0, unknownOff: accounts - granted, estimated: accounts, mutedInApp: 0 },
    byPlatform: [], prompts: [], people: [],
  });

  it('counts active accounts nobody can notify', () => {
    expect(attentionItems(insights, features, 10, status(120, 111))).toEqual([
      { id: 'notifications-off', tone: 'neutral', text: '9 contas ativas sem notificações (8%)', view: 'notifications' },
    ]);
    expect(attentionItems(insights, features, 10, status(40, 30))[0].tone).toBe('bad');
  });

  it('stays quiet without the status or with everyone reachable', () => {
    expect(attentionItems(insights, features, 10, null)).toEqual([]);
    expect(attentionItems(insights, features, 10, status(50, 50))).toEqual([]);
  });
});
