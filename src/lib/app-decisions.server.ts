import 'server-only';
import type { InsightsFilters } from './app-usage-insights';
import { contactState, type AccountReport, type AppAccount, type DecisionEvent } from './app-decisions';
import type { supabaseServer } from './supabase';

type Database = NonNullable<typeof supabaseServer>;
const lisbon = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Europe/Lisbon',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
export function reportWindow(days: number, now = new Date()) {
  const start = new Date(lisbon.format(now) + 'T00:00:00Z');
  start.setUTCDate(start.getUTCDate() - days + 1);
  const day = start.toISOString().slice(0, 10);
  start.setUTCDate(start.getUTCDate() - 1);
  return {
    buffer: start.toISOString(),
    now: now.toISOString(),
    day,
    includes: (date: string) => lisbon.format(new Date(date)) >= day && Date.parse(date) <= now.getTime(),
  };
}

export async function readDecisionEvents(
  db: Database,
  filters: InsightsFilters,
  names: string[],
  window = reportWindow(filters.days),
) {
  const rows: DecisionEvent[] = [];
  const size = 1000;
  for (let offset = 0; ; offset += size) {
    let query = db
      .from('app_events')
      .select('event,device_id,session_id,user_id,occurred_at,platform,props')
      .in('event', names)
      .eq('is_dev', false)
      .in('platform', ['ios', 'android'])
      .gte('occurred_at', window.buffer)
      .lte('occurred_at', window.now);
    if (filters.platform) query = query.eq('platform', filters.platform);
    if (filters.version) query = query.eq('app_version', filters.version);
    if (filters.audience === 'guest') query = query.is('user_id', null);
    if (filters.audience === 'member') query = query.eq('member', true);
    if (filters.audience === 'rezar_plus') query = query.eq('rezar_plus', true);
    if (filters.audience === 'free')
      query = query.not('user_id', 'is', null).not('member', 'is', true).not('rezar_plus', 'is', true);
    const { data, error } = await query
      .order('occurred_at')
      .order('id')
      .range(offset, offset + size - 1);
    if (error) throw error;
    for (const row of data ?? []) if (window.includes(row.occurred_at)) rows.push(row);
    if ((data?.length ?? 0) < size) return rows;
  }
}

// Auth is accessed only on the dedicated admin report. Never forward User objects or metadata.
export async function accountReport(
  db: Database,
  days: number,
  options: {
    query?: unknown;
    filter?: unknown;
    page?: unknown;
    reveal?: unknown;
  },
): Promise<AccountReport> {
  const window = reportWindow(days);
  const events = await readDecisionEvents(
    db,
    { days, audience: null, version: null, platform: null, dev: false },
    ['sign_up'],
    window,
  );
  const signups = new Set(events.map((row) => row.user_id).filter(Boolean));
  const candidates = new Map<string, AppAccount>();
  for (let page = 1; ; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 500 });
    if (error) throw error;
    for (const u of data.users) {
      if (u.is_anonymous || u.deleted_at || !window.includes(u.created_at)) continue;
      const event = signups.has(u.id);
      const code = u.user_metadata?.signup_source === 'app_email_code';
      if (!event && !code) continue;
      const name = u.user_metadata?.full_name ?? u.user_metadata?.name;
      candidates.set(u.id, {
        id: u.id,
        created: u.created_at,
        name: typeof name === 'string' && !name.includes('@') ? name.slice(0, 80) : '',
        provider: String(u.app_metadata?.provider ?? ''),
        email: u.email?.trim().toLowerCase() ?? '',
        evidence: event && code ? 'both' : code ? 'code' : 'event',
        verified: !!u.email_confirmed_at,
        consent: 'unknown',
      });
    }
    if (!data.nextPage && data.users.length < 500) break;
  }
  const accounts = [...candidates.values()].sort((a, b) => Date.parse(b.created) - Date.parse(a.created));
  const emails = [...new Set(accounts.map((r) => r.email).filter(Boolean))];
  const states = new Map<string, string>();
  const suppressed = new Set<string>();
  for (let i = 0; i < emails.length; i += 40) {
    const batch = emails.slice(i, i + 40);
    const [crm, blocks] = await Promise.all([
      db.from('marketing_contacts').select('normalized_email,consent_state').in('normalized_email', batch),
      db.from('marketing_suppression_list').select('normalized_email').in('normalized_email', batch),
    ]);
    if (crm.error || blocks.error) throw crm.error || blocks.error;
    for (const row of crm.data) states.set(row.normalized_email, row.consent_state);
    for (const row of blocks.data) suppressed.add(row.normalized_email);
  }
  for (const account of accounts) {
    const email = account.email;
    account.consent = contactState(states.get(email), suppressed.has(email));
  }
  const review = (a: AppAccount) => a.verified && !!a.email && a.consent === 'explicit';
  const query = typeof options.query === 'string' ? options.query.trim().toLowerCase().slice(0, 120) : '';
  const matches = accounts.filter((a) => {
    if (query && !a.name.toLowerCase().includes(query) && !a.email.includes(query)) return false;
    switch (options.filter) {
      case 'review':
        return review(a);
      case 'suppressed':
        return a.consent === 'suppressed';
      case 'pending':
        return !a.verified;
      case 'both':
        return a.evidence === 'both';
      default:
        return true;
    }
  });
  const pages = Math.max(1, Math.ceil(matches.length / 20));
  const page =
    typeof options.page === 'number' && Number.isInteger(options.page) ? Math.min(pages, Math.max(1, options.page)) : 1;
  let revealed: string | null = null;
  const visible = matches.slice((page - 1) * 20, page * 20).map((a) => {
    if (a.id === options.reveal && a.email) {
      revealed = a.id;
      return a;
    }
    return { ...a, email: a.email ? a.email[0] + '•••@' + a.email.split('@').pop() : '' };
  });
  return {
    accounts: visible,
    total: accounts.length,
    verified: accounts.filter((a) => a.verified).length,
    review: accounts.filter(review).length,
    suppressed: accounts.filter((a) => a.consent === 'suppressed').length,
    unidentified: events.filter((e) => !e.user_id).length,
    matches: matches.length,
    pages,
    page,
    revealed,
  };
}
