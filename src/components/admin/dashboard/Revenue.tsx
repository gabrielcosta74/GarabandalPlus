"use client";
import { useState, useMemo, type CSSProperties } from "react";
import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ChartColumn,
  ChartSpline,
  Table2,
  CalendarDays,
  ArrowDownRight,
  ArrowUpRight,
  ChevronDown,
  X,
} from "lucide-react";
import {
  civilDay,
  money,
  sources,
  type RevenuePoint,
  type Source,
} from "../../../lib/admin-dashboard/model";
import type { DashboardViewProps } from "./DashboardView";
import s from "./dashboard.module.css";

const modes = [
  ["line", "Linha", ChartSpline],
  ["bars", "Barras", ChartColumn],
  ["table", "Tabela", Table2],
] as const;
const intervals = { day: "Dia", week: "Semana", month: "Mês" };
const periods = {
  "7": "7 dias",
  "30": "30 dias",
  month: "Este mês",
  "90": "90 dias",
  year: "Este ano",
  custom: "Personalizado",
};
const compact = new Intl.NumberFormat("pt-PT", {
  notation: "compact",
  maximumFractionDigits: 1,
});
function buckets(points: RevenuePoint[], step: keyof typeof intervals) {
  const result = new Map<
    string,
    RevenuePoint & { total: number; end: string }
  >();
  for (const point of points) {
    const date = new Date(point.date + "T12:00:00Z");
    if (step === "week")
      date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
    const key =
      step === "month"
        ? point.date.slice(0, 7)
        : date.toISOString().slice(0, 10);
    const row = result.get(key) ?? {
      date: point.date,
      end: point.date,
      total: 0,
      quotas: 0,
      pilgrimages: 0,
      donations: 0,
      store: 0,
    };
    for (const { key: k } of sources) {
      row[k] += point[k];
      row.total += point[k];
    }
    row.end = point.date;
    result.set(key, row);
  }
  return [...result.values()];
}
const dayLabel = (day: string, month = false) =>
  new Date(day + "T12:00:00Z")
    .toLocaleDateString("pt-PT", {
      timeZone: "Europe/Lisbon",
      day: month ? undefined : "numeric",
      month: "short",
    })
    .replace(".", "");
const label = (row: { date: string; end: string }) =>
  dayLabel(row.date) + (row.end !== row.date ? " – " + dayLabel(row.end) : "");
export function Revenue({
  finance,
  range,
  onRange,
  customFrom,
  customTo,
  onCustom,
  financeError,
}: DashboardViewProps) {
  const [step, setStep] = useState<keyof typeof intervals>("day");
  const [mode, setMode] = useState<(typeof modes)[number][0]>("line");
  const [selected, setSelected] = useState<Source | null>(null);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState("");
  const rows = useMemo(
    () => buckets(finance?.series || [], step),
    [finance, step],
  );
  const active = sources.find((x) => x.key === selected);
  const visible = active ? [active] : sources;
  const color = active?.color || "#193b62";
  const trend = finance?.revenue.trend;
  const today = civilDay(new Date());
  return (
    <section className={s.panel} aria-label="Receitas">
      <div className={s.heading}>
        <h2>Receita confirmada</h2>
        <label className={s.select}>
          <CalendarDays size={15} />
          <select
            aria-label="Período das receitas"
            value={editing ? "custom" : range}
            onChange={(e) => {
              const v = e.target.value;
              setEditing(v === "custom");
              setError("");
              if (v !== "custom") {
                onRange(v);
                setStep(v === "year" ? "month" : v === "90" ? "week" : "day");
              }
            }}
          >
            {Object.entries(periods).map(([v, name]) => (
              <option key={v} value={v}>
                {name}
              </option>
            ))}
          </select>
          <ChevronDown size={14} />
        </label>
      </div>
      {range === "custom" && !editing && (
        <button className={s.changeDate} onClick={() => setEditing(true)}>
          Alterar datas
        </button>
      )}
      {editing && (
        <form
          className={s.dates}
          onSubmit={(e) => {
            e.preventDefault();
            const fields = new FormData(e.currentTarget);
            const from = String(fields.get("from")),
              to = String(fields.get("to"));
            if (
              to < from ||
              Date.parse(to) - Date.parse(from) >= 366 * 86400000
            ) {
              setError("Escolha até 366 dias, com o início antes do fim.");
              return;
            }
            onCustom(from, to);
            onRange("custom");
            setEditing(false);
            setStep("day");
          }}
        >
          <label>
            De
            <input
              name="from"
              type="date"
              defaultValue={customFrom}
              required
              max={today}
            />
          </label>
          <label>
            Até
            <input
              name="to"
              type="date"
              defaultValue={customTo}
              required
              max={today}
            />
          </label>
          <button className={s.primary}>Aplicar</button>
          <button
            type="button"
            aria-label="Cancelar"
            className={s.iconBtn}
            onClick={() => setEditing(false)}
          >
            <X size={16} />
          </button>
          {error && <p role="alert">{error}</p>}
        </form>
      )}
      {!finance ? (
        <div className={s.loading}>
          {financeError ? "Receitas indisponíveis." : "A carregar receitas…"}
        </div>
      ) : (
        <>
          <div className={s.totalRow}>
            <div>
              <div className={s.money}>
                <strong>
                  {money(
                    selected
                      ? finance.distribution[selected]
                      : finance.revenue.value,
                  )}
                </strong>
                {active ? (
                  <button className={s.chip} onClick={() => setSelected(null)}>
                    {active.label} <X size={12} />
                  </button>
                ) : (
                  trend != null &&
                  trend !== 0 && (
                    <span
                      className={s.trend}
                      data-negative={trend < 0}
                      title={
                        "Período anterior · " + money(finance.revenue.previous)
                      }
                    >
                      {trend < 0 ? (
                        <ArrowDownRight size={14} />
                      ) : (
                        <ArrowUpRight size={14} />
                      )}
                      {Math.abs(trend).toLocaleString("pt-PT", {
                        maximumFractionDigits: 1,
                      })}
                      %
                    </span>
                  )
                )}
              </div>
              <small>
                {rows.length > 0 &&
                  dayLabel(rows[0].date) +
                    " – " +
                    dayLabel(rows[rows.length - 1].end)}
                {!active && " · Anterior " + money(finance.revenue.previous)}
              </small>
            </div>
            <div className={s.toolbar}>
              <select
                aria-label="Agrupar receitas"
                value={step}
                onChange={(e) =>
                  setStep(e.target.value as keyof typeof intervals)
                }
              >
                {Object.entries(intervals).map(([key, title]) => (
                  <option key={key} value={key}>
                    {title}
                  </option>
                ))}
              </select>
              <div className={s.segment}>
                {modes.map(([key, title, Icon]) => (
                  <button
                    key={key}
                    aria-label={title}
                    title={title}
                    aria-pressed={mode === key}
                    onClick={() => setMode(key)}
                  >
                    <Icon size={16} />
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div className={s.plot} key={mode + step + selected}>
            {mode === "table" ? (
              <div className={s.scroll}>
                <table>
                  <thead>
                    <tr>
                      <th>Período</th>
                      {visible.map((x) => (
                        <th key={x.key}>{x.label}</th>
                      ))}
                      {!active && <th>Total</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row) => (
                      <tr key={row.date}>
                        <td>{label(row)}</td>
                        {visible.map((x) => (
                          <td key={x.key}>{money(row[x.key])}</td>
                        ))}
                        {!active && <td>{money(row.total)}</td>}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <ResponsiveContainer
                width="100%"
                height="100%"
                minWidth={0}
                initialDimension={{ width: 1, height: 225 }}
              >
                <ComposedChart
                  data={rows}
                  margin={{ top: 9, right: 16, left: 0, bottom: 3 }}
                >
                  <defs>
                    <linearGradient
                      id="revenueFill"
                      x1="0"
                      x2="0"
                      y1="0"
                      y2="1"
                    >
                      <stop offset="0%" stopColor={color} stopOpacity={0.24} />
                      <stop
                        offset="100%"
                        stopColor={color}
                        stopOpacity={0.015}
                      />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    vertical={false}
                    stroke="#e5e9f0"
                    strokeDasharray="4 4"
                  />
                  <XAxis
                    dataKey="date"
                    tickFormatter={(v) => dayLabel(v, step === "month")}
                    tickLine={false}
                    axisLine={false}
                    minTickGap={23}
                    tickMargin={10}
                    tick={{ fontSize: 11, fill: "#64748b" }}
                  />
                  <YAxis
                    width={62}
                    tickFormatter={(v) =>
                      (compact.format(v) + " €").replace(/\s/g, "\u00a0")
                    }
                    tickLine={false}
                    axisLine={false}
                    tick={{ fontSize: 11, fill: "#64748b" }}
                  />
                  <Tooltip
                    cursor={{
                      stroke: "#a1abc1",
                      strokeDasharray: "4 3",
                      fill: "#eef2f8",
                    }}
                    content={({ active: show, payload }) => {
                      const row = payload?.[0]?.payload as
                        | (typeof rows)[number]
                        | undefined;
                      if (!row || !show) return null;
                      return (
                        <div className={s.tooltip}>
                          <strong>{label(row)}</strong>
                          {visible.map((x) => (
                            <div key={x.key}>
                              <span>
                                <i style={{ background: x.color }} />
                                {x.label}
                              </span>
                              <b>{money(row[x.key])}</b>
                            </div>
                          ))}
                          {!active && (
                            <div>
                              <b>Total</b>
                              <b>{money(row.total)}</b>
                            </div>
                          )}
                        </div>
                      );
                    }}
                  />
                  {mode === "line" ? (
                    <Area
                      type="monotone"
                      dataKey={selected || "total"}
                      stroke={color}
                      strokeWidth={2.6}
                      fill="url(#revenueFill)"
                      dot={
                        rows.length <= 7
                          ? { r: 3, strokeWidth: 2, fill: "white" }
                          : false
                      }
                      activeDot={{ r: 5, stroke: "white", strokeWidth: 2 }}
                      isAnimationActive={false}
                    />
                  ) : (
                    visible.map((x) => (
                      <Bar
                        key={x.key}
                        dataKey={x.key}
                        fill={x.color}
                        stackId="income"
                        maxBarSize={40}
                        isAnimationActive={false}
                      />
                    ))
                  )}
                </ComposedChart>
              </ResponsiveContainer>
            )}
          </div>
          <div className={s.legend}>
            {sources.map((x) => (
              <button
                key={x.key}
                aria-pressed={selected === x.key}
                onClick={() => setSelected(selected === x.key ? null : x.key)}
                style={{ "--accent": x.color } as CSSProperties}
              >
                <span>
                  <i />
                  {x.label}
                </span>
                <strong>{money(finance.distribution[x.key])}</strong>
              </button>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
