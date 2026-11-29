'use client';

import { Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { FeatureInsights, Insights } from '../../../lib/app-usage-insights';
import { fmt, shortDay } from './primitives';
import styles from './app-analytics.module.css';

export const ACTIVITY_METRICS = {
  reach: 'Alcance',
  devices: 'Atividade diária',
  sessions: 'Sessões',
  prayers: 'Orações',
} as const;

export type ActivityMetric = keyof typeof ACTIVITY_METRICS;

const initialSize = { width: 320, height: 290 };
const primary = '#08694f';
const secondary = '#7f928a';
const light = '#a8cbbd';

export const chartCaptions: Record<ActivityMetric, string> = {
  reach: 'Aparelhos distintos nas janelas móveis de 7 e 30 dias. Cada ponto termina na data indicada.',
  devices: 'Aparelhos ativos por dia, pela primeira vez ou com atividade registada num dia anterior.',
  sessions: 'Sessões registadas por dia.',
  prayers: 'Orações assinaladas como concluídas por dia.',
};

export default function AppActivityChart({ daily, pulse, metric }: {
  daily: Insights['daily'];
  pulse: FeatureInsights['pulse'];
  metric: ActivityMetric;
}) {
  const reachDays = new Map(pulse.map((row) => [row.day, row]));
  const data = daily.map((row) => ({
    day: row.day,
    wau: reachDays.get(row.day)?.wau ?? null,
    mau: reachDays.get(row.day)?.mau ?? null,
    newDevices: row.newDevices,
    knownDevices: Math.max(0, row.devices - row.newDevices),
    sessions: row.sessions,
    prayers: row.prayers,
  }));
  const legend = metric === 'reach'
    ? [{ label: 'Últimos 7 dias', color: primary }, { label: 'Últimos 30 dias', color: secondary }]
    : metric === 'devices'
      ? [{ label: 'Primeira atividade', color: primary }, { label: 'Já observados', color: light }]
      : [];

  return (
    <>
      <div className={styles.chart} role="group" aria-label={ACTIVITY_METRICS[metric] + ' ao longo do tempo'}>
        <ResponsiveContainer width="100%" height="100%" minWidth={0} initialDimension={initialSize}>
          <ComposedChart data={data} margin={{ top: 12, right: 10, left: 0, bottom: 0 }} accessibilityLayer>
            <CartesianGrid vertical={false} stroke="#e6ebe8" strokeDasharray="3 5" />
            <XAxis dataKey="day" tickFormatter={shortDay} tickLine={false} axisLine={false} tickMargin={10} minTickGap={33} tick={{ fontSize: 11, fill: '#59655e' }} />
            <YAxis width={43} tickLine={false} axisLine={false} allowDecimals={false} tickFormatter={(value) => fmt(value)} tick={{ fontSize: 11, fill: '#59655e' }} />
            <Tooltip cursor={{ fill: '#102d2010', stroke: '#869a90', strokeDasharray: '3 4' }}
              labelFormatter={(value) => shortDay(String(value))} formatter={(value) => fmt(Number(value))}
              contentStyle={{ border: '1px solid #dce5df', borderRadius: 8, fontSize: 12, boxShadow: '0 4px 14px #18352712' }} />
            {metric === 'reach' && <>
              <Line type="linear" name="Últimos 30 dias" dataKey="mau" stroke={secondary} strokeDasharray="5 4" strokeWidth={1.7} dot={data.length === 1} activeDot={{ r: 4 }} isAnimationActive={false} />
              <Line type="linear" name="Últimos 7 dias" dataKey="wau" stroke={primary} strokeWidth={2.3} dot={data.length === 1} activeDot={{ r: 4 }} isAnimationActive={false} />
            </>}
            {metric === 'devices' && <>
              <Bar name="Já observados" dataKey="knownDevices" stackId="active" fill={light} maxBarSize={32} isAnimationActive={false} />
              <Bar name="Primeira atividade" dataKey="newDevices" stackId="active" fill={primary} maxBarSize={32} radius={[2, 2, 0, 0]} isAnimationActive={false} />
            </>}
            {(metric === 'sessions' || metric === 'prayers') && (
              <Line type="linear" name={ACTIVITY_METRICS[metric]} dataKey={metric} stroke={primary} strokeWidth={2.3} dot={data.length === 1} activeDot={{ r: 4 }} isAnimationActive={false} />
            )}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      {legend.length > 0 && (
        <ul className={styles.legend}>
          {legend.map((item) => <li key={item.label}><span aria-hidden style={{ background: item.color }} />{item.label}</li>)}
        </ul>
      )}
    </>
  );
}
