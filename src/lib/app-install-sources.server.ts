import 'server-only';
import { type InsightsFilters, type InstallSourceRow } from './app-usage-insights';
import { supabaseServer } from './supabase';

const lisbonDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Lisbon', year: 'numeric', month: '2-digit', day: '2-digit' });

export async function appInstallSources(db: NonNullable<typeof supabaseServer>, filters: InsightsFilters) {
  const now = new Date();
  const start = new Date(lisbonDay.format(now) + 'T00:00:00Z');
  start.setUTCDate(start.getUTCDate() - filters.days + 1);
  const startDay = start.toISOString().slice(0, 10);
  // Query a small buffer around midnight and apply Lisbon dates to handle DST.
  start.setUTCDate(start.getUTCDate() - 1);
  const seen = new Set<string>();
  const grouped = new Map<string, InstallSourceRow>();
  const pageSize = 1000;

  for (let offset = 0; ; offset += pageSize) {
    let query = db.from('app_events')
      .select('device_id, occurred_at, platform, props')
      .eq('event', 'install_source')
      .eq('is_dev', false)
      .gte('occurred_at', start.toISOString())
      .lte('occurred_at', now.toISOString());
    if (filters.platform) query = query.eq('platform', filters.platform);
    if (filters.version) query = query.eq('app_version', filters.version);
    if (filters.audience === 'guest') query = query.is('user_id', null);
    if (filters.audience === 'member') query = query.eq('member', true);
    if (filters.audience === 'rezar_plus') query = query.eq('rezar_plus', true);
    if (filters.audience === 'free') {
      query = query.not('user_id', 'is', null).not('member', 'is', true).not('rezar_plus', 'is', true);
    }
    const { data, error } = await query.order('occurred_at').order('id').range(offset, offset + pageSize - 1);
    if (error) throw error;
    for (const row of data ?? []) {
      if (!row.device_id || seen.has(row.device_id) || lisbonDay.format(new Date(row.occurred_at)) < startDay) continue;
      seen.add(row.device_id);
      const source = typeof row.props?.source === 'string' ? row.props.source : null;
      const medium = typeof row.props?.medium === 'string' ? row.props.medium : null;
      const platform = row.platform;
      const key = JSON.stringify([source, medium, platform]);
      const existing = grouped.get(key);
      if (existing) existing.devices += 1;
      else grouped.set(key, { source, medium, platform, devices: 1 });
    }
    if ((data?.length ?? 0) < pageSize) break;
  }

  return [...grouped.values()].sort((a, b) => b.devices - a.devices);
}
