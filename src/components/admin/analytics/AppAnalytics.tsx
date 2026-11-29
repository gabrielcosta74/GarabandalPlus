'use client';

import { useEffect, useState } from 'react';
import useSWR from 'swr';
import { RefreshCw } from 'lucide-react';
import AdminLayout from '../AdminLayout';
import { getBrowserAccessToken } from '../../../lib/supabase-browser';
import {
  AUDIENCES, PERIODS, audienceName, average, change, compareVersions, insightsQuery, platformName, share,
  type FeatureInsights, type Insights, type InsightsFilters, type InstallSourceRow, type NotificationStatus,
} from '../../../lib/app-usage-insights';
import AppActivityChart, { ACTIVITY_METRICS, chartCaptions, type ActivityMetric } from './AppActivityChart';
import { AcquisitionView, NotificationsDashboard, RetentionView, UsageView, ViewAction } from './AppDecisionViews';
import { DataTable, Empty, Panel, RankedBars, Stat } from './app-dashboard-ui';
import { fmt, fmtPct, shortDay } from './primitives';
import styles from './app-analytics.module.css';

const tabs = [
  { key: 'overview', title: 'Visão geral' },
  { key: 'features', title: 'Utilização' },
  { key: 'retention', title: 'Retenção e primeiros passos' },
  { key: 'growth', title: 'Aquisição e partilhas' },
  { key: 'notifications', title: 'Notificações e dispositivos' },
] as const;

type View = (typeof tabs)[number]['key'] | 'screens' | 'prayers';
type Report = { insights: Insights; features: FeatureInsights; notifications: NotificationStatus | null; generatedAt: string; filters: InsightsFilters };
type DeviceReport = {
  totals: { installations: number; activeDevices7d: number; activeDevices30d: number; activePeople7d: number; activePeople30d: number };
  platforms: { platform: string; count: number }[];
};

const initialFilters: InsightsFilters = { days: 30, platform: null, audience: null, version: null, dev: false };
const periodNames: Record<number, string> = { 7: '7 dias', 30: '30 dias', 90: '90 dias', 180: '6 meses', 365: '1 ano' };

async function fetchReport<T>(url: string): Promise<T> {
  const token = await getBrowserAccessToken();
  if (!token) throw new Error('Inicie sessão para consultar as métricas da app.');
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' });
  const body = await res.json();
  if (!res.ok) throw new Error(body.error || 'Não foi possível carregar as métricas da app.');
  return body;
}

function readView(): { page: View; feature: string | null } {
  const [page, feature] = window.location.hash.slice(1).split(':');
  if (page === 'journeys') return { page: 'retention', feature: null };
  if (page === 'screens' || page === 'prayers' || tabs.some((tab) => tab.key === page)) {
    return { page: page as View, feature: page === 'features' ? feature ?? null : null };
  }
  return { page: 'overview', feature: null };
}

function Overview({ report, navigate }: { report: Report; navigate: (page: View, feature?: string) => void }) {
  const { insights, features } = report;
  const [metric, setMetric] = useState<ActivityMetric>('reach');
  const current = insights.totals.current;
  if (!current || !current.devices) return <Empty>Sem atividade para os filtros selecionados.</Empty>;

  const firstSeen = current.newDevices;
  const known = Math.max(0, current.devices - firstSeen);
  const top = [...features.features].filter((row) => row.users > 0).sort((a, b) => b.users - a.users).slice(0, 5);
  const repeatLeader = features.features.filter((row) => row.users >= 10 && row.repeaters > 0).sort((a, b) => b.repeaters - a.repeaters)[0];
  const notes = insights.returning;
  const completeDays = insights.daily.slice(0, -1);
  const lastCompleteDay = completeDays.at(-1)?.day;
  const lastWeek = completeDays.slice(-7);
  const precedingWeek = completeDays.slice(-14, -7);
  const weekDelta = precedingWeek.length === 7
    ? change(average(lastWeek.map((row) => row.devices)), average(precedingWeek.map((row) => row.devices)))
    : null;
  const weekFirstSeen = lastWeek.reduce((count, row) => count + row.newDevices, 0);
  const lastPulse = features.pulse.find((row) => row.day === lastCompleteDay);
  const previousPulse = features.pulse.find((row) => row.day === completeDays.at(-8)?.day);
  const reachDelta = lastPulse ? change(lastPulse.wau, previousPulse?.wau) : null;
  const summary = [
    { label: 'Ativos em 7 dias', value: lastPulse?.wau, detail: reachDelta === null ? 'Até ao último dia completo' : `${reachDelta > 0 ? '+' : ''}${fmt(reachDelta)}% face aos 7 dias anteriores` },
    { label: 'Ativos em 30 dias', value: lastPulse?.mau, detail: 'Até ao último dia completo' },
    { label: 'Primeira atividade', value: firstSeen, detail: 'No período selecionado' },
    { label: 'Já observados', value: known, detail: 'No período selecionado' },
  ];

  return (
    <div className="space-y-4">
      <Panel title="Crescimento da app" detail={lastCompleteDay ? `Até ${shortDay(lastCompleteDay)} · hora de Lisboa` : 'Ainda não há dias completos neste período'}
        action={<div className={styles.metricTabs} role="group" aria-label="Métrica do gráfico">
          {Object.entries(ACTIVITY_METRICS).map(([key, label]) => (
            <button type="button" key={key} aria-pressed={metric === key} onClick={() => setMetric(key as ActivityMetric)}>{label}</button>
          ))}
        </div>}>
        <dl className={styles.strip}>
          {summary.map((item) => (
            <div key={item.label}>
              <dt className={styles.caption}>{item.label}</dt>
              <dd className={styles.statNumber + ' my-1.5 tabular-nums'}>{fmt(item.value)}</dd>
              <dd className={styles.caption}>{item.detail}</dd>
            </div>
          ))}
        </dl>
        {completeDays.length ? <>
          <AppActivityChart daily={completeDays} pulse={features.pulse} metric={metric} />
          <p className={styles.caption + ' mt-3 text-center'}>{chartCaptions[metric]} O gráfico usa dias completos.</p>
        </> : <div className="mt-4"><Empty /></div>}
      </Panel>
      <Panel title="Resumo do período">
        <div className="grid gap-4 md:grid-cols-3">
          <div>
            <p className="text-sm font-medium">Atividade diária</p>
            <p className={styles.caption + ' my-1'}>{weekDelta !== null
              ? `${weekDelta > 0 ? '+' : ''}${fmt(weekDelta)}% na média diária de aparelhos ativos face aos 7 dias completos anteriores. ${fmt(weekFirstSeen)} aparelhos tiveram a primeira atividade nos últimos 7 dias completos.`
              : `${fmt(firstSeen)} dos ${fmt(current.devices)} aparelhos tiveram a primeira atividade observada neste período.`}</p>
            <ViewAction onClick={() => navigate('growth')}>Ver aquisição</ViewAction>
          </div>
          <div>
            <p className="text-sm font-medium">Regresso após a primeira visita</p>
            <p className={styles.caption + ' my-1'}>{notes.eligibleWeek1 ? `${fmt(notes.week1)} de ${fmt(notes.eligibleWeek1)} aparelhos elegíveis voltaram nos 7 dias seguintes.` : 'Ainda não passou tempo suficiente para medir o regresso em 7 dias.'}</p>
            <ViewAction onClick={() => navigate('retention')}>Ver retenção</ViewAction>
          </div>
          {repeatLeader && <div>
            <p className="text-sm font-medium">Funcionalidade mais repetida</p>
            <p className={styles.caption + ' my-1'}>{fmt(repeatLeader.repeaters)} de {fmt(repeatLeader.users)} aparelhos usaram {repeatLeader.label} em mais de um dia.</p>
            <ViewAction onClick={() => navigate('features', repeatLeader.feature)}>Ver funcionalidade</ViewAction>
          </div>}
        </div>
      </Panel>
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Funcionalidades com maior alcance" detail="Aparelhos distintos que abriram um ecrã ou executaram uma ação associada." action={<ViewAction onClick={() => navigate('features')}>Ver todas</ViewAction>}>
          <RankedBars label="Alcance das funcionalidades" rows={top.map((row) => ({ label: row.label, value: row.users, detail: fmtPct(share(row.users, current.devices)) }))} />
        </Panel>
        <Panel title="Ações e público">
          <dl className="mb-4 grid grid-cols-2 gap-3 rounded-lg bg-[#f3f6f4] p-3">
            <div><dt className={styles.caption}>Orações concluídas</dt><dd className="text-xl font-bold">{fmt(current.prayersCompleted)}</dd></div>
            <div><dt className={styles.caption}>Ações na comunidade</dt><dd className="text-xl font-bold">{fmt(current.communityActions)}</dd></div>
          </dl>
          <RankedBars label="Atividade por tipo de público" rows={insights.audiences.map((row) => ({ label: audienceName[row.audience], value: row.devices }))} />
          <p className={styles.caption + ' mt-3'}>Um aparelho pode aparecer em mais de um grupo ao iniciar sessão ou mudar de estatuto.</p>
        </Panel>
      </div>
    </div>
  );
}

function DeviceHistory({ data, error }: { data: DeviceReport | undefined; error: boolean }) {
  return (
    <Panel title="Histórico de dispositivos ligados a contas" detail="O registo serve para acompanhar dispositivos e notificações. Estes totais têm períodos próprios e abrangem todas as plataformas.">
      {data ? <>
        <dl className="mb-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {[
            ['Registos de dispositivo', data.totals.installations],
            ['Dispositivos ativos em 30 dias', data.totals.activeDevices30d],
            ['Contas ativas em 30 dias', data.totals.activePeople30d],
          ].map(([label, value]) => <div key={label}><dt className={styles.caption}>{label}</dt><dd className="mt-1 text-2xl font-bold">{fmt(Number(value))}</dd></div>)}
        </dl>
        <DataTable label="Dispositivos registados por plataforma" headers={['Plataforma', 'Registos']}>
          {data.platforms.map((row) => <tr key={row.platform}><td>{platformName[row.platform] ?? row.platform}</td><td>{fmt(row.count)}</td></tr>)}
        </DataTable>
      </> : <Empty>{error ? 'Não foi possível carregar o histórico de dispositivos.' : 'A carregar o histórico de dispositivos…'}</Empty>}
    </Panel>
  );
}

export default function AppAnalytics({ fontClassName }: { fontClassName: string }) {
  const [filters, setFilters] = useState<InsightsFilters>(initialFilters);
  const [selection, setSelection] = useState<{ page: View; feature: string | null }>({ page: 'overview', feature: null });
  const { page, feature } = selection;

  useEffect(() => {
    const sync = () => setSelection(readView());
    sync();
    window.addEventListener('hashchange', sync);
    return () => window.removeEventListener('hashchange', sync);
  }, []);

  function navigate(next: View, selected?: string) {
    setSelection({ page: next, feature: selected ?? null });
    window.history.replaceState(window.history.state, '', '#' + (selected ? next + ':' + selected : next));
  }

  const query = insightsQuery(filters);
  const { data, error, isValidating, mutate } = useSWR('/api/admin/app-usage?' + query, fetchReport<Report>, { revalidateOnFocus: false });
  const sources = useSWR(page === 'growth' ? '/api/admin/app-usage?report=origens&' + query : null, fetchReport<{ sources: InstallSourceRow[] }>, { revalidateOnFocus: false });
  const devices = useSWR(page === 'notifications' ? '/api/admin/app-metrics?days=30' : null, fetchReport<DeviceReport>, { revalidateOnFocus: false });
  const versions = [...(data?.insights.options.versions ?? [])].sort((a, b) => compareVersions(b.version, a.version)).map((row) => row.version);
  if (filters.version && !versions.includes(filters.version)) versions.unshift(filters.version);
  const usageView = page === 'features' || page === 'screens' || page === 'prayers';
  const insights = data?.insights;

  return (
    <AdminLayout title="App móvel">
      <div className={styles.dashboard + ' space-y-4 ' + fontClassName} aria-busy={isValidating && !data}>
        <header className={styles.header}>
          <div>
            <h2>Análise da app</h2>
            <p className={styles.caption + ' mt-2'}>{insights ? `${shortDay(insights.meta.from)} a ${shortDay(insights.meta.to)} · ${filters.platform ? platformName[filters.platform] : 'iOS e Android'}` : 'Atividade e retenção na app móvel'}</p>
          </div>
          <div className={styles.controls}>
            <select className={styles.control} aria-label="Período" value={filters.days} onChange={(e) => setFilters({ ...filters, days: Number(e.target.value) })}>
              {PERIODS.map((days) => <option value={days} key={days}>{periodNames[days]}</option>)}
            </select>
            <select className={styles.control} aria-label="Plataforma" value={filters.platform ?? ''} onChange={(e) => setFilters({ ...filters, platform: e.target.value as InsightsFilters['platform'] || null })}>
              <option value="">Todas as plataformas</option><option value="ios">iOS</option><option value="android">Android</option>
            </select>
            <select className={styles.control} aria-label="Versão" value={filters.version ?? ''} onChange={(e) => setFilters({ ...filters, version: e.target.value || null })}>
              <option value="">Todas as versões</option>
              {versions.map((version) => <option key={version} value={version}>{version}</option>)}
            </select>
            <select className={styles.control} aria-label="Público" value={filters.audience ?? ''} onChange={(e) => setFilters({ ...filters, audience: e.target.value as InsightsFilters['audience'] || null })}>
              <option value="">Todo o público</option>
              {AUDIENCES.map((audience) => <option value={audience} key={audience}>{audienceName[audience]}</option>)}
            </select>
          </div>
        </header>
        <nav className={styles.nav} aria-label="Vistas de análise da app">
          {tabs.map(({ key, title }) => (
            <button type="button" key={key} aria-current={page === key || (key === 'features' && usageView) ? 'page' : undefined} onClick={() => navigate(key)}>
              {title}
            </button>
          ))}
        </nav>

        {error ? <div role="alert" className={styles.panel}>
          <p className="text-sm">{error.message}</p>
          <button type="button" className={styles.action + ' mt-2'} onClick={() => void mutate()}>Tentar novamente</button>
        </div> : !data || !insights ? (
          <div role="status" className="space-y-4">
            <span className="sr-only">A carregar análise da app…</span>
            <div aria-hidden="true" className="grid grid-cols-2 gap-3 xl:grid-cols-4">
              {[0, 1, 2, 3].map((index) => <div key={index} className="h-24 animate-pulse rounded-2xl border border-[#dfe6e0] bg-white" />)}
            </div>
            <div aria-hidden="true" className="h-72 animate-pulse rounded-2xl border border-[#dfe6e0] bg-white" />
          </div>
        ) : (
          <>
            {page === 'overview' && <Overview report={data} navigate={navigate} />}
            {usageView && <UsageView key={page} view={page} insights={insights} features={data.features} selected={feature}
              onView={navigate} onSelect={(selected) => navigate('features', selected ?? undefined)} />}
            {page === 'retention' && <RetentionView insights={insights} version={filters.version} selectVersion={(version) => setFilters({ ...filters, version })} />}
            {page === 'growth' && <AcquisitionView insights={insights} sources={sources.data?.sources} sourcesError={!!sources.error} />}
            {page === 'notifications' && <>
              <NotificationsDashboard insights={insights} status={data.notifications} />
              <DeviceHistory data={devices.data} error={!!devices.error} />
            </>}
            <footer className={styles.caption + ' flex flex-wrap items-center justify-between gap-2 pt-1'}>
              <span>Eventos de produção · Dias no fuso de Lisboa · Primeira atividade observada nos filtros selecionados</span>
              <button type="button" className={styles.action + ' inline-flex items-center gap-1.5'} disabled={isValidating} onClick={() => {
                void mutate();
                if (page === 'growth') void sources.mutate();
                if (page === 'notifications') void devices.mutate();
              }}><RefreshCw size={13} aria-hidden /> {isValidating ? 'A atualizar…' : 'Atualizar'}</button>
            </footer>
          </>
        )}
      </div>
    </AdminLayout>
  );
}
