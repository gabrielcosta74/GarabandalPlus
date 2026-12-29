"use client";
import { Plus } from "lucide-react";
import { ICONS } from "./Mark";
import { stepOf, weekday } from "./model";
import { later, type Band, type Day } from "./widgets";
import s from "./logistics.module.css";

/** The whole trip in one look: where we sleep and what each day has. */
export function Days({
  days,
  bands,
  today,
  onOpen,
  onAdd,
  onHotel,
}: {
  days: Day[];
  bands: Band[];
  today: string;
  onOpen: (key: string) => void;
  onAdd: (date: string) => void;
  onHotel: (from: string, to: string) => void;
}) {
  const lanes = Math.max(1, ...bands.map(({ lane }) => lane + 1));
  return (
    <section className={s.week}>
      <h2>Dia a dia</h2>
      <div className={s.strip}>
        <div className={s.grid} style={{ "--days": days.length } as React.CSSProperties}>
          {days.map(({ date }, i) => {
            const [week, rest] = weekday(date).split(", ");
            return (
              <button
                key={date}
                type="button"
                aria-label={`Adicionar a ${weekday(date)}`}
                title="Adicionar a este dia"
                onClick={() => onAdd(date)}
                className={s.date}
                data-today={date === today || undefined}
                style={{ gridColumn: `${i * 2 + 1} / span 2`, gridRow: 1 }}
              >
                {week}
                <b>{rest.split(" ")[0]}</b>
              </button>
            );
          })}
          {/* A night goes from the middle of one day to the middle of the next. */}
          {bands.map(({ key, line, title, from, to, lane }) => {
            const place = { gridColumn: `${from * 2 + 2} / ${to * 2 + 2}`, gridRow: 2 + lane };
            return line ? (
              <button
                key={key}
                type="button"
                className={s.band}
                style={place}
                data-open={["idea", "requested"].includes(line.status) || undefined}
                title={`${line.name}, ${stepOf(line.status).label.toLowerCase()}`}
                onClick={() => onOpen(key)}
              >
                <b>{title}</b>
                <small>{stepOf(line.status).label}</small>
              </button>
            ) : (
              <button
                key={key}
                type="button"
                className={s.band}
                style={place}
                data-gap
                onClick={() => onHotel(later(days[0].date, from), later(days[0].date, to))}
              >
                <b>{title}</b>
                <small>Escolher</small>
              </button>
            );
          })}
          {days.map(({ date, items }, i) => (
            <div key={date} className={s.cell} style={{ gridColumn: `${i * 2 + 1} / span 2`, gridRow: 2 + lanes }}>
              {items.map((line) => {
                const Icon = ICONS[line.kind];
                return (
                  <button
                    key={line.key}
                    type="button"
                    aria-label={`${line.name}, ${weekday(date)}`}
                    title={line.name}
                    onClick={() => onOpen(line.key)}
                  >
                    <Icon size={18} />
                  </button>
                );
              })}
              {!items.length && (
                <button type="button" className={s.new} tabIndex={-1} aria-hidden onClick={() => onAdd(date)}>
                  <Plus size={18} />
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
