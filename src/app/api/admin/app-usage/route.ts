import { NextResponse } from 'next/server';
import { verifyAdmin } from '../../../../lib/admin-auth';
import { appInstallSources } from '../../../../lib/app-install-sources.server';
import { parseInsightsFilters } from '../../../../lib/app-usage-insights';
import { supabaseServer } from '../../../../lib/supabase';

export const dynamic = 'force-dynamic';

// Análise da app: eventos que a própria app envia (app_events), resumidos pela
// base de dados com o período e os filtros pedidos. `dev=1` (só fora de
// produção) junta as builds de desenvolvimento às funcionalidades e ao pulso.
export async function GET(request: Request) {
  const { authorized, error: authError } = await verifyAdmin(request);
  if (!authorized) {
    return NextResponse.json({ error: authError || 'Não autorizado.' }, { status: 401 });
  }
  if (!supabaseServer) {
    return NextResponse.json({ error: 'Supabase não configurado.' }, { status: 500 });
  }

  const searchParams = new URL(request.url).searchParams;
  const filters = parseInsightsFilters(searchParams);
  if (searchParams.get('report') === 'origens') {
    try {
      return NextResponse.json({ sources: await appInstallSources(supabaseServer, filters) });
    } catch (error) {
      console.error('[app-usage] install sources failed', error);
      return NextResponse.json({ error: 'Não foi possível carregar as origens.' }, { status: 500 });
    }
  }

  const dev = filters.dev && process.env.NODE_ENV !== 'production';
  const params = {
    p_days: filters.days,
    p_platform: filters.platform,
    p_version: filters.version,
    p_audience: filters.audience,
  };

  const [insights, features, notifications] = await Promise.all([
    supabaseServer.rpc('app_usage_insights', params),
    supabaseServer.rpc('app_feature_insights', { ...params, p_include_dev: dev }),
    // A lista de pessoas só vai para a vista Notificações.
    supabaseServer.rpc('app_notification_status', { p_days: filters.days, p_people: searchParams.get('people') === '1' }),
  ]);
  const error = insights.error || features.error;
  if (notifications.error) console.error('[app-usage] app_notification_status failed', notifications.error.message);
  if (error) {
    console.error('[app-usage] report failed', error.message);
    return NextResponse.json({ error: 'Não foi possível carregar a análise da app.' }, { status: 500 });
  }

  return NextResponse.json({
    generatedAt: new Date().toISOString(),
    filters: { ...filters, dev },
    insights: insights.data,
    features: features.data,
    // Sem a migração das notificações aplicada, o resto da análise continua a funcionar.
    notifications: notifications.error ? null : notifications.data,
  });
}
