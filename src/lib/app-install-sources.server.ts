import 'server-only';
import type { InsightsFilters, InstallSourceRow } from './app-usage-insights';
import type { supabaseServer } from './supabase';
import { readDecisionEvents, reportWindow } from './app-decisions.server';

export async function appInstallSources(db: NonNullable<typeof supabaseServer>, filters: InsightsFilters) {
  const events = await readDecisionEvents(db, filters, ['install_source']);
  const seen = new Set<string>();
  const grouped = new Map<string, InstallSourceRow>();
  const value = (v: unknown) => (typeof v === 'string' && /^[a-z0-9_.-]{1,40}$/i.test(v) ? v : null);
  for (const { device_id, platform, props } of events) {
    if (seen.has(device_id)) continue;
    seen.add(device_id);
    const source = value(props.source),
      medium = value(props.medium),
      campaign = value(props.campaign);
    const key = JSON.stringify([source, medium, campaign, platform]);
    const existing = grouped.get(key);
    if (existing) existing.devices += 1;
    else grouped.set(key, { source, medium, campaign, platform, devices: 1 });
  }
  return [...grouped.values()].sort((a, b) => b.devices - a.devices);
}

// Site counters have no app version or account segment. Restrict them only by Lisbon dates.
export async function acquisitionReport(db: NonNullable<typeof supabaseServer>, filters: InsightsFilters) {
  const window = reportWindow(filters.days);
  const counters = [
    'app_promo_shown',
    'app_promo_click',
    'app_link_click',
    'invite_landing_viewed',
    'invite_accept_clicked',
  ] as const;
  const [sources, shares, counts] = await Promise.all([
    appInstallSources(db, filters),
    readDecisionEvents(db, filters, ['share']),
    Promise.all(
      counters.map(async (name) => {
        const { count, error } = await db
          .from('site_events')
          .select('name', { count: 'exact', head: true })
          .eq('name', name)
          .gte('created_at', window.day + ' 00:00:00 Europe/Lisbon')
          .lte('created_at', window.now);
        return [name, error ? null : count] as const;
      }),
    ),
  ]);
  const origins = new Map<string, number>();
  for (const { props } of shares) {
    const source = typeof props.source === 'string' && /^\/[a-z_/\-]{0,40}$/i.test(props.source) ? props.source : null;
    if (source) origins.set(source, (origins.get(source) ?? 0) + 1);
  }
  return {
    sources,
    website: Object.fromEntries(counts),
    origins: [...origins].sort((a, b) => b[1] - a[1]),
    devices: new Set(shares.map((s) => s.device_id)).size,
  };
}
