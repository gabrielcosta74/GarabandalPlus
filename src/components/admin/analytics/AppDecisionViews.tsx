'use client';

import { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import {
  ONBOARDING_FLOW, compareVersions, modeName, platformName, prayerName, repeatRate, screenLabel, share, type FeatureInsights,
  type FeatureRow, type Insights, type InstallSourceRow, type NotificationStatus,
} from '../../../lib/app-usage-insights';
import { DataTable, Empty, Panel, RankedBars, Stat } from './app-dashboard-ui';
import { fmt, fmtPct, shortDay } from './primitives';
import styles from './app-analytics.module.css';

export type UsageView = 'features' | 'screens' | 'prayers';

function FeatureDetail({ feature }: { feature: FeatureRow }) {
  return (
    <Panel title={feature.label} detail={`${fmt(feature.users)} aparelhos · ${fmt(feature.repeaters)} usaram em mais de um dia`}>
      <RankedBars label="Ecrãs da funcionalidade por visualizações" rows={feature.topScreens.slice(0, 5).map((row) => ({
        label: screenLabel(row.screen), value: row.views, detail: fmt(row.devices) + ' aparelhos',
      }))} />
      {feature.prayer && <>
        <p className={styles.caption + ' mt-4'}>
          Orações registadas nesta funcionalidade: {fmt(feature.prayer.started)} inícios e {fmt(feature.prayer.completed)} conclusões.
        </p>
        {feature.prayer.modes.length > 0 && <DataTable label="Orações por modo" headers={['Modo', 'Inícios', 'Conclusões']}>
          {feature.prayer.modes.map((row) => <tr key={row.mode}><td>{modeName[row.mode] ?? row.mode}</td><td>{fmt(row.started)}</td><td>{fmt(row.completed)}</td></tr>)}
        </DataTable>}
      </>}
    </Panel>
  );
}

export function UsageView({ view, insights, features, selected, onSelect, onView }: {
  view: UsageView;
  insights: Insights;
  features: FeatureInsights;
  selected: string | null;
  onSelect: (feature: string | null) => void;
  onView: (view: UsageView) => void;
}) {
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<'users' | 'repeaters' | 'views'>('users');
  const search = query.trim().toLocaleLowerCase('pt-PT');
  const matched = (label: string) => label.toLocaleLowerCase('pt-PT').includes(search);
  const feature = features.features.find((row) => row.feature === selected);
  const rows = features.features.filter((row) => matched(row.label)).sort((a, b) => b[sort] - a[sort] || b.users - a.users);
  const screens = insights.screens.filter((row) => matched(screenLabel(row.screen) + ' ' + row.screen));
  const prayers = insights.prayers.filter((row) => matched(prayerName[row.feature] ?? row.feature));
  const order = { users: 'Alcance', repeaters: 'Aparelhos que repetiram', views: 'Visualizações' };

  return (
    <div className="space-y-4">
      <Panel title="Explorar utilização" detail="Veja o alcance, a repetição e as ações registadas dentro da app."
        action={<div className={styles.controls}>
          <select aria-label="Dados de utilização" className={styles.control} value={view} onChange={(e) => onView(e.target.value as UsageView)}>
            <option value="features">Funcionalidades</option><option value="screens">Ecrãs</option><option value="prayers">Orações</option>
          </select>
          {view === 'features' && <select aria-label="Ordenar funcionalidades" className={styles.control} value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}>
            {Object.entries(order).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>}
          <input className={styles.control} type="search" aria-label="Pesquisar utilização" placeholder="Pesquisar…" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>}>
        {view === 'features' && (rows.length ? (
          <DataTable label="Funcionalidades" headers={['Funcionalidade', 'Aparelhos', 'Alcance', 'Repetiram', 'Visualizações']}>
            {rows.map((row) => (
              <tr key={row.feature}>
                <td><button type="button" className={styles.action} aria-pressed={row.feature === selected} onClick={() => onSelect(row.feature === selected ? null : row.feature)}>{row.label}</button></td>
                <td>{fmt(row.users)}</td>
                <td>{fmtPct(share(row.users, features.activeDevices))}</td>
                <td className="whitespace-nowrap">{fmt(row.repeaters)} <span className={styles.caption}>({fmtPct(repeatRate(row))})</span></td>
                <td>{fmt(row.views)}</td>
              </tr>
            ))}
          </DataTable>
        ) : <Empty />)}
        {view === 'screens' && (screens.length ? (
          <DataTable label="Ecrãs" headers={['Ecrã', 'Aparelhos', 'Visualizações', 'Visualizações por aparelho']}>
            {screens.map((row) => (
              <tr key={row.screen}><td><strong>{screenLabel(row.screen)}</strong><div className={styles.caption}>{row.screen}</div></td><td>{fmt(row.devices)}</td><td>{fmt(row.views)}</td><td>{fmt(row.devices ? row.views / row.devices : null, 1)}</td></tr>
            ))}
          </DataTable>
        ) : <Empty />)}
        {view === 'prayers' && (prayers.length ? (
          <>
            <DataTable label="Orações" headers={['Oração', 'Inícios', 'Conclusões', 'Saídas registadas']}>
              {prayers.map((row) => (
                <tr key={row.feature}><td className="font-semibold">{prayerName[row.feature] ?? row.feature}</td><td>{fmt(row.started)}</td><td>{fmt(row.completed)}</td><td>{fmt(row.exited)}</td></tr>
              ))}
            </DataTable>
            <p className={styles.caption + ' mt-3'}>Cada coluna conta eventos. Uma conclusão pode pertencer a uma oração iniciada fora deste período.</p>
          </>
        ) : <Empty />)}
      </Panel>
      {view === 'features' && feature && <FeatureDetail feature={feature} />}
      {view === 'screens' && <Panel title="Percursos frequentes" detail="Ecrãs consecutivos na mesma sessão.">
        {insights.transitions.length ? <DataTable label="Transições entre ecrãs" headers={['De', 'Para', 'Passagens', 'Aparelhos']}>
          {insights.transitions.slice(0, 12).map((row) => (
            <tr key={row.from + '→' + row.to}><td>{screenLabel(row.from)}</td><td>{screenLabel(row.to)}</td><td>{fmt(row.visits)}</td><td>{fmt(row.devices)}</td></tr>
          ))}
        </DataTable> : <Empty />}
      </Panel>}
    </div>
  );
}

const millisPerDay = 86_400_000;
const dayStamp = (day: string) => Date.parse(day + 'T00:00:00Z');

export function RetentionView({ insights, version, selectVersion }: {
  insights: Insights; version: string | null; selectVersion: (version: string) => void;
}) {
  const { returning, onboarding, meta } = insights;
  const newestVersion = insights.options.versions.map((row) => row.version).sort((a, b) => compareVersions(b, a))[0];
  const end = dayStamp(meta.to);
  const cohorts = insights.cohorts.filter((row) => dayStamp(row.cohort) + 6 * millisPerDay >= dayStamp(meta.from));
  const screens = new Map(onboarding.screens.map((row) => [row.screen, row.devices]));
  const tracks = ONBOARDING_FLOW.filter((row) => screens.has(row.screen)).map((row) => ({ label: row.label, value: screens.get(row.screen) ?? 0 }));
  const points = [
    { label: 'Regressaram no dia seguinte', value: returning.day1, eligible: returning.eligibleDay1 },
    { label: 'Regressaram nos dias 1–7', value: returning.week1, eligible: returning.eligibleWeek1 },
    { label: 'Regressaram nos dias 8–30', value: returning.month1, eligible: returning.eligibleMonth1 },
  ];

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        {points.map((point) => <Stat key={point.label} label={point.label} value={fmtPct(share(point.value, point.eligible))}
          caption={point.eligible ? `${fmt(point.value)} de ${fmt(point.eligible)} aparelhos elegíveis` : 'Período de observação ainda insuficiente'} />)}
      </div>
      <Panel title="Regresso por semana de primeira atividade" detail="A percentagem mostra quantos aparelhos do grupo voltaram em cada semana de calendário. «—» indica uma semana de regresso ainda incompleta.">
        {cohorts.length ? <DataTable label="Retenção por coorte" headers={['Semana inicial', 'Aparelhos', 'Semana 1', 'Semana 2', 'Semana 3', 'Semana 4']}>
          {cohorts.map((row) => (
            <tr key={row.cohort}>
              <td className="whitespace-nowrap font-semibold">{shortDay(row.cohort)}</td>
              <td>{fmt(row.devices)}</td>
              {row.weeks.map((value, index) => {
                const complete = dayStamp(row.cohort) + (index + 2) * 7 * millisPerDay <= end;
                return <td key={index}><span className={styles.cohortCell} style={{
                  background: complete ? `rgb(27 123 90 / ${0.08 + value * 0.003})` : '#f3f6f4',
                }}>{complete ? fmtPct(value) : '—'}</span></td>;
              })}
            </tr>
          ))}
        </DataTable> : <Empty />}
        <p className={styles.caption + ' mt-3'}>As coortes têm como base a semana inteira de primeira atividade, incluindo os dias da semana inicial anteriores ao filtro.</p>
      </Panel>
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Primeiros passos" detail="Aparelhos distintos por ecrã. Alguns passos são opcionais e variam com a versão."
          action={!version && newestVersion ? <button type="button" className={styles.action} onClick={() => selectVersion(newestVersion)}>Ver versão {newestVersion}</button> : null}>
          <RankedBars rows={tracks} label="Ecrãs da introdução" />
        </Panel>
        <div className="space-y-4">
          <Panel title="Escolhas na introdução" detail="Um aparelho pode escolher mais de uma opção.">
            <RankedBars rows={onboarding.choices.filter((row) => row.intent !== 'start').map((row) => ({
              label: ({ guest: 'Continuar sem conta', register: 'Criar conta', login: 'Entrar', google: 'Google', apple: 'Apple' } as Record<string, string>)[row.intent ?? ''] ?? row.intent ?? 'Outra escolha',
              value: row.devices,
            }))} label="Escolhas na introdução" />
          </Panel>
          <Panel title="Rezar+">
            <dl className="grid grid-cols-3 gap-3">
              {Object.entries({ 'Viram': insights.paywall.funnel.viewed, 'Tocaram num plano': insights.paywall.funnel.tappedPlan, 'Compraram': insights.paywall.funnel.purchased }).map(([label, value]) => (
                <div key={label}><dt className={styles.caption}>{label}</dt><dd className="mt-1 text-2xl font-bold tabular-nums">{fmt(value)}</dd></div>
              ))}
            </dl>
          </Panel>
        </div>
      </div>
    </div>
  );
}

const shareLabels: Record<string, string> = {
  app_invite: 'Convite para a app', friend_invite: 'Convite de amizade', gospel_image: 'Imagem do Evangelho',
  word_game: 'Jogo da Palavra', prayer_request: 'Pedido de oração', saint_image: 'Imagem do santo',
  referral: 'Indicação', together_invite: 'Convite para rezar em grupo', novena_done: 'Novena concluída', live: 'Direto', video: 'Vídeo',
};

export function AcquisitionView({ insights, sources, sourcesError }: {
  insights: Insights; sources: InstallSourceRow[] | undefined; sourcesError: boolean;
}) {
  const channels = new Map<string, { attempted: number; reported: number; unknown: number }>();
  for (const row of insights.shares) {
    const channel = row.channel ?? 'outro';
    const group = channels.get(channel) ?? { attempted: 0, reported: 0, unknown: 0 };
    group.attempted += row.attempts;
    if (row.result === 'shared') group.reported += row.attempts;
    if (row.result === 'unknown') group.unknown += row.attempts;
    channels.set(channel, group);
  }
  const rows = [...channels].sort(([, a], [, b]) => b.attempted - a.attempted);
  const invites = insights.links.filter((row) => row.invite);
  const attempts = rows.reduce((sum, [, row]) => sum + row.attempted, 0);
  const attributed = sources?.reduce((sum, row) => sum + (row.source ? row.devices : 0), 0);

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="Tentativas de partilha" value={fmt(attempts)} caption="Inclui partilhas canceladas e de resultado desconhecido" />
        <Stat label="Aberturas de links de convite" value={fmt(invites.reduce((sum, row) => sum + row.opens, 0))} caption="Eventos registados dentro da app" />
        <Stat label="Aparelhos com origem registada" value={fmt(attributed)} caption="Eventos de instalação com fonte preenchida" />
      </div>
      <Panel title="Da partilha à instalação" detail="Os eventos atuais não ligam uma tentativa, um clique e uma instalação pelo mesmo identificador. Uma abertura de convite pode vir de um aparelho que já usava a app." >
        <div className="grid gap-5 xl:grid-cols-2">
          <div>
            <h3 className="mb-2 text-sm font-semibold">Partilhas por conteúdo</h3>
            {rows.length ? <DataTable label="Partilhas por conteúdo" headers={['Conteúdo', 'Tentativas', 'Partilhadas¹', 'Sem confirmação']}>
              {rows.map(([channel, row]) => <tr key={channel}><td>{shareLabels[channel] ?? channel}</td><td>{fmt(row.attempted)}</td><td>{fmt(row.reported)}</td><td>{fmt(row.unknown)}</td></tr>)}
            </DataTable> : <Empty />}
            <p className={styles.caption + ' mt-2'}>¹ Resultado devolvido pelo sistema de partilha. Não confirma a receção.</p>
          </div>
          <div>
            <h3 className="mb-2 text-sm font-semibold">Origens registadas</h3>
            {sources?.length ? <DataTable label="Origens de instalação registadas" headers={['Origem', 'Canal', 'Plataforma', 'Aparelhos']}>
              {sources.map((row, index) => (
                <tr key={index}><td>{row.source === 'google-play' ? 'Google Play' : row.source === 'site' ? 'Site' : row.source ?? 'Desconhecida'}</td><td>{row.medium === 'organic' ? 'Orgânico' : row.medium ?? '—'}</td>
                  <td>{platformName[row.platform ?? ''] ?? row.platform ?? '—'}</td><td>{fmt(row.devices)}</td></tr>
              ))}
            </DataTable> : <Empty>{sourcesError ? 'Não foi possível carregar as origens.' : sources ? 'Nenhuma origem registada neste período.' : 'A carregar origens…'}</Empty>}
          </div>
        </div>
      </Panel>
      <Panel title="Links abertos na app" detail="Destinos com mais aberturas no período.">
        {insights.links.length ? <DataTable label="Abertura de links" headers={['Destino', 'Origem do link', 'Convite', 'Aberturas', 'Aparelhos']}>
          {insights.links.slice(0, 15).map((row, index) => <tr key={index}><td>{row.path ? screenLabel(row.path) : '—'}</td><td>{row.source ?? '—'}</td><td>{row.invite ? 'Sim' : '—'}</td><td>{fmt(row.opens)}</td><td>{fmt(row.devices)}</td></tr>)}
        </DataTable> : <Empty />}
      </Panel>
    </div>
  );
}

const notificationLabels: Record<string, string> = {
  friend_request: 'Pedido de amizade', friend_accept: 'Pedido aceite', like: 'Reação na comunidade',
  'intention-daily': 'Intenção do dia', 'streak-reminder': 'Lembrete de sequência', 'daily-reminder': 'Lembrete diário',
  'event-reminder': 'Lembrete de evento', admin_broadcast: 'Mensagem do Apostolado', 'novena-reminder': 'Lembrete de novena',
};

export function NotificationsDashboard({ insights, status }: { insights: Insights; status: NotificationStatus | null }) {
  const rows = insights.notifications;
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="Aberturas por notificação" value={fmt(insights.totals.current?.notificationOpens ?? 0)} caption="Eventos nos filtros selecionados" />
        <Stat label="Com permissão" value={fmtPct(status ? share(status.totals.granted, status.totals.accounts) : null)}
          caption={status ? `${fmt(status.totals.granted)} de ${fmt(status.totals.accounts)} contas com registo de dispositivo no período` : 'Dados de permissão indisponíveis'} />
        <Stat label="Silenciaram na app" value={fmt(status?.totals.mutedInApp)} caption="Contas com registo de dispositivo no período" />
      </div>
      <Panel title="Notificações que levaram à app" detail="Aberturas registadas. A taxa de abertura exige o total de entregas para cada tipo.">
        {rows.length ? <DataTable label="Aberturas de notificações" headers={['Notificação', 'Destino', 'Aberturas', 'Aparelhos', 'App fechada']}>
          {rows.map((row, index) => <tr key={index}><td>{notificationLabels[row.activity ?? row.kind ?? ''] ?? row.activity ?? row.kind ?? 'Desconhecida'}</td><td>{row.destination ? screenLabel(row.destination) : '—'}</td><td>{fmt(row.opens)}</td><td>{fmt(row.devices)}</td><td>{fmt(row.coldOpens)}</td></tr>)}
        </DataTable> : <Empty />}
      </Panel>
      {status && <Panel title="Permissões por plataforma e versão" detail="Esta fonte usa o período selecionado e abrange todos os segmentos.">
        {status.byPlatform.length ? <DataTable label="Permissões por plataforma" headers={['Plataforma', 'Versão', 'Contas', 'Com permissão']}>
          {status.byPlatform.map((row, index) => <tr key={index}><td>{platformName[row.platform] ?? row.platform}</td><td>{row.version ?? '—'}</td><td>{fmt(row.accounts)}</td><td>{fmt(row.granted)}</td></tr>)}
        </DataTable> : <Empty />}
      </Panel>}
    </div>
  );
}

export function ViewAction({ children, onClick }: { children: string; onClick: () => void }) {
  return <button type="button" onClick={onClick} className={styles.action + ' inline-flex items-center gap-1.5'}>{children}<ArrowRight aria-hidden size={14} /></button>;
}
