import { NextResponse } from "next/server";
import { verifyAdmin } from "../../../../lib/admin-auth";
import {
  lisbonDate,
  shiftDay,
  parseStoreDays,
} from "../../../../lib/app-store-metrics";
import {
  cleanLink,
  gateReport,
  paywallReport,
} from "../../../../lib/app-decisions";
import {
  accountReport,
  readDecisionEvents,
} from "../../../../lib/app-decisions.server";
import { acquisitionReport } from "../../../../lib/app-install-sources.server";
import { parseInsightsFilters } from "../../../../lib/app-usage-insights";
import { supabaseServer } from "../../../../lib/supabase";

export const dynamic = "force-dynamic";

// Análise da app: eventos que a própria app envia (app_events), resumidos pela
// base de dados com o período e os filtros pedidos. `dev=1` (só fora de
// produção) junta as builds de desenvolvimento às funcionalidades e ao pulso.
export async function GET(request: Request) {
  const { authorized, error: authError } = await verifyAdmin(request);
  if (!authorized) {
    return NextResponse.json(
      { error: authError || "Não autorizado." },
      { status: 401 },
    );
  }
  if (!supabaseServer) {
    return NextResponse.json(
      { error: "Supabase não configurado." },
      { status: 500 },
    );
  }

  const searchParams = new URL(request.url).searchParams;
  const filters = parseInsightsFilters(searchParams);
  if (searchParams.get("report") === "origens") {
    try {
      return NextResponse.json(
        await acquisitionReport(supabaseServer, filters),
      );
    } catch (error) {
      console.error("[app-usage] install sources failed", error);
      return NextResponse.json(
        { error: "Não foi possível carregar as origens." },
        { status: 500 },
      );
    }
  }

  const dev = filters.dev && process.env.NODE_ENV !== "production";
  const params = {
    p_days: filters.days,
    p_platform: filters.platform,
    p_version: filters.version,
    p_audience: filters.audience,
  };

  const report = searchParams.get("report");
  if (report === "weekly") {
    const { data, error } = await supabaseServer.rpc("app_weekly_decisions", {
      p_version: filters.version,
      p_platform: filters.platform,
      p_audience: filters.audience,
    });
    if (error || !data)
      return NextResponse.json(
        { error: "Não foi possível comparar as semanas." },
        { status: 500 },
      );
    return NextResponse.json(data);
  }
  if (report === "stores") {
    const today = lisbonDate(new Date());
    const start = shiftDay(today, -filters.days),
      end = shiftDay(today, -1);
    const { data, error } = await supabaseServer
      .from("app_store_daily")
      .select("platform,day,acquisitions")
      .gte("day", start)
      .lte("day", end)
      .order("day")
      .order("platform");
    if (error)
      return NextResponse.json(
        { error: "Os dados das lojas estão indisponíveis." },
        { status: 500 },
      );
    return NextResponse.json({ start, end, rows: data });
  }
  if (report === "retencao") {
    const { data, error } = await supabaseServer.rpc(
      "app_retention_metrics",
      params,
    );
    if (error || !data)
      return NextResponse.json(
        { error: "Não foi possível calcular a retenção." },
        { status: 500 },
      );
    const gates = await readDecisionEvents(supabaseServer, filters, [
      "account_gate",
    ])
      .then(gateReport)
      .catch(() => null);
    return NextResponse.json({ ...data, gates });
  }
  if (report === "rezar") {
    try {
      const events = await readDecisionEvents(supabaseServer, filters, [
        "paywall_view",
        "paywall_offer",
        "paywall_plan",
        "paywall_cta",
        "paywall_dismiss",
        "offer_view",
        "offer_cta",
        "offer_dismiss",
        "checkout_started",
        "purchase",
      ]);
      return NextResponse.json(paywallReport(events));
    } catch {
      return NextResponse.json(
        { error: "Não foi possível calcular os percursos Rezar+." },
        { status: 500 },
      );
    }
  }

  const [insights, features, notifications] = await Promise.all([
    supabaseServer.rpc("app_usage_insights", params),
    supabaseServer.rpc("app_feature_insights", {
      ...params,
      p_include_dev: dev,
    }),
    // A lista de pessoas só vai para a vista Notificações.
    supabaseServer.rpc("app_notification_status", {
      p_days: filters.days,
      p_people: searchParams.get("people") === "1",
    }),
  ]);
  const error = insights.error || features.error;
  if (notifications.error)
    console.error(
      "[app-usage] app_notification_status failed",
      notifications.error.message,
    );
  if (error) {
    console.error("[app-usage] report failed", error.message);
    return NextResponse.json(
      { error: "Não foi possível carregar a análise da app." },
      { status: 500 },
    );
  }

  return NextResponse.json({
    generatedAt: new Date().toISOString(),
    filters: { ...filters, dev },
    insights: {
      ...insights.data,
      links: (insights.data.links ?? []).map(cleanLink),
    },
    features: features.data,
    // Sem a migração das notificações aplicada, o resto da análise continua a funcionar.
    notifications: notifications.error ? null : notifications.data,
  });
}

// Keep searches and addresses out of URLs, general reports and shared caches.
export async function POST(request: Request) {
  const headers = { "Cache-Control": "private, no-store" };
  const admin = await verifyAdmin(request);
  if (!admin.authorized || !admin.user)
    return NextResponse.json(
      { error: "Não autorizado." },
      { status: 401, headers },
    );
  if (!supabaseServer)
    return NextResponse.json(
      { error: "Serviço indisponível." },
      { status: 503, headers },
    );
  const body = await request.json().catch(() => null);
  if (body?.report === "stores") {
    let rows;
    try {
      rows = parseStoreDays(body.csv);
    } catch (error) {
      return NextResponse.json(
        { error: error instanceof Error ? error.message : "CSV inválido." },
        { status: 400, headers },
      );
    }
    const imported_at = new Date().toISOString();
    const imported_by = admin.user.id;
    const { error } = await supabaseServer.from("app_store_daily").upsert(
      rows.map((row) => ({ ...row, imported_at, imported_by })),
      { onConflict: "day,platform" },
    );
    if (error)
      return NextResponse.json(
        { error: "Não foi possível guardar os dados das lojas." },
        { status: 500, headers },
      );
    return NextResponse.json({ saved: rows.length }, { headers });
  }
  if (body?.report !== "contas")
    return NextResponse.json(
      { error: "Relatório inválido." },
      { status: 400, headers },
    );
  const filters = parseInsightsFilters(new URL(request.url).searchParams);
  try {
    const result = await accountReport(supabaseServer, filters.days, body);
    if (result.revealed)
      console.info("[app-accounts] email viewed", {
        admin: admin.user.id,
        account: result.revealed,
      });
    return NextResponse.json(result, { headers });
  } catch {
    return NextResponse.json(
      { error: "Não foi possível consultar as contas da app." },
      { status: 500, headers },
    );
  }
}
