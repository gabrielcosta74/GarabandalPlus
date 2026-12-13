"use client";
import { useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  Bell,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock3,
  FileCheck2,
  Package,
  Users,
  Wallet,
  Plane,
  Mail,
  SquareArrowOutUpRight,
} from "lucide-react";
import {
  bookingHref,
  civilDay,
  money,
  sources,
  type FinanceData,
  type OperationsData,
  type TaskGroup,
} from "../../../lib/admin-dashboard/model";
import { ActivityPanel } from "./Activity";
import { ActivityIcon } from "./ActivityIcon";
import { Revenue } from "./Revenue";
import s from "./dashboard.module.css";

const groups: {
  key: TaskGroup;
  label: string;
  icon: typeof Package;
  href: string;
}[] = [
  {
    key: "invoices",
    label: "Faturação",
    icon: FileCheck2,
    href: "/admin/faturacao",
  },
  {
    key: "receipts",
    label: "Comprovativos",
    icon: Wallet,
    href: "/admin/transacoes",
  },
  {
    key: "shipping",
    label: "Por enviar",
    icon: Package,
    href: "/admin/encomendas",
  },
  {
    key: "overdue",
    label: "Reservas em atraso",
    icon: Clock3,
    href: "/admin/peregrinacoes",
  },
  {
    key: "members",
    label: "Quotas vencidas",
    icon: Users,
    href: "/admin/membros",
  },
];
const dateLabel = (
  date: string,
  options: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" },
) =>
  new Intl.DateTimeFormat("pt-PT", {
    timeZone: "Europe/Lisbon",
    ...options,
  }).format(new Date(date.length === 10 ? `${date}T12:00:00Z` : date));
const numberLabel = (value: number | null | undefined) =>
  value == null ? "—" : new Intl.NumberFormat("pt-PT").format(value);
const amountLabel = (value: number | null | undefined) =>
  value == null ? "—" : money(value);

export type DashboardViewProps = {
  operations?: OperationsData;
  finance?: FinanceData;
  operationsError?: string;
  financeError?: string;
  refreshing: boolean;
  onRefresh: () => void;
  range: string;
  onRange: (value: string) => void;
  customFrom: string;
  customTo: string;
  onCustom: (from: string, to: string) => void;
};

const shortcuts = [
  ["Transações", "/admin/transacoes", Wallet],
  ["Caixa de entrada", "/admin/email", Mail],
  ["Membros", "/admin/membros", Users],
  ["Peregrinações", "/admin/peregrinacoes", Plane],
  ["Encomendas", "/admin/encomendas", Package],
  ["Faturação", "/admin/faturacao", FileCheck2],
] as const;
function Priorities({ data, total }: { data?: OperationsData; total: string }) {
  const [group, setGroup] = useState<TaskGroup | "all">("all");
  const [expanded, setExpanded] = useState(false);
  const tasks =
    data?.tasks.filter((t) => group === "all" || group === t.group) || [];
  const current = groups.find((g) => g.key === group);
  return (
    <section id="tarefas" className={s.panel}>
      <div className={s.heading}>
        <h2>
          A tratar <span>{total}</span>
        </h2>
        <label className={s.select}>
          <select
            aria-label="Filtrar pendências"
            value={group}
            onChange={(e) => {
              setExpanded(false);
              setGroup(e.target.value as typeof group);
            }}
          >
            <option value="all">Todas</option>
            {groups.map((g) => (
              <option key={g.key} value={g.key}>
                {g.label} ({numberLabel(data?.counts[g.key])})
              </option>
            ))}
          </select>
          <ChevronDown size={14} />
        </label>
      </div>
      <div className={s.taskGroups}>
        {groups.map((g) => (
          <button
            key={g.key}
            onClick={() => {
              setGroup(group === g.key ? "all" : g.key);
              setExpanded(false);
            }}
            aria-pressed={group === g.key}
          >
            <g.icon size={16} />
            <span>{g.label}</span>
            <b>{numberLabel(data?.counts[g.key])}</b>
          </button>
        ))}
      </div>
      <div className={s.list}>
        {tasks.slice(0, expanded ? 100 : 4).map((t) => {
          const g = groups.find((g) => g.key === t.group)!;
          return (
            <Link
              key={t.id}
              href={t.href}
              prefetch={false}
              title={t.action}
              className={s.row}
            >
              <span className={s.icon} data-kind={g.key}>
                <g.icon size={17} />
              </span>
              <span className={s.copy}>
                <strong>{t.title.replace(/^Sócio /, "Membro ")}</strong>
                <small>{t.detail}</small>
              </span>
              <span className={s.trailing}>
                {t.amount != null && <strong>{money(t.amount)}</strong>}
                <small>{t.since && dateLabel(t.since)}</small>
              </span>
              <ChevronRight size={16} />
            </Link>
          );
        })}
        {!tasks.length && (
          <p className={s.empty}>
            {!data ||
            (current
              ? data.counts[current.key] === null
              : data.errors.length > 0) ? (
              "Sem dados disponíveis."
            ) : (
              <>
                <CheckCircle2 size={18} /> Tudo em dia
              </>
            )}
          </p>
        )}
      </div>
      {tasks.length > 4 && (
        <button className={s.footer} onClick={() => setExpanded(!expanded)}>
          {expanded ? "Mostrar menos" : "Ver mais pendências"}
          <ChevronDown size={15} />
        </button>
      )}
      {current && (
        <Link className={s.footer} href={current.href}>
          Abrir {current.label.toLowerCase()} <ArrowRight size={15} />
        </Link>
      )}
    </section>
  );
}
function Trips({ data }: { data?: OperationsData }) {
  const [index, setIndex] = useState(0);
  const trips = data?.upcoming || [];
  const trip = trips[index] || trips[0];
  const occupied = trip ? Math.max(0, trip.capacity - trip.available) : 0;
  const days =
    trip && data
      ? Math.round(
          (Date.parse(trip.startDate.slice(0, 10)) -
            Date.parse(civilDay(new Date(data.updatedAt)))) /
            86400000,
        )
      : 0;
  return (
    <section id="partidas" className={s.panel}>
      <div className={s.heading}>
        <h2>Próximas partidas</h2>
        <Link
          aria-label="Todas as peregrinações"
          className={s.iconBtn}
          href="/admin/peregrinacoes"
        >
          <ArrowUpRight size={18} />
        </Link>
      </div>
      {!trip ? (
        <p className={s.empty}>
          {data && !data.errors.length
            ? "Sem partidas agendadas."
            : "Sem dados disponíveis."}
        </p>
      ) : (
        <>
          <div className={s.tripList}>
            {trips.map((t, i) => (
              <button
                aria-pressed={trip.id === t.id}
                key={t.id}
                onClick={() => setIndex(i)}
              >
                <span>{dateLabel(t.startDate)}</span>
                <strong>{t.title}</strong>
                <ChevronRight size={15} />
              </button>
            ))}
          </div>
          <div className={s.occupancy}>
            <Link href={"/admin/peregrinacoes/" + trip.id}>
              {trip.title} <ArrowUpRight size={15} />
            </Link>
            <small>
              {dateLabel(trip.startDate, {
                day: "numeric",
                month: "long",
                year: "numeric",
              })}{" "}
              ·{" "}
              {days === 0
                ? "Hoje"
                : days === 1
                  ? "Amanhã"
                  : "Em " + days + " dias"}
            </small>
            <div>
              <b>
                {occupied} / {trip.capacity} lugares
              </b>
              <span>{trip.available} livres</span>
            </div>
            <progress
              max={trip.capacity || 1}
              value={Math.min(occupied, trip.capacity)}
              aria-label="Lugares ocupados"
            />
            <small>
              {trip.confirmed} confirmados · {trip.reserved} sem pagamento
            </small>
            <div>
              <span>
                Recebido<strong>{amountLabel(trip.received)}</strong>
              </span>
              <span>
                Por receber<strong>{amountLabel(trip.outstanding)}</strong>
              </span>
            </div>
            <small>
              {numberLabel(trip.pendingReceipts)} comprovativos ·{" "}
              {numberLabel(trip.overdueBookings)} reservas em atraso
            </small>
          </div>
          <Link className={s.footer} href={bookingHref(trip.id)}>
            Gerir inscrições <ArrowRight size={15} />
          </Link>
        </>
      )}
    </section>
  );
}
function Period({ finance }: { finance?: FinanceData }) {
  if (!finance || !finance.series.length) return null;
  return (
    <small className={s.period}>
      {dateLabel(finance.series[0].date)} –{" "}
      {dateLabel(finance.series[finance.series.length - 1].date)}
    </small>
  );
}
function Receipts({ finance }: { finance?: FinanceData }) {
  const [more, setMore] = useState(false);
  return (
    <section className={s.panel}>
      <div className={s.heading}>
        <h2>Recebimentos</h2>
        <Link className={s.textLink} href="/admin/transacoes">
          Transações <ArrowUpRight size={15} />
        </Link>
      </div>
      <Period finance={finance} />
      <div className={s.list}>
        {finance?.transactions.slice(0, more ? 12 : 5).map((tx) => {
          return (
            <Link
              prefetch={false}
              href={tx.href}
              className={s.row}
              data-source={tx.source}
              key={tx.id}
            >
              <ActivityIcon kind={tx.source} />
              <span className={s.copy}>
                <strong>{tx.name}</strong>
                <small>{tx.detail}</small>
              </span>
              <span className={s.category}>
                {sources.find((x) => x.key === tx.source)?.label}
              </span>
              <span className={s.trailing}>
                <strong>{money(tx.amount)}</strong>
                <small>{dateLabel(tx.date)}</small>
              </span>
              <ChevronRight size={16} />
            </Link>
          );
        })}
      </div>
      {!finance?.transactions.length && (
        <p className={s.empty}>
          {finance
            ? "Sem recebimentos neste período."
            : "Sem dados disponíveis."}
        </p>
      )}
      {(finance?.transactions.length || 0) > 5 && (
        <button className={s.footer} onClick={() => setMore(!more)}>
          {more ? "Mostrar menos" : "Ver mais recebimentos"}
          <ChevronDown size={15} />
        </button>
      )}
    </section>
  );
}
function Stat({
  href,
  label,
  value,
  kind,
}: {
  href: string;
  label: string;
  value: string;
  kind: string;
}) {
  return (
    <Link href={href} className={s.stat}>
      <ActivityIcon kind={kind} />
      <span>
        {label}
        <strong key={value}>{value}</strong>
      </span>
      <ArrowUpRight size={15} />
    </Link>
  );
}
export default function DashboardView(props: DashboardViewProps) {
  const {
    operations: ops,
    finance,
    operationsError,
    financeError,
    onRefresh,
    refreshing,
  } = props;
  const dialog = useRef<HTMLDialogElement>(null);
  const [unread, setUnread] = useState(0);
  const counts = Object.values(ops?.counts || {});
  const total = counts.some((x) => x != null)
    ? numberLabel(counts.reduce<number>((a, x) => a + (x || 0), 0)) +
      (counts.includes(null) ? "+" : "")
    : "—";
  const partial = operationsError || financeError || ops?.errors.length;
  return (
    <div className={s.dashboard}>
      <header className={s.header}>
        <div>
          <h1>Visão geral</h1>
          <p>
            {ops &&
              dateLabel(ops.updatedAt, {
                weekday: "long",
                day: "numeric",
                month: "long",
                year: "numeric",
              })}
          </p>
        </div>
        <span className={s.sync} data-error={!!partial}>
          <i />
          {partial
            ? "Dados parciais"
            : ops
              ? "Sincronizado às " +
                dateLabel(ops.updatedAt, { hour: "2-digit", minute: "2-digit" })
              : "A sincronizar"}
        </span>
        <button
          className={s.bell}
          aria-label={"Notificações · " + unread + " por ler"}
          onClick={() => dialog.current?.showModal()}
        >
          <Bell size={19} />
          {unread > 0 && <i />}
        </button>
        <details
          className={s.shortcuts}
          onKeyDown={(e) => {
            if (e.key === "Escape") e.currentTarget.open = false;
          }}
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget))
              e.currentTarget.open = false;
          }}
        >
          <summary className={s.primary}>
            <SquareArrowOutUpRight size={15} />
            Atalhos
            <ChevronDown size={14} />
          </summary>
          <div>
            {shortcuts.map(([title, url, Icon]) => (
              <Link key={url} href={url}>
                <Icon size={16} />
                {title}
              </Link>
            ))}
          </div>
        </details>
      </header>
      {partial ? (
        <div role="alert" className={s.warning}>
          {[operationsError, financeError, ...(ops?.errors || [])]
            .filter(Boolean)
            .join(" · ")}{" "}
          <button onClick={onRefresh} disabled={refreshing}>
            Tentar novamente
          </button>
        </div>
      ) : null}
      <div className={s.stats}>
        <Stat
          label="Membros ativos"
          kind="member"
          value={numberLabel(ops?.activeMembers)}
          href="/admin/membros"
        />
        <Stat
          label="Reservas confirmadas"
          kind="booking"
          value={numberLabel(ops?.confirmedBookings)}
          href="/admin/peregrinacoes"
        />
        <Stat
          label="Por receber em viagens"
          kind="balance"
          value={amountLabel(ops?.outstanding)}
          href="#partidas"
        />
        <Stat label="Pendências" kind="pending" value={total} href="#tarefas" />
      </div>
      <div className={s.grid}>
        <Revenue {...props} />
        <ActivityPanel dialog={dialog} onUnread={setUnread} />
        <Priorities data={ops} total={total} />
        <Trips data={ops} />
        <Receipts finance={finance} />
        <section className={s.panel}>
          <div className={s.heading}>
            <h2>Loja</h2>
            <Link href="/admin/loja" className={s.textLink}>
              Stock <ArrowUpRight size={15} />
            </Link>
          </div>
          <Period finance={finance} />
          <div className={s.shop}>
            {[
              ["Encomendas pagas", numberLabel(finance?.orders.value)],
              ["Valor médio", amountLabel(finance?.averageOrder.value)],
              ["Receita", amountLabel(finance?.distribution.store)],
            ].map(([key, v]) => (
              <div key={key}>
                {key}
                <strong>{v}</strong>
              </div>
            ))}
          </div>
          <div className={s.heading}>
            <h3>Stock baixo</h3>
          </div>
          <div className={s.list}>
            {ops?.lowStock?.map((item) => (
              <Link className={s.row} key={item.id} href="/admin/loja">
                <span className={s.copy}>{item.name}</span>
                <b>{item.stock} un.</b>
              </Link>
            ))}
          </div>
          {!ops?.lowStock?.length && (
            <p className={s.empty}>
              {ops?.lowStock ? "Stock em dia." : "Stock indisponível."}
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
