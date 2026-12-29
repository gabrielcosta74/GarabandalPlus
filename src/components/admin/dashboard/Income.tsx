"use client";
import { useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowDownRight, ArrowUpRight, CalendarDays } from "lucide-react";
import {
  civilDay,
  money,
  type RevenuePoint,
  type Source,
} from "../../../lib/admin-dashboard/model";
import type { DashboardViewProps } from "./DashboardView";
import { Count } from "./Count";
import { dayLabel, euros, monthName } from "./format";
import s from "./dashboard.module.css";

const sources: { key: Source; label: string }[] = [
  { key: "pilgrimages", label: "Peregrinações" },
  { key: "donations", label: "Donativos" },
  { key: "quotas", label: "Quotas" },
  { key: "store", label: "Loja" },
];
const ranges = [
  ["7", "7 dias"],
  ["30", "30 dias"],
  ["90", "90 dias"],
  ["year", "Este ano"],
] as const;
type Step = "day" | "week" | "month";
type Bucket = RevenuePoint & { total: number; end: string };
function buckets(points: RevenuePoint[], step: Step) {
  const result = new Map<string, Bucket>();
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

/** What came in, how it compares and when. Everything else on the page is a detail of this. */
export function Income({
  finance,
  financeError,
  range,
  onRange,
  customFrom,
  customTo,
  onCustom,
  actions,
}: DashboardViewProps & { actions: ReactNode }) {
  const [selected, setSelected] = useState<Source | null>(null);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState("");
  const [hover, setHover] = useState<number | null>(null);
  const still = useReducedMotion();
  // Enough bars to see the rhythm, never so many that they become noise.
  const length = finance?.series.length || 0;
  const step: Step = length <= 31 ? "day" : length <= 120 ? "week" : "month";
  const rows = useMemo(
    () => buckets(finance?.series || [], step),
    [finance, step],
  );
  const of = (row: Bucket) => (selected ? row[selected] : row.total);
  const highest = Math.max(1, ...rows.map((row) => row.total));
  const name = (row: Bucket) =>
    step === "month"
      ? monthName(row.date.slice(0, 7))
      : dayLabel(row.date) +
        (row.end !== row.date ? " – " + dayLabel(row.end) : "");
  const total = finance
    ? selected
      ? finance.distribution[selected]
      : finance.revenue.value
    : 0;
  // The comparison only exists for the whole; a part must not borrow it.
  const trend = selected ? null : finance?.revenue.trend;
  const today = civilDay(new Date());
  const at = hover == null ? undefined : rows[hover];
  return (
    <section className={s.income} aria-labelledby="income">
      <div className={s.incomeTop}>
        <div className={s.ranges} role="group" aria-label="Período">
          {ranges.map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={!editing && range === value}
              onClick={() => {
                setEditing(false);
                onRange(value);
              }}
            >
              {!editing && range === value && (
                <motion.i
                  layoutId="range"
                  transition={{ duration: still ? 0 : 0.28, ease: [0.22, 1, 0.36, 1] }}
                />
              )}
              <span>{label}</span>
            </button>
          ))}
          <button
            type="button"
            aria-label="Escolher datas"
            title="Escolher datas"
            aria-expanded={editing}
            aria-pressed={editing || range === "custom"}
            onClick={() => setEditing((open) => !open)}
          >
            {(editing || range === "custom") && (
              <motion.i
                layoutId="range"
                transition={{ duration: still ? 0 : 0.28, ease: [0.22, 1, 0.36, 1] }}
              />
            )}
            <span>
              <CalendarDays size={17} />
            </span>
          </button>
        </div>
        {actions}
      </div>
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
              setError("Escolhe até 366 dias, com o início antes do fim.");
              return;
            }
            setError("");
            onCustom(from, to);
            onRange("custom");
            setEditing(false);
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
          <button>Ver</button>
          {error && <p role="alert">{error}</p>}
        </form>
      )}
      <div className={s.incomeBody}>
        <div>
          <h2 id="income">
            {selected
              ? sources.find((x) => x.key === selected)!.label
              : "Recebido"}
            {range === "custom" && finance && (
              <span>
                {" "}
                de {dayLabel(customFrom)} a {dayLabel(customTo)}
              </span>
            )}
          </h2>
          {finance ? (
            <p className={s.total}>
              <Count value={total} format={money} />
            </p>
          ) : (
            <p className={s.total} data-empty>
              {financeError ? "Sem dados" : "0,00 €"}
            </p>
          )}
          <p className={s.trend} data-down={trend != null && trend < 0}>
            {selected && finance ? (
              `${Math.round((total / (finance.revenue.value || 1)) * 100)}% do que entrou`
            ) : trend != null ? (
              <>
                {trend < 0 ? (
                  <ArrowDownRight size={17} />
                ) : (
                  <ArrowUpRight size={17} />
                )}
                {Math.abs(trend).toLocaleString("pt-PT", {
                  maximumFractionDigits: 0,
                })}
                % {trend < 0 ? "abaixo" : "acima"} do período anterior
              </>
            ) : (
              "\u00a0"
            )}
          </p>
        </div>
        <div className={s.chart} onMouseLeave={() => setHover(null)}>
          <div className={s.bars} aria-hidden="true">
            {rows.map((row, i) => (
              <div
                key={row.date}
                onMouseEnter={() => setHover(i)}
                onClick={() => setHover(i)}
                data-on={hover === i}
                data-dim={hover != null && hover !== i}
                style={
                  {
                    "--all": row.total / highest,
                    "--part": of(row) / highest,
                    "--i": i / rows.length,
                  } as CSSProperties
                }
              >
                <i />
                <b />
              </div>
            ))}
            {!finance &&
              !financeError &&
              Array.from({ length: 30 }, (_, i) => (
                <div
                  key={i}
                  style={
                    {
                      "--all": 0.12 + 0.1 * Math.abs(Math.sin(i)),
                      "--part": 0,
                      "--i": i / 30,
                    } as CSSProperties
                  }
                >
                  <i />
                </div>
              ))}
          </div>
          {rows.length > 0 && (
            <div className={s.axis} aria-hidden="true">
              <span>{name(rows[0])}</span>
              <span>{name(rows[rows.length - 1])}</span>
            </div>
          )}
          {at && (
            <div
              className={s.tip}
              aria-hidden="true"
              style={{
                left: `clamp(100px, ${((hover! + 0.5) / rows.length) * 100}%, calc(100% - 100px))`,
              }}
            >
              <span>{name(at)}</span>
              <strong>{money(of(at))}</strong>
              {!selected &&
                sources.map(
                  (x) =>
                    at[x.key] > 0 && (
                      <div key={x.key}>
                        {x.label}
                        <span>{money(at[x.key])}</span>
                      </div>
                    ),
                )}
            </div>
          )}
          <table className="sr-only">
            <caption>Recebido por período</caption>
            <tbody>
              {rows.map((row) => (
                <tr key={row.date}>
                  <th scope="row">{name(row)}</th>
                  <td>{money(of(row))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <div className={s.sources} role="group" aria-label="Origem do dinheiro">
        {sources.map((x) => (
          <button
            key={x.key}
            type="button"
            aria-pressed={selected === x.key}
            onClick={() => setSelected(selected === x.key ? null : x.key)}
          >
            <span>{x.label}</span>
            <strong>{euros(finance?.distribution[x.key])}</strong>
          </button>
        ))}
      </div>
    </section>
  );
}
