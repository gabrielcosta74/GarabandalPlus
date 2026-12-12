"use client";

import { useEffect, useState } from "react";
import useSWR from "swr";
import { WeekView, Signals, type Weeks } from "./WeekView";
import { StoreView } from "./StoreView";
import type { StoreData } from "../../../lib/app-store-metrics";
import {
  Activity,
  Download,
  LayoutGrid,
  Repeat2,
  Share2,
  Users,
  Bell,
  Gem,
  SlidersHorizontal,
  RefreshCw,
} from "lucide-react";
import AdminLayout from "../AdminLayout";
import { getBrowserAccessToken } from "../../../lib/supabase-browser";
import {
  AUDIENCES,
  PERIODS,
  audienceName,
  retentionLift,
  repeatRate,
  compareVersions,
  insightsQuery,
  platformName,
  share,
  type FeatureInsights,
  type Insights,
  type InsightsFilters,
  type AcquisitionReport,
  type NotificationStatus,
} from "../../../lib/app-usage-insights";
import AppActivityChart, {
  ACTIVITY_METRICS,
  chartCaptions,
  type ActivityMetric,
} from "./AppActivityChart";
import {
  AcquisitionView,
  NotificationsDashboard,
  RetentionView,
  UsageView,
  ViewAction,
} from "./AppDecisionViews";
import { DataTable, Empty, Panel } from "./app-dashboard-ui";
import { Accounts, Activation, Paywall } from "./Decisions";
import type {
  PaywallReport,
  RetentionReport,
} from "../../../lib/app-decisions";
import { fmt, fmtPct, shortDay } from "./primitives";
import styles from "./app-analytics.module.css";

const tabs = [
  { key: "overview", title: "Visão geral", icon: LayoutGrid },
  { key: "features", title: "Utilização", icon: Activity },
  { key: "retention", title: "Retenção", icon: Repeat2 },
  { key: "stores", title: "Downloads", icon: Download },
  { key: "growth", title: "Aquisição e partilhas", icon: Share2 },
  { key: "rezar", title: "Rezar+", icon: Gem },
  { key: "accounts", title: "Contas da app", icon: Users },
  { key: "notifications", title: "Notificações", icon: Bell },
] as const;

type View = (typeof tabs)[number]["key"] | "screens" | "prayers";
type Report = {
  insights: Insights;
  features: FeatureInsights;
  notifications: NotificationStatus | null;
  generatedAt: string;
  filters: InsightsFilters;
};
type DeviceReport = {
  totals: {
    installations: number;
    activeDevices7d: number;
    activeDevices30d: number;
    activePeople7d: number;
    activePeople30d: number;
  };
  platforms: { platform: string; count: number }[];
};

const initialFilters: InsightsFilters = {
  days: 30,
  platform: null,
  audience: null,
  version: null,
  dev: false,
};
const periodNames: Record<number, string> = {
  7: "7 dias",
  30: "30 dias",
  90: "90 dias",
  180: "6 meses",
  365: "1 ano",
};

async function fetchReport<T>(url: string): Promise<T> {
  const token = await getBrowserAccessToken();
  if (!token)
    throw new Error("Inicie sessão para consultar as métricas da app.");
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  const body = await res.json();
  if (!res.ok)
    throw new Error(
      body.error || "Não foi possível carregar as métricas da app.",
    );
  return body;
}

function readView(): { page: View; feature: string | null } {
  const [page, feature] = window.location.hash.slice(1).split(":");
  if (page === "journeys") return { page: "retention", feature: null };
  if (
    page === "screens" ||
    page === "prayers" ||
    tabs.some((tab) => tab.key === page)
  ) {
    return {
      page: page as View,
      feature: page === "features" ? (feature ?? null) : null,
    };
  }
  return { page: "overview", feature: null };
}

function Overview({
  report,
  navigate,
  weeks,
}: {
  report: Report;
  navigate: (page: View, feature?: string) => void;
  weeks?: Weeks;
}) {
  const { insights, features } = report;
  const [metric, setMetric] = useState<ActivityMetric>("devices");
  const current = insights.totals.current;
  const complete = insights.daily.slice(0, -1);
  const top = features.features
    .filter((f) => f.users > 0)
    .sort((a, b) => b.users - a.users)
    .slice(0, 6);
  if (!current?.devices)
    return <Empty>Sem atividade para os filtros selecionados.</Empty>;
  return (
    <div className="space-y-5">
      <div className={styles.mainGrid}>
        <Panel
          title="Evolução da atividade"
          detail="Dias completos no período selecionado"
          action={
            <div className={styles.metricTabs}>
              {Object.entries(ACTIVITY_METRICS).map(([key, title]) => (
                <button
                  type="button"
                  aria-pressed={metric === key}
                  key={key}
                  onClick={() => setMetric(key as ActivityMetric)}
                >
                  {title}
                </button>
              ))}
            </div>
          }
        >
          {complete.length ? (
            <AppActivityChart
              daily={complete}
              pulse={features.pulse}
              metric={metric}
            />
          ) : (
            <Empty />
          )}
          <p className={styles.caption + " mt-3"}>{chartCaptions[metric]}</p>
        </Panel>
        <Panel
          title="O que investigar"
          detail="Comparação semanal · toque para explorar"
        >
          <Signals weeks={weeks} go={navigate} />
        </Panel>
      </div>
      <Panel
        title="Que funcionalidades se destacam no regresso à app?"
        detail="Funcionalidades com mais alcance no período. A última coluna compara o regresso à app nos 7 dias seguintes com a média geral."
        action={
          <ViewAction onClick={() => navigate("features")}>
            Explorar utilização
          </ViewAction>
        }
      >
        <DataTable
          label="Alcance e frequência"
          headers={[
            "Funcionalidade",
            "Aparelhos",
            "Alcance",
            "Usaram em ≥2 dias",
            "Regresso vs. média",
          ]}
        >
          {top.map((f) => {
            const lift = retentionLift(f, features.baseline);
            const reach = share(f.users, features.activeDevices);
            return (
              <tr key={f.feature}>
                <td>
                  <button
                    className={styles.action}
                    onClick={() => navigate("features", f.feature)}
                  >
                    {f.label}
                  </button>
                </td>
                <td>{fmt(f.users)}</td>
                <td>
                  <div className={styles.reach}>
                    <div className={styles.meter}>
                      <i style={{ width: (reach ?? 0) + "%" }} />
                    </div>
                    {fmtPct(reach)}
                  </div>
                </td>
                <td>
                  {fmt(f.repeaters)}{" "}
                  <span className={styles.caption}>
                    · {fmtPct(repeatRate(f))}
                  </span>
                </td>
                <td>
                  {lift === null ? (
                    "—"
                  ) : (
                    <span className={styles.delta} data-sign={Math.sign(lift)}>
                      {lift > 0 ? "+" : ""}
                      {fmt(lift)} pp
                    </span>
                  )}
                </td>
              </tr>
            );
          })}
        </DataTable>
        <p className={styles.caption + " mt-3"}>
          O regresso pode acontecer noutra funcionalidade. A diferença é uma
          associação e só aparece com pelo menos cinco aparelhos elegíveis.
        </p>
      </Panel>
    </div>
  );
}

function DeviceHistory({
  data,
  error,
}: {
  data: DeviceReport | undefined;
  error: boolean;
}) {
  return (
    <Panel
      title="Histórico de dispositivos ligados a contas"
      detail="O registo serve para acompanhar dispositivos e notificações. Estes totais têm períodos próprios e abrangem todas as plataformas."
    >
      {data?.totals && data.platforms ? (
        <>
          <dl className="mb-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
            {[
              ["Registos de dispositivo", data.totals.installations],
              ["Dispositivos ativos em 30 dias", data.totals.activeDevices30d],
              ["Contas ativas em 30 dias", data.totals.activePeople30d],
            ].map(([label, value]) => (
              <div key={label}>
                <dt className={styles.caption}>{label}</dt>
                <dd className="mt-1 text-2xl font-bold">
                  {fmt(Number(value))}
                </dd>
              </div>
            ))}
          </dl>
          <DataTable
            label="Dispositivos registados por plataforma"
            headers={["Plataforma", "Registos"]}
          >
            {data.platforms.map((row) => (
              <tr key={row.platform}>
                <td>{platformName[row.platform] ?? row.platform}</td>
                <td>{fmt(row.count)}</td>
              </tr>
            ))}
          </DataTable>
        </>
      ) : (
        <Empty>
          {error || data
            ? "Não foi possível carregar o histórico de dispositivos."
            : "A carregar o histórico de dispositivos…"}
        </Empty>
      )}
    </Panel>
  );
}

export default function AppAnalytics({
  fontClassName,
}: {
  fontClassName: string;
}) {
  const [filters, setFilters] = useState<InsightsFilters>(initialFilters);
  const [selection, setSelection] = useState<{
    page: View;
    feature: string | null;
  }>({ page: "overview", feature: null });
  const { page, feature } = selection;

  useEffect(() => {
    const sync = () => setSelection(readView());
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);

  function navigate(next: View, selected?: string) {
    setSelection({ page: next, feature: selected ?? null });
    window.history.replaceState(
      window.history.state,
      "",
      "#" + (selected ? next + ":" + selected : next),
    );
  }

  const query = insightsQuery(filters);
  const globalOnly = page === "accounts" || page === "stores";
  const weekly = useSWR(
    page === "overview" ? "/api/admin/app-usage?report=weekly&" + query : null,
    fetchReport<Weeks>,
    { revalidateOnFocus: false },
  );
  const stores = useSWR(
    page === "stores"
      ? "/api/admin/app-usage?report=stores&days=" + filters.days
      : null,
    fetchReport<StoreData>,
    { revalidateOnFocus: false },
  );
  const { data, error, isValidating, mutate } = useSWR(
    globalOnly ? null : "/api/admin/app-usage?" + query,
    fetchReport<Report>,
    { revalidateOnFocus: false },
  );
  const paywall = useSWR(
    page === "rezar" ? "/api/admin/app-usage?report=rezar&" + query : null,
    fetchReport<PaywallReport>,
    { revalidateOnFocus: false },
  );
  const activation = useSWR(
    page === "retention"
      ? "/api/admin/app-usage?report=retencao&" + query
      : null,
    fetchReport<RetentionReport>,
    { revalidateOnFocus: false },
  );
  const sources = useSWR(
    page === "growth" ? "/api/admin/app-usage?report=origens&" + query : null,
    fetchReport<AcquisitionReport>,
    { revalidateOnFocus: false },
  );
  const devices = useSWR(
    page === "notifications" ? "/api/admin/app-metrics?days=30" : null,
    fetchReport<DeviceReport>,
    { revalidateOnFocus: false },
  );
  const versions = [...(data?.insights.options.versions ?? [])]
    .sort((a, b) => compareVersions(b.version, a.version))
    .map((row) => row.version);
  if (filters.version && !versions.includes(filters.version))
    versions.unshift(filters.version);
  const usageView =
    page === "features" || page === "screens" || page === "prayers";
  const insights = data?.insights;
  function refresh() {
    if (page === "stores") return void stores.mutate();
    void mutate();
    if (page === "overview") void weekly.mutate();
    if (page === "rezar") void paywall.mutate();
    if (page === "retention") void activation.mutate();
    if (page === "growth") void sources.mutate();
    if (page === "notifications") void devices.mutate();
  }

  return (
    <AdminLayout title="App móvel">
      <div
        className={styles.dashboard + " space-y-4 " + fontClassName}
        aria-busy={isValidating && !data}
      >
        <header className={styles.header}>
          <div>
            <span className={styles.brand}>
              Garabandal+ <span>/</span> Produto
            </span>
            <h2>Análise da app</h2>
            <p className={styles.caption + " mt-2"}>
              {insights
                ? `${shortDay(insights.meta.from)} a ${shortDay(insights.meta.to)} · ${filters.platform ? platformName[filters.platform] : "iOS e Android"}`
                : "Atividade e retenção na app móvel"}
            </p>
          </div>
          <div className={styles.controls}>
            <SlidersHorizontal size={15} aria-hidden />
            <select
              className={styles.control}
              aria-label="Período"
              value={filters.days}
              onChange={(e) =>
                setFilters({ ...filters, days: Number(e.target.value) })
              }
            >
              {PERIODS.map((days) => (
                <option value={days} key={days}>
                  {periodNames[days]}
                </option>
              ))}
            </select>
            {!globalOnly && (
              <>
                <select
                  className={styles.control}
                  aria-label="Plataforma"
                  value={filters.platform ?? ""}
                  onChange={(e) =>
                    setFilters({
                      ...filters,
                      platform:
                        (e.target.value as InsightsFilters["platform"]) || null,
                    })
                  }
                >
                  <option value="">Todas as plataformas</option>
                  <option value="ios">iOS</option>
                  <option value="android">Android</option>
                </select>
                <select
                  className={styles.control}
                  aria-label="Versão"
                  value={filters.version ?? ""}
                  onChange={(e) =>
                    setFilters({ ...filters, version: e.target.value || null })
                  }
                >
                  <option value="">Todas as versões</option>
                  {versions.map((version) => (
                    <option key={version} value={version}>
                      {version}
                    </option>
                  ))}
                </select>
                <select
                  className={styles.control}
                  aria-label="Público"
                  value={filters.audience ?? ""}
                  onChange={(e) =>
                    setFilters({
                      ...filters,
                      audience:
                        (e.target.value as InsightsFilters["audience"]) || null,
                    })
                  }
                >
                  <option value="">Todo o público</option>
                  {AUDIENCES.map((audience) => (
                    <option value={audience} key={audience}>
                      {audienceName[audience]}
                    </option>
                  ))}
                </select>
              </>
            )}
            {page !== "accounts" && (
              <button
                aria-label="Atualizar métricas"
                className={styles.refresh}
                onClick={refresh}
                disabled={isValidating || stores.isValidating}
              >
                <RefreshCw size={16} />
              </button>
            )}
          </div>
        </header>
        <nav className={styles.nav} aria-label="Vistas de análise da app">
          {tabs.map(({ key, title, icon: Icon }) => (
            <button
              type="button"
              key={key}
              aria-current={
                page === key || (key === "features" && usageView)
                  ? "page"
                  : undefined
              }
              onClick={() => navigate(key)}
            >
              <Icon size={16} />
              {title}
            </button>
          ))}
        </nav>

        {page === "overview" && (
          <WeekView weeks={weekly.data} error={!!weekly.error} go={navigate} />
        )}
        {page === "accounts" ? (
          <Accounts days={filters.days} key={filters.days} />
        ) : page === "stores" ? (
          stores.data ? (
            <StoreView
              days={filters.days}
              report={stores.data}
              refresh={() => stores.mutate()}
            />
          ) : (
            <Empty>
              {stores.error?.message ?? "A carregar os dados das lojas…"}
            </Empty>
          )
        ) : error ? (
          <div role="alert" className={styles.panel}>
            <p className="text-sm">{error.message}</p>
            <a
              className={styles.action + " mr-4"}
              href={
                "/login?next=" +
                encodeURIComponent("/admin/app-metrics#" + page)
              }
            >
              Iniciar sessão
            </a>
            <button
              type="button"
              className={styles.action + " mt-2"}
              onClick={() => void mutate()}
            >
              Tentar novamente
            </button>
          </div>
        ) : !data || !insights ? (
          <div role="status" className="space-y-4">
            <span className="sr-only">A carregar análise da app…</span>
            <div
              aria-hidden="true"
              className="grid grid-cols-2 gap-3 xl:grid-cols-4"
            >
              {[0, 1, 2, 3].map((index) => (
                <div
                  key={index}
                  className="h-24 animate-pulse rounded-2xl border border-[#e1e6f1] bg-white"
                />
              ))}
            </div>
            <div
              aria-hidden="true"
              className="h-72 animate-pulse rounded-2xl border border-[#e1e6f1] bg-white"
            />
          </div>
        ) : (
          <>
            {page === "overview" && (
              <Overview report={data} navigate={navigate} weeks={weekly.data} />
            )}
            {usageView && (
              <UsageView
                key={page}
                view={page}
                insights={insights}
                features={data.features}
                selected={feature}
                onView={navigate}
                onSelect={(selected) =>
                  navigate("features", selected ?? undefined)
                }
              />
            )}
            {page === "rezar" &&
              (paywall.data ? (
                <Paywall data={paywall.data} insights={insights} />
              ) : (
                <Empty>
                  {paywall.error?.message ?? "A calcular percursos…"}
                </Empty>
              ))}
            {page === "retention" &&
              (activation.data ? (
                <Activation data={activation.data} />
              ) : (
                <Empty>
                  {activation.error?.message ?? "A calcular regressos…"}
                </Empty>
              ))}
            {page === "retention" && (
              <RetentionView
                insights={insights}
                version={filters.version}
                selectVersion={(version) => setFilters({ ...filters, version })}
              />
            )}
            {page === "growth" && (
              <AcquisitionView
                insights={insights}
                report={sources.data}
                sourcesError={!!sources.error}
              />
            )}
            {page === "notifications" && (
              <>
                <NotificationsDashboard
                  insights={insights}
                  status={data.notifications}
                />
                <DeviceHistory data={devices.data} error={!!devices.error} />
              </>
            )}
            <footer
              className={
                styles.caption +
                " flex flex-wrap items-center justify-between gap-2 pt-1"
              }
            >
              <span>
                Hora de Lisboa · Atualizado às{" "}
                {new Date(data.generatedAt).toLocaleTimeString("pt-PT", {
                  timeZone: "Europe/Lisbon",
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </span>
            </footer>
          </>
        )}
      </div>
    </AdminLayout>
  );
}
