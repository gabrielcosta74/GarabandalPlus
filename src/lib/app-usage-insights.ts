/**
 * Análise da app: filtros, tipos e nomes para a página do admin que lê
 * `public.app_usage_insights` (eventos que a própria app envia para `app_events`).
 */

export const PERIODS = [7, 30, 90, 180, 365] as const;
export const AUDIENCES = ['guest', 'free', 'member', 'rezar_plus'] as const;
export type Audience = (typeof AUDIENCES)[number];

export type InsightsFilters = {
  days: number;
  platform: 'ios' | 'android' | null;
  version: string | null;
  audience: Audience | null;
  /** Juntar as builds de desenvolvimento (só fora de produção). */
  dev: boolean;
};

/** Lê os filtros do pedido; o que não for válido fica sem filtro. */
export function parseInsightsFilters(params: URLSearchParams): InsightsFilters {
  const days = Number.parseInt(params.get('days') || '', 10);
  const platform = params.get('platform');
  const version = params.get('version')?.trim() || null;
  const audience = params.get('audience');
  return {
    days: Number.isFinite(days) ? Math.min(365, Math.max(1, days)) : 30,
    platform: platform === 'ios' || platform === 'android' ? platform : null,
    version: version && /^[0-9A-Za-z.+-]{1,32}$/.test(version) ? version : null,
    audience: AUDIENCES.includes(audience as Audience) ? (audience as Audience) : null,
    dev: params.get('dev') === '1',
  };
}

export function insightsQuery(filters: InsightsFilters) {
  const query = new URLSearchParams({ days: String(filters.days) });
  if (filters.platform) query.set('platform', filters.platform);
  if (filters.version) query.set('version', filters.version);
  if (filters.audience) query.set('audience', filters.audience);
  if (filters.dev) query.set('dev', '1');
  return query.toString();
}

/** Variação em relação ao período anterior; nula se antes não havia nada para comparar. */
export function change(current: number, previous: number | null | undefined) {
  if (!previous) return null;
  return Math.round(((current - previous) / previous) * 100);
}

export const share = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : null);

type Totals = {
  devices: number; newDevices: number; accounts: number; sessions: number; deviceDays: number;
  screenViews: number; minutes: number; prayersStarted: number; prayersCompleted: number; prayingDevices: number;
  shares: number; linkOpens: number; notificationOpens: number; paywallViews: number; purchases: number;
  signUps: number; communityActions: number;
};

type PrayerRow = {
  feature: string; started: number; completed: number; exited: number; devices: number; medianSeconds: number | null;
};

export type Insights = {
  meta: { days: number; from: string; to: string; previousFrom: string; previousTo: string };
  options: { platforms: string[]; versions: { version: string; devices: number }[] };
  totals: { current?: Totals; previous?: Totals };
  daily: { day: string; devices: number; sessions: number; minutes: number; prayers: number; newDevices: number; previousDevices: number }[];
  heatmap: { dow: number; hour: number; sessions: number }[];
  sessionDepth: { bucket: number; sessions: number }[];
  sessionLength: { bucket: number; sessions: number }[];
  audiences: { audience: Audience; devices: number }[];
  platforms: { platform: string; devices: number; sessions: number }[];
  versions: { platform: string; version: string | null; devices: number; lastSeen: string }[];
  locales: { locale: string; devices: number }[];
  areas: { area: string; views: number; devices: number; previousViews: number }[];
  screens: { screen: string; views: number; devices: number; previousViews: number }[];
  entryScreens: { screen: string; sessions: number }[];
  exitScreens: { screen: string; sessions: number }[];
  transitions: { from: string; to: string; visits: number; devices: number }[];
  homeTaps: { group: string | null; block: string | null; taps: number; devices: number; avgPosition: number | null; done: number }[];
  prayers: (PrayerRow & { previousStarted: number; previousCompleted: number })[];
  prayerItems: (PrayerRow & { item: string | null; mode: string | null; title: string | null })[];
  prayerExits: { feature: string; mode: string | null; step: string | null; exits: number; avgSeconds: number | null }[];
  prayerHours: { hour: number; completed: number }[];
  onboarding: {
    devices: number;
    screens: { screen: string; devices: number }[];
    steps: { step: string; devices: number }[];
    answers: { step: string; answer: string; devices: number }[];
    choices: { intent: string | null; devices: number }[];
    permissions: { permission: string | null; status: string | null; devices: number }[];
    completed: number;
    signedUp: number;
  };
  accounts: { event: 'sign_in' | 'sign_up'; method: string | null; total: number; accounts: number }[];
  paywall: {
    funnel: { viewed: number; tappedPlan: number; purchased: number; restored: number };
    sources: { source: string; views: number; devices: number; planTaps: number }[];
    plans: { plan: string | null; taps: number }[];
    purchases: { action: string | null; outcome: string | null; product: string | null; total: number; accounts: number }[];
  };
  shares: { channel: string | null; target: string | null; result: string | null; attempts: number; devices: number }[];
  links: { source: string | null; path: string | null; invite: boolean | null; opens: number; devices: number; newDevices: number }[];
  notifications: { kind: string | null; activity: string | null; destination: string | null; opens: number; coldOpens: number; devices: number }[];
  community: { action: string; kind: string | null; total: number; accounts: number; previousTotal: number }[];
  feedFilters: { filter: string | null; total: number }[];
  bible: { searches: number; devices: number; noResults: number; locked: number; avgLength: number | null; avgResults: number | null };
  assistant: { scope: string | null; outcome: string | null; questions: number; accounts: number; followUps: number; avgSeconds: number | null }[];
  whatsNew: { shown: number; closed: number; readToEnd: number; tappedLink: number };
  updates: { shown: number; devices: number; store: number };
  returning: { eligibleDay1: number; day1: number; eligibleWeek1: number; week1: number; eligibleMonth1: number; month1: number };
  cohorts: { cohort: string; devices: number; weeks: number[] }[];
};

/**
 * O caminho do onboarding atual, pela ordem em que a app o mostra (desde a
 * versão a seguir à 1.1.5: cinco passos, a primeira oração antes da conta).
 * Em «Guarde o seu 1.º dia» a pessoa pode seguir sem conta («Agora não»): quem
 * fica por aí não se perdeu, entrou como convidado — ver `onboarding_choice`
 * com `intent: 'guest'`. As versões antigas mostravam outros ecrãs, por isso o
 * funil só faz sentido filtrado por uma versão nova.
 */
export const ONBOARDING_FLOW: { screen: string; label: string }[] = [
  { screen: '/welcome', label: 'Boas-vindas' },
  { screen: '/onboarding/time', label: 'Hora do lembrete' },
  { screen: '/onboarding/permissions/notifications', label: 'Pedido de notificações' },
  { screen: '/onboarding/first-prayer', label: 'Primeira oração' },
  { screen: '/onboarding/choose-path', label: 'Guarde o seu 1.º dia' },
  { screen: '/login', label: 'Ecrã de entrada' },
  { screen: '/onboarding/ready', label: 'Pronto' },
  { screen: '/onboarding/rezar-plus', label: 'Apresentação do Rezar+' },
];

/** Cada passo do onboarding com os aparelhos que lá chegaram e quantos se perderam desde o anterior. */
export function onboardingFunnel(screens: { screen: string; devices: number }[]) {
  const reached = new Map(screens.map((item) => [item.screen, item.devices]));
  let previous: number | null = null;
  return ONBOARDING_FLOW.map(({ screen, label }) => {
    const devices = reached.get(screen) ?? 0;
    const lost = previous === null ? 0 : Math.max(0, previous - devices);
    previous = devices;
    return { screen, label, devices, lost };
  });
}

/** O passo do funil onde se perdem mais aparelhos (ignora passos sem perdas). */
export function biggestDrop(funnel: { label: string; lost: number }[]) {
  return funnel.reduce<{ label: string; lost: number } | null>((worst, step) => (
    step.lost > 0 && (!worst || step.lost > worst.lost) ? step : worst
  ), null);
}

export const audienceName: Record<Audience, string> = {
  guest: 'Sem sessão',
  free: 'Conta gratuita',
  member: 'Membros',
  rezar_plus: 'Rezar+',
};

export const platformName: Record<string, string> = { ios: 'iOS', android: 'Android', web: 'Web' };

export const areaName: Record<string, string> = {
  today: 'Hoje', pray: 'Rezar', community: 'Comunidade', explore: 'Explorar', profile: 'Perfil',
  prayer: 'Orações', novena: 'Novenas', onboarding: 'Onboarding', login: 'Entrar', welcome: 'Boas-vindas',
  digital: 'Rezar+', confession: 'Confissão', intentions: 'Pedidos de oração', 'prayer-intentions': 'Pedidos de oração',
  'share-gospel': 'Partilhar Evangelho', 'share-saint': 'Partilhar santo', 'member-area': 'Área de membro',
  pilgrimage: 'Peregrinações', room: 'Salas de oração', person: 'Perfis', 'reset-password': 'Recuperar palavra-passe',
};

export const prayerName: Record<string, string> = {
  rosary: 'Terço', chaplet: 'Coroas e ladainhas', stations: 'Via-Sacra', adoration: 'Adoração',
  liturgy_hour: 'Liturgia das Horas', readings: 'Leituras do dia', angelus: 'Ângelus',
  immaculate: 'Ofício da Imaculada', prayer: 'Orações', novena: 'Novenas',
};

export const modeName: Record<string, string> = { voice: 'em conversa', read: 'a ler', listen: 'a ouvir' };

export const rosarySetName: Record<string, string> = {
  joyful: 'Gozosos', sorrowful: 'Dolorosos', glorious: 'Gloriosos', luminous: 'Luminosos',
};

export const weekdayName = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];

export const depthBuckets = ['1 ecrã', '2–3', '4–7', '8–15', '16 ou mais'];
export const lengthBuckets = ['Menos de 1 min', '1–5 min', '5–15 min', '15–30 min', 'Mais de 30 min'];

/** "/pray/rosary" → "Rezar · rosary"; "/" → "Hoje". */
export function screenLabel(screen: string) {
  if (screen === '/') return 'Hoje';
  const [area, ...rest] = screen.split('/').filter(Boolean);
  const name = areaName[area] || area;
  return rest.length ? `${name} · ${rest.join('/')}` : name;
}

/** Nome legível de cada terço, coroa, hora, oração ou novena. */
export function prayerItemLabel(row: { feature: string; item: string | null; mode: string | null; title: string | null }) {
  const base = row.title
    || (row.feature === 'rosary' && row.item ? `Mistérios ${rosarySetName[row.item] || row.item}` : null)
    || (row.item && !/^[0-9a-f-]{36}$/i.test(row.item) ? row.item : null)
    || prayerName[row.feature]
    || row.feature;
  return row.mode ? `${base} (${modeName[row.mode] || row.mode})` : base;
}

export function duration(seconds: number | null | undefined) {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) return '—';
  if (seconds < 90) return `${Math.round(seconds)} s`;
  if (seconds < 5400) return `${Math.round(seconds / 60)} min`;
  return `${(seconds / 3600).toFixed(1).replace('.', ',')} h`;
}

// ── Funcionalidades (`public.app_feature_insights`) ─────────────────────────

export type FeatureSection = 'pray' | 'explore' | 'community' | 'member' | 'plus';

export type FeatureRow = {
  feature: string;
  section: FeatureSection;
  label: string;
  users: number;
  previousUsers: number;
  deviceDays: number;
  repeaters: number;
  sessions: number;
  views: number;
  returnEligible: number;
  returned: number;
  daily: number[];
  audiences: Partial<Record<Audience, number>>;
  platforms: Record<string, number>;
  topScreens: { screen: string; views: number; devices: number }[];
  prayer: {
    started: number; completed: number; exited: number; medianSeconds: number | null;
    modes: { mode: string; started: number; completed: number }[];
    exits: { step: string; exits: number }[];
  } | null;
};

export type FeatureInsights = {
  activeDevices: number;
  previousActiveDevices: number;
  baseline: { eligible: number; returned: number };
  pulse: { day: string; dau: number; wau: number; mau: number }[];
  features: FeatureRow[];
};

export const sectionName: Record<FeatureSection, string> = {
  pray: 'Rezar', explore: 'Explorar', community: 'Comunidade', member: 'Membros', plus: 'Rezar+',
};

/** Abaixo disto uma taxa de regresso muda com uma pessoa: não se mostra. */
export const MIN_RETURN_SAMPLE = 5;

export const reach = (row: FeatureRow, activeDevices: number) => share(row.users, activeDevices);
export const repeatRate = (row: FeatureRow) => share(row.repeaters, row.users);
export const daysPerUser = (row: FeatureRow) => (row.users ? row.deviceDays / row.users : null);
export const returnRate = (row: { returned: number; returnEligible: number }) => (
  row.returnEligible >= MIN_RETURN_SAMPLE ? share(row.returned, row.returnEligible) : null
);

/** Pontos percentuais acima (ou abaixo) do regresso médio de todos os aparelhos. */
export function retentionLift(row: FeatureRow, baseline: FeatureInsights['baseline']) {
  const own = returnRate(row);
  const base = returnRate({ returned: baseline.returned, returnEligible: baseline.eligible });
  return own === null || base === null ? null : own - base;
}

export type Quadrant = 'core' | 'niche' | 'tried' | 'low' | 'unused';

export const quadrantInfo: Record<Quadrant, { label: string; hint: string }> = {
  core: { label: 'Essencial', hint: 'Muitos usam e voltam a usar' },
  niche: { label: 'Nicho fiel', hint: 'Poucos usam, mas voltam' },
  tried: { label: 'Experimentada e largada', hint: 'Muitos experimentam, poucos repetem' },
  low: { label: 'Pouco usada', hint: 'Poucos usam e poucos repetem' },
  unused: { label: 'Sem uso', hint: 'Ninguém abriu neste período' },
};

function median(values: number[]) {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

/**
 * Os limites dos quadrantes são as medianas das funcionalidades usadas, não
 * números fixos: "muito usada" quer dizer acima do meio da própria app.
 */
export function quadrantThresholds(rows: FeatureRow[], activeDevices: number) {
  const used = rows.filter((row) => row.users > 0);
  return {
    reach: median(used.map((row) => reach(row, activeDevices) ?? 0)),
    repeat: median(used.map((row) => repeatRate(row) ?? 0)),
  };
}

export function featureQuadrant(row: FeatureRow, activeDevices: number, thresholds: { reach: number; repeat: number }): Quadrant {
  if (row.users === 0) return 'unused';
  const wide = (reach(row, activeDevices) ?? 0) >= thresholds.reach;
  const sticky = (repeatRate(row) ?? 0) >= thresholds.repeat;
  if (wide && sticky) return 'core';
  if (sticky) return 'niche';
  if (wide) return 'tried';
  return 'low';
}

/** As funcionalidades que mais subiram e desceram em utilizadores (ignora as pequenas). */
export function topMovers(rows: FeatureRow[], minUsers = 5, limit = 3) {
  const moves = rows
    .filter((row) => Math.max(row.users, row.previousUsers) >= minUsers && row.previousUsers > 0)
    .map((row) => ({ row, change: change(row.users, row.previousUsers) ?? 0 }))
    .filter((move) => move.change !== 0);
  return {
    up: moves.filter((move) => move.change > 0).sort((a, b) => b.change - a.change).slice(0, limit),
    down: moves.filter((move) => move.change < 0).sort((a, b) => a.change - b.change).slice(0, limit),
  };
}

export type Attention = { id: string; tone: 'good' | 'bad' | 'neutral'; text: string; view: string };

/** `1.10.0` > `1.9.2`; partes que não são números contam como 0. */
export function compareVersions(a: string, b: string) {
  const left = a.split('.').map((part) => Number.parseInt(part, 10) || 0);
  const right = b.split('.').map((part) => Number.parseInt(part, 10) || 0);
  for (let index = 0; index < Math.max(left.length, right.length); index += 1) {
    const diff = (left[index] ?? 0) - (right[index] ?? 0);
    if (diff) return diff;
  }
  return 0;
}

/** Orações em que "acabar" é tocar num botão no fim: quem lê e sai não conta como acabada. */
const MARKED_DONE: Record<string, string> = { readings: 'marcadas como lidas', prayer: 'marcadas como rezadas' };

const ASSISTANT_OK = new Set(['done', 'duplicate']);

const joinLabels = (labels: string[], max = 3) => (
  labels.length > max ? `${labels.slice(0, max).join(', ')} e mais ${labels.length - max}` : labels.join(', ')
);

/**
 * Até seis frases curtas com o que merece atenção, primeiro os problemas, só
 * com amostras que dizem alguma coisa (`minSample` aparelhos, orações ou pesquisas).
 */
export function attentionItems(insights: Insights, features: FeatureInsights, minSample = 10, notifications: NotificationStatus | null = null): Attention[] {
  const items: Attention[] = [];

  // Contas ativas a quem não se consegue avisar de nada.
  if (notifications && notifications.totals.accounts >= minSample) {
    const off = notifications.totals.accounts - notifications.totals.granted;
    if (off > 0) {
      items.push({
        id: 'notifications-off',
        tone: (share(off, notifications.totals.accounts) ?? 0) >= 15 ? 'bad' : 'neutral',
        text: `${off} contas ativas sem notificações (${share(off, notifications.totals.accounts)}%)`,
        view: 'notifications',
      });
    }
  }

  // Funcionalidades que mais subiram e desceram.
  const movers = topMovers(features.features, minSample, 1);
  for (const move of [...movers.up, ...movers.down]) {
    items.push({
      id: `move-${move.row.feature}`,
      tone: move.change > 0 ? 'good' : 'bad',
      text: `${move.row.label}: ${move.change > 0 ? '+' : ''}${move.change}% de utilizadores (${move.row.previousUsers} → ${move.row.users})`,
      view: 'features',
    });
  }

  // A oração que menos se acaba, com o modo e o passo onde mais se sai.
  const weakestPrayer = insights.prayers
    .filter((row) => row.started >= minSample)
    .map((row) => ({ row, rate: share(row.completed, row.started) ?? 0 }))
    .sort((a, b) => a.rate - b.rate)[0];
  if (weakestPrayer && weakestPrayer.rate < 60) {
    const feature = weakestPrayer.row.feature;
    const exit = insights.prayerExits.filter((row) => row.feature === feature).sort((a, b) => b.exits - a.exits)[0];
    const where = exit?.step && exit.exits >= 2 ? `; a maioria sai no passo ${exit.step}${exit.mode ? ` (${modeName[exit.mode] || exit.mode})` : ''}` : '';
    items.push({
      id: `prayer-${feature}`,
      tone: 'bad',
      text: `${prayerName[feature] || feature}: só ${weakestPrayer.rate}% das começadas são ${MARKED_DONE[feature] || 'acabadas'}${where}`,
      view: 'prayers',
    });
  }

  // Onde o onboarding perde mais gente.
  if (insights.onboarding.devices >= minSample) {
    const funnel = onboardingFunnel(insights.onboarding.screens);
    const drop = biggestDrop(funnel);
    const before = drop ? funnel[funnel.findIndex((step) => step.label === drop.label) - 1] : null;
    if (drop && before && before.devices > 0) {
      items.push({
        id: 'onboarding-drop',
        tone: 'bad',
        text: `Onboarding: ${share(drop.lost, before.devices)}% param antes de "${drop.label}"`,
        view: 'journeys',
      });
    }
  }

  // Quem recusa ou salta as notificações deixa de receber os lembretes de oração.
  const permissions = insights.onboarding.permissions.filter((row) => row.permission === 'notifications');
  const answered = permissions.reduce((sum, row) => sum + row.devices, 0);
  const granted = permissions.filter((row) => row.status === 'granted').reduce((sum, row) => sum + row.devices, 0);
  if (answered >= minSample && (share(granted, answered) ?? 0) < 60) {
    items.push({ id: 'notifications', tone: 'bad', text: `Notificações: só ${share(granted, answered)}% aceitam no onboarding`, view: 'journeys' });
  }

  // Pesquisas na Bíblia que não encontram nada.
  const bible = insights.bible;
  const answeredSearches = bible.searches - bible.locked;
  if (answeredSearches >= minSample && (share(bible.noResults, answeredSearches) ?? 0) >= 25) {
    items.push({ id: 'bible', tone: 'bad', text: `Bíblia: ${share(bible.noResults, answeredSearches)}% das pesquisas não dão resultados`, view: 'features' });
  }

  // Perguntas ao assistente sem resposta (erro ou interrompidas).
  const questions = insights.assistant.reduce((sum, row) => sum + row.questions, 0);
  const failed = insights.assistant.filter((row) => !ASSISTANT_OK.has(row.outcome ?? '')).reduce((sum, row) => sum + row.questions, 0);
  if (questions >= minSample && (share(failed, questions) ?? 0) >= 20) {
    items.push({ id: 'assistant', tone: 'bad', text: `Assistente: ${share(failed, questions)}% das perguntas ficam sem resposta`, view: 'features' });
  }

  // Compras que falham.
  const failedPurchases = insights.paywall.purchases
    .filter((row) => row.action === 'subscribe' && (row.outcome === 'failed' || row.outcome === 'error'))
    .reduce((sum, row) => sum + row.total, 0);
  if (failedPurchases >= 3) {
    items.push({ id: 'purchase-failed', tone: 'bad', text: `Rezar+: ${failedPurchases} compras falharam neste período`, view: 'journeys' });
  }

  // Aparelhos ainda numa versão antiga, por plataforma (ajuda a decidir a versão mínima).
  for (const platform of ['ios', 'android']) {
    const rows = insights.versions.filter((row) => row.platform === platform && row.version);
    const total = rows.reduce((sum, row) => sum + row.devices, 0);
    const latest = rows.map((row) => row.version as string).sort(compareVersions).pop();
    if (!latest || total < minSample) continue;
    const behind = rows.filter((row) => row.version !== latest).reduce((sum, row) => sum + row.devices, 0);
    if ((share(behind, total) ?? 0) >= 20) {
      items.push({ id: `versions-${platform}`, tone: 'neutral', text: `${platformName[platform]}: ${share(behind, total)}% dos aparelhos ainda não estão na ${latest}`, view: 'overview' });
    }
  }

  // Muitos experimentam, poucos repetem.
  const thresholds = quadrantThresholds(features.features, features.activeDevices);
  const dropped = features.features
    .filter((row) => row.users >= minSample && featureQuadrant(row, features.activeDevices, thresholds) === 'tried')
    .sort((a, b) => b.users - a.users)[0];
  if (dropped) {
    items.push({
      id: `tried-${dropped.feature}`,
      tone: 'neutral',
      text: `${dropped.label}: ${reach(dropped, features.activeDevices)}% experimentam, só ${repeatRate(dropped)}% voltam noutro dia`,
      view: 'features',
    });
  }

  // A funcionalidade cujos utilizadores mais voltam à app.
  const sticky = features.features
    .map((row) => ({ row, lift: retentionLift(row, features.baseline) }))
    .filter((item): item is { row: FeatureRow; lift: number } => item.lift !== null && item.lift >= 10)
    .sort((a, b) => b.lift - a.lift)[0];
  if (sticky) {
    items.push({ id: `lift-${sticky.row.feature}`, tone: 'good', text: `Quem usa ${sticky.row.label} volta à app ${sticky.lift} pp mais do que a média`, view: 'features' });
  }

  // Funcionalidades que ninguém abriu (só quando há gente suficiente para isso dizer algo).
  const unused = features.features.filter((row) => row.users === 0).map((row) => row.label);
  if (features.activeDevices >= minSample * 3 && unused.length) {
    items.push({ id: 'unused', tone: 'neutral', text: `Sem uso neste período: ${joinLabels(unused)}`, view: 'features' });
  }

  const pay = insights.paywall.funnel;
  if (pay.viewed >= minSample) {
    items.push({ id: 'paywall', tone: 'neutral', text: `Rezar+: ${share(pay.purchased, pay.viewed)}% de quem vê o ecrã de compra compra`, view: 'journeys' });
  }

  const order = { bad: 0, good: 1, neutral: 2 };
  return items.sort((a, b) => order[a.tone] - order[b.tone]).slice(0, 6);
}

/** Média de uma série, para o "aparelhos por dia" do período. */
export const average = (values: number[]) => (values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0);

// ── Notificações (`public.app_notification_status`) ──────────────────────────

/** `unknown_off`: versão antiga sem token de envio (sem permissão, sem saber se recusou). */
export type NotificationState = 'granted' | 'denied' | 'undetermined' | 'unknown_off';

export type NotificationStatus = {
  totals: { accounts: number; granted: number; denied: number; undetermined: number; unknownOff: number; estimated: number; mutedInApp: number };
  byPlatform: { platform: string; version: string | null; accounts: number; granted: number; off: number }[];
  prompts: { source: string; status: string | null; devices: number }[];
  people: {
    userId: string; name: string | null; email: string | null; member: boolean; platform: string; version: string | null;
    state: NotificationState; estimated: boolean; since: string | null; lastSeen: string;
  }[];
};

export const notificationStateName: Record<NotificationState, string> = {
  granted: 'Com notificações',
  denied: 'Recusou',
  undetermined: 'Ainda não decidiu',
  unknown_off: 'Sem permissão',
};

export type InstallSourceRow = {
  campaign: string | null;
  source: string | null;
  medium: string | null;
  platform: string | null;
  devices: number;
};

export type AcquisitionReport = {
  sources: InstallSourceRow[];
  website: Record<string,number|null>;
  origins: [string,number][];
  devices: number;
};
