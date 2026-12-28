"use client";
import { ChevronRight } from "lucide-react";
import { Count } from "../dashboard/Count";
import { euros, monthName } from "../dashboard/format";
import { guestNames, Uncounted, type GuestList } from "./Guests";
import { calendar, totals, type Entry, type Filter } from "./model";
import { people, type SeatUse } from "./order";
import s from "./trip.module.css";

const plural = (n: number, one: string, many: string) =>
  `${n} ${n === 1 ? one : many}`;

/** Every seat of the trip is a dot: registered, still without the fee, without a booking, or free. */
function Seats({
  use,
  guests,
  onFilter,
}: {
  use: SeatUse;
  guests: GuestList;
  onFilter: (filter: Filter) => void;
}) {
  const { total, registered, unpaid, outside, free } = use;
  if (!total) return null;
  const names = guestNames(guests.data?.people || []);
  const paid = registered - unpaid;
  return (
    <section className={s.seats} aria-labelledby="lugares">
      <h2 id="lugares">Lugares</h2>
      <p className={s.figure} data-over={free < 0 || undefined}>
        {free > 0 ? (
          <>
            <Count value={free} format={(v) => String(Math.round(v))} />
            <small>{free === 1 ? "livre" : "livres"}</small>
          </>
        ) : free === 0 ? (
          "Sem vagas"
        ) : (
          `${people(-free)} a mais`
        )}
      </p>
      <div className={s.dots} aria-hidden data-many={total > 100 || undefined}>
        {Array.from({ length: Math.min(total, 200) }, (_, i) => (
          <i
            key={i}
            style={{ "--i": i } as React.CSSProperties}
            data-seat={
              i < paid
                ? "taken"
                : i < registered
                  ? "held"
                  : i < registered + outside
                    ? "guest"
                    : "free"
            }
          />
        ))}
      </div>
      <ul className={s.seatList}>
        <li>
          <i data-seat="taken" aria-hidden />
          <span>Inscritos</span>
          <b>{registered}</b>
        </li>
        {unpaid > 0 && (
          <li>
            <button type="button" onClick={() => onFilter("fee")}>
              <i data-seat="held" aria-hidden />
              <span>dos quais {unpaid} sem taxa paga</span>
              <ChevronRight size={16} />
            </button>
          </li>
        )}
        <li>
          <button type="button" onClick={() => onFilter("guests")}>
            <i data-seat="guest" aria-hidden />
            <span>Sem inscrição</span>
            <b>{outside}</b>
            <ChevronRight size={16} />
          </button>
          {names && <p>{names}</p>}
        </li>
        <li>
          <i data-seat="free" aria-hidden />
          <span>Livres, de {total}</span>
          <b>{Math.max(0, free)}</b>
        </li>
      </ul>
      <Uncounted use={use} guests={guests} />
    </section>
  );
}

export function Overview({
  use,
  guests,
  entries,
  filter,
  onFilter,
  onSeats,
}: {
  use: SeatUse;
  guests: GuestList;
  entries: Entry[];
  filter: Filter;
  onFilter: (filter: Filter) => void;
  /** Asked from the seats, further away from the list. */
  onSeats: (filter: Filter) => void;
}) {
  const { received, owed } = totals(entries);
  const all = received + owed;
  const months = calendar(entries);
  const top = Math.max(...months.map((m) => m.amount), 1);
  const last = months
    .filter((m) => m.key.startsWith("due:2"))
    .at(-1)
    ?.key.slice(4);
  return (
    <div className={s.overview}>
      <section aria-labelledby="recebido">
        <h2 id="recebido">Recebido</h2>
        <p className={s.money}>
          <Count value={received} format={euros} />
        </p>
        <div className={s.track} aria-hidden>
          <i style={{ width: `${all ? (received * 100) / all : 0}%` }} />
        </div>
        <p className={s.note}>
          {owed > 0 ? (
            <>
              Faltam <b>{euros(owed)}</b> de {euros(all)}
            </>
          ) : (
            all > 0 && "Está tudo pago"
          )}
        </p>
      </section>
      {months.length > 0 && (
        <section aria-labelledby="entrar">
          <h2 id="entrar">
            Por entrar{last && ` até ${monthName(last)} de ${last.slice(0, 4)}`}
          </h2>
          <div className={s.months} role="group" aria-label="Filtrar por mês">
            {months.map((month, i) => {
              const late = month.key === "late";
              const name = late
                ? "Em atraso"
                : month.key.length > 4
                  ? monthName(month.key.slice(4))
                  : "Sem data";
              return (
                <button
                  key={month.key}
                  type="button"
                  data-late={late || undefined}
                  aria-pressed={filter === month.key}
                  aria-label={`${name}: ${euros(month.amount)} de ${plural(month.bookings, "reserva", "reservas")}`}
                  onClick={() =>
                    onFilter(filter === month.key ? "all" : month.key)
                  }
                  style={{ "--i": i } as React.CSSProperties}
                >
                  <b>{euros(month.amount)}</b>
                  <i>
                    <i style={{ height: `${(month.amount * 100) / top}%` }} />
                  </i>
                  <span>
                    {late || name === "Sem data"
                      ? name
                      : monthName(month.key.slice(4), "short")}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}
      <Seats use={use} guests={guests} onFilter={onSeats} />
    </div>
  );
}
