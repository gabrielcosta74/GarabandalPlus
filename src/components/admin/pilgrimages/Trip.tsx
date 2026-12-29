"use client";
import { useState } from "react";
import Link from "next/link";
import { MapPin } from "lucide-react";
import type { AdminPilgrimage } from "../../../lib/admin-pilgrimages";
import type { TripMoney } from "../../../lib/admin-dashboard/trips";
import { Count } from "../dashboard/Count";
import { euros } from "../dashboard/format";
import { countdown, dates, seats, shortTitle, stateLabel } from "./list";
import { shortcuts, TripMenu, tripHref, type TripAction } from "./TripMenu";
import s from "./pilgrimages.module.css";

export type MoneyState = "loading" | "failed" | "ready";
type Props = {
  item: AdminPilgrimage;
  today: string;
  money?: TripMoney;
  state: MoneyState;
  onAction: TripAction;
};
const plural = (n: number, one: string, many: string) =>
  `${n} ${n === 1 ? one : many}`;

/** The title beside it is the link people read; this one is only for the pointer. */
function Cover({ item }: { item: AdminPilgrimage }) {
  const src = item.cover_image;
  const [failed, setFailed] = useState(false);
  return (
    <Link
      href={tripHref(item.id)}
      className={s.cover}
      tabIndex={-1}
      aria-hidden
    >
      {src && !failed ? (
        <img src={src} alt="" loading="lazy" onError={() => setFailed(true)} />
      ) : (
        <MapPin size={22} />
      )}
    </Link>
  );
}
function Amount({ value, state }: { value: number; state: MoneyState }) {
  if (state === "loading")
    return <strong className={s.wait} aria-label="A carregar" />;
  return (
    <strong>
      {state === "failed" ? "—" : <Count value={value} format={euros} />}
    </strong>
  );
}

/** A trip that is still ahead: everything the day needs, one click away. */
export function TripCard({
  item,
  today,
  money,
  state,
  onAction,
  onOverdue,
}: Props & { onOverdue: () => void }) {
  const { total, free, pending, taken } = seats(item);
  const [main, ...others] = shortcuts(item);
  const label = stateLabel(item.status);
  const late = money?.overdue.length || 0;
  return (
    <>
      <Cover item={item} />
      <div className={s.name}>
        <h2>
          <Link href={tripHref(item.id)}>
            {shortTitle(item.title)}
          </Link>
        </h2>
        <p>
          {dates(item)} <b>{countdown(item, today)}</b>
          {label && <span className={s.state}>{label}</span>}
        </p>
      </div>
      <TripMenu item={item} onAction={onAction} />
      <dl className={s.figures}>
        <div className={s.seats}>
          <dt>Lugares</dt>
          <dd>
            {total ? (
              <>
                <strong>
                  {taken}
                  <small> de {total}</small>
                </strong>
                <span className={s.bar} aria-hidden>
                  <i style={{ width: `${(taken * 100) / total}%` }} />
                </span>
                <span>
                  {free ? plural(free, "livre", "livres") : "Esgotada"}
                  {pending > 0 && ` · ${pending} por confirmar`}
                </span>
              </>
            ) : (
              <span>Sem lotação definida</span>
            )}
          </dd>
        </div>
        <div>
          <dt>Recebido</dt>
          <dd>
            <Amount value={money?.received || 0} state={state} />
          </dd>
        </div>
        <div>
          <dt>Por receber</dt>
          <dd>
            <Amount value={money?.outstanding || 0} state={state} />
            {late > 0 && (
              <button
                type="button"
                className={s.late}
                aria-label={plural(
                  late,
                  "reserva em atraso",
                  "reservas em atraso",
                )}
                onClick={onOverdue}
              >
                {late} em atraso
              </button>
            )}
          </dd>
        </div>
      </dl>
      <nav
        className={s.shortcuts}
        aria-label={`Atalhos de ${shortTitle(item.title)}`}
      >
        <Link href={main.href} className={s.solid}>
          <main.Icon size={18} />
          {main.label}
        </Link>
        {others.map(({ label, href, Icon }) => (
          <Link key={label} href={href}>
            <Icon size={18} />
            {label}
          </Link>
        ))}
      </nav>
    </>
  );
}

/** A trip that is over, or a test one: a single line. */
export function TripRow({ item, money, state, onAction }: Omit<Props, "today">) {
  const people = Math.max(0, Number(item.confirmed_pax) || 0);
  return (
    <>
      <Cover item={item} />
      <div className={s.name}>
        <h3>
          <Link href={tripHref(item.id)}>
            {shortTitle(item.title)}
          </Link>
        </h3>
        <p>{dates(item)}</p>
      </div>
      <span className={s.people}>
        {people
          ? plural(people, "peregrino", "peregrinos")
          : "Sem inscrições no site"}
      </span>
      <span className={s.total}>
        {state === "ready" && money?.received ? euros(money.received) : ""}
      </span>
      <TripMenu item={item} full onAction={onAction} />
    </>
  );
}
