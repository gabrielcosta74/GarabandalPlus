"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AnimatePresence,
  motion,
  useDragControls,
  useReducedMotion,
} from "framer-motion";
import { Bell, CheckCheck, X } from "lucide-react";
import { useAdminNotifications } from "../../../context/AdminNotificationContext";
import {
  notificationItem,
  type Activity,
} from "../../../lib/admin-dashboard/activity";
import { TEST_ALERT, useAlertPreferences } from "../useAlertPreferences";
import { ActivityIcon } from "./ActivityIcon";
import { ago, tripName } from "./format";
import s from "./dashboard.module.css";

function Row({ item, onOpen }: { item: Activity; onOpen: () => void }) {
  return (
    <li>
      <Link
        href={item.href}
        prefetch={false}
        className={s.payment}
        onClick={onOpen}
      >
        <ActivityIcon kind={item.type} method={item.method?.key} />
        <span className={s.who}>
          <strong>{item.title}</strong>
          <span>{tripName(item.detail)}</span>
        </span>
        <span className={s.sum}>
          {item.amount && (
            <strong>
              {item.paid && "+"}
              {item.amount}
            </strong>
          )}
          <time dateTime={item.date}>{ago(item.date)}</time>
        </span>
      </Link>
    </li>
  );
}

/** Opens from the bell on a computer and from the bottom edge on a phone. */
export function Inbox() {
  const { notifications, failed, isLoading, markAsRead, markAllAsRead } =
    useAdminNotifications();
  const { popups, sound, emails, togglePopups, toggleSound, toggleEmails } = useAlertPreferences();
  const [open, setOpen] = useState(false);
  const [sheet, setSheet] = useState(false);
  const bell = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const still = useReducedMotion();
  const drag = useDragControls();
  const items = useMemo(
    () => notifications.map(notificationItem),
    [notifications],
  );
  const unread = items.filter((n) => n.unread);
  const read = items.filter((n) => !n.unread);
  function close(returnFocus = true) {
    setOpen(false);
    if (returnFocus) bell.current?.focus();
  }
  useEffect(() => {
    if (!open) return;
    panel.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    const onPointer = (e: PointerEvent) => {
      const target = e.target as Node;
      if (!panel.current?.contains(target) && !bell.current?.contains(target))
        close(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [open]);
  const hidden = sheet
    ? { y: "100%", opacity: 1, scale: 1 }
    : { y: -8, opacity: 0, scale: 0.94 };
  return (
    <div className={s.inbox}>
      <button
        ref={bell}
        type="button"
        className={s.bell}
        aria-label={
          unread.length
            ? `Notificações, ${unread.length} por ler`
            : "Notificações"
        }
        aria-expanded={open}
        onClick={() => {
          setSheet(window.matchMedia("(max-width: 640px)").matches);
          setOpen(!open);
        }}
      >
        <motion.span
          key={unread[0]?.id || "none"}
          initial={false}
          animate={
            unread.length && !still
              ? { rotate: [0, -14, 11, -7, 4, 0] }
              : undefined
          }
          transition={{ duration: 0.7 }}
        >
          <Bell size={20} />
        </motion.span>
        {unread.length > 0 && (
          <motion.i
            key={unread.length}
            initial={still ? false : { scale: 0.4 }}
            animate={{ scale: 1 }}
            transition={{ type: "spring", stiffness: 520, damping: 22 }}
          >
            {unread.length > 9 ? "9+" : unread.length}
          </motion.i>
        )}
      </button>
      <AnimatePresence>
        {open && sheet && (
          <motion.div
            key="veil"
            className={s.veil}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          />
        )}
        {open && (
          <motion.div
            key="panel"
            ref={panel}
            role="dialog"
            aria-label="Notificações"
            tabIndex={-1}
            className={s.inboxPanel}
            initial={still ? { opacity: 0 } : hidden}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={
              still
                ? { opacity: 0 }
                : { ...hidden, transition: { duration: 0.18, ease: "easeIn" } }
            }
            transition={
              still
                ? { duration: 0 }
                : { type: "spring", stiffness: 420, damping: 34 }
            }
            drag={sheet ? "y" : false}
            dragControls={drag}
            dragListener={false}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 1 }}
            onDragEnd={(_, info) => {
              if (info.offset.y > 110 || info.velocity.y > 500) close();
            }}
          >
            <div
              className={s.inboxHead}
              onPointerDown={(e) => sheet && drag.start(e)}
            >
              <h2>Notificações</h2>
              {unread.length > 0 && (
                <button
                  type="button"
                  aria-label="Marcar todas como lidas"
                  title="Marcar todas como lidas"
                  onClick={() => void markAllAsRead()}
                >
                  <CheckCheck size={19} />
                </button>
              )}
              <button
                type="button"
                aria-label="Fechar"
                onClick={() => close()}
              >
                <X size={19} />
              </button>
            </div>
            <div className={s.inboxList}>
              {failed && (
                <p className={s.empty}>
                  Não foi possível atualizar as notificações.
                </p>
              )}
              {[
                ["Novas", unread] as const,
                ["Anteriores", read] as const,
              ].map(
                ([title, list]) =>
                  list.length > 0 && (
                    <section key={title} aria-label={title}>
                      <h3>{title}</h3>
                      <ul data-unread={title === "Novas"}>
                        {list.map((item) => (
                          <Row
                            key={item.id}
                            item={item}
                            onOpen={() => {
                              setOpen(false);
                              if (item.unread) void markAsRead(item.id);
                            }}
                          />
                        ))}
                      </ul>
                    </section>
                  ),
              )}
              {!items.length && !failed && (
                <p className={s.empty}>
                  {isLoading
                    ? "A carregar"
                    : "Os pagamentos aparecem aqui assim que entram."}
                </p>
              )}
            </div>
            <div className={s.inboxFoot}>
              <label>
                <input type="checkbox" role="switch" checked={popups} onChange={togglePopups} />
                Avisos
              </label>
              <label>
                <input type="checkbox" role="switch" checked={popups && emails} disabled={!popups} onChange={toggleEmails} />
                Emails
              </label>
              <label>
                <input type="checkbox" role="switch" checked={sound} onChange={toggleSound} />
                Som
              </label>
              <button
                type="button"
                disabled={!popups}
                onClick={() => {
                  close();
                  window.dispatchEvent(new Event(TEST_ALERT));
                }}
              >
                Testar
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
