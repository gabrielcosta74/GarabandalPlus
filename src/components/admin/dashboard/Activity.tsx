"use client";
import { useEffect, useMemo, useState, type RefObject } from "react";
import Link from "next/link";
import {
  Bell,
  BellOff,
  BellRing,
  Volume2,
  VolumeX,
  ChevronRight,
  X,
} from "lucide-react";
import { useAdminNotifications } from "../../../context/AdminNotificationContext";
import { useAlertPreferences } from "../useAlertPreferences";
import { ActivityIcon } from "./ActivityIcon";
import {
  notificationItem,
  type Activity,
} from "../../../lib/admin-dashboard/activity";
import s from "./dashboard.module.css";

const filters = ["Tudo", "Peregrinações", "Quotas", "Loja", "Doações"] as const;
const types = {
  Peregrinações: "booking",
  Quotas: "member",
  Loja: "order",
  Doações: "donation",
} as const;
function relativeTime(date: string, now: number) {
  const minutes = Math.floor((now - Date.parse(date)) / 60000);
  if (minutes < 1) return "Agora";
  if (minutes < 60) return minutes + " min";
  if (minutes < 1440) return Math.floor(minutes / 60) + " h";
  return new Date(date).toLocaleDateString("pt-PT", {
    day: "numeric",
    month: "short",
    timeZone: "Europe/Lisbon",
  });
}
function Feed({
  items,
  loading,
  short = false,
}: {
  items: Activity[];
  loading: boolean;
  short?: boolean;
}) {
  const [filter, setFilter] = useState<(typeof filters)[number]>("Tudo");
  const [unreadOnly, setUnreadOnly] = useState(false);
  const { markAsRead } = useAdminNotifications();
  const list = items
    .filter((item) => !unreadOnly || item.unread)
    .filter((n) => filter === "Tudo" || n.type === types[filter]);
  const now = Date.now();
  return (
    <>
      {!short && (
        <label className={s.filterUnread}>
          <input
            type="checkbox"
            checked={unreadOnly}
            onChange={(event) => setUnreadOnly(event.target.checked)}
          />
          Só por ler ({items.filter((n) => n.unread).length})
        </label>
      )}
      <div className={s.tabs}>
        {filters.map((f) => (
          <button
            key={f}
            aria-pressed={filter === f}
            onClick={() => setFilter(f)}
          >
            {f}
          </button>
        ))}
      </div>
      <div className={s.feed} data-preview={short} key={filter}>
        {list.slice(0, short ? 5 : undefined).map((n) => {
          return (
            <Link
              key={n.id}
              className={s.event}
              data-kind={n.type}
              prefetch={false}
              href={n.href}
              title={n.title + " — " + n.detail}
              onClick={() => {
                if (n.unread) void markAsRead(n.id);
              }}
            >
              <ActivityIcon kind={n.type} />
              <span className={s.copy}>
                <strong>{n.title}</strong>
                <small>{n.detail}</small>
              </span>
              <span className={s.trailing}>
                {n.amount && <strong>{n.amount}</strong>}
                <time dateTime={n.date}>
                  {relativeTime(n.date, now)}
                  {n.unread && <i aria-label="Por ler" />}
                </time>
              </span>
            </Link>
          );
        })}
        {!list.length && (
          <p className={s.empty}>
            {loading ? "A carregar…" : "Sem atividade recente neste filtro."}
          </p>
        )}
      </div>
    </>
  );
}

export function ActivityPanel({
  dialog,
  onUnread,
}: {
  onUnread: (n: number) => void;
  dialog: RefObject<HTMLDialogElement>;
}) {
  const { notifications, failed, isLoading, refreshCounts } =
    useAdminNotifications();
  const { popups, sound, togglePopups, toggleSound } = useAlertPreferences();
  const items = useMemo(
    () => notifications.map(notificationItem),
    [notifications],
  );
  const unread = items.filter((n) => n.unread).length;
  useEffect(() => onUnread(unread), [onUnread, unread]);
  const feedProps = { items, loading: isLoading };
  const warning = failed && (
    <div className={s.warning}>
      Avisos indisponíveis.{" "}
      <button onClick={() => void refreshCounts()}>Tentar de novo</button>
    </div>
  );
  const open = () => {
    dialog.current?.showModal();
  };
  return (
    <section className={s.panel}>
      <div className={s.heading}>
        <h2>Atividade recente</h2>
        <button
          className={s.iconBtn}
          onClick={togglePopups}
          aria-label={!popups ? "Ativar pop-ups" : "Desativar pop-ups"}
          title={!popups ? "Ativar pop-ups" : "Desativar pop-ups"}
        >
          {!popups ? <BellOff size={17} /> : <BellRing size={17} />}
        </button>
      </div>
      {warning}
      <Feed {...feedProps} short />
      <button className={s.footer} onClick={open}>
        Ver notificações <ChevronRight size={15} />
      </button>
      <dialog
        className={s.drawer}
        ref={dialog}
        aria-label="Notificações"
        onClick={(e) => {
          if (e.target === e.currentTarget) dialog.current?.close();
        }}
      >
        <div>
          <div className={s.heading}>
            <h2>Notificações</h2>
            <button
              className={s.iconBtn}
              onClick={() => dialog.current?.close()}
              aria-label="Fechar"
            >
              <X size={20} />
            </button>
          </div>
          <div className={s.actions}>
            <button onClick={togglePopups}>
              {!popups ? <BellOff size={16} /> : <Bell size={16} />}
              {!popups ? "Ativar pop-ups" : "Desativar pop-ups"}
            </button>
            <button onClick={toggleSound}>
              {sound ? <Volume2 size={16} /> : <VolumeX size={16} />}
              {sound ? "Desativar som" : "Ativar som"}
            </button>
          </div>
          {warning}
          <Feed {...feedProps} />
        </div>
      </dialog>
    </section>
  );
}
