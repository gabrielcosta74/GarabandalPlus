"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { X } from "lucide-react";
import { useAdminNotifications } from "../../context/AdminNotificationContext";
import {
  arrivals,
  notificationItem,
  type Activity,
} from "../../lib/admin-dashboard/activity";
import {
  mailArrivals,
  mailNotice,
  type MailWatch,
  type NewMail,
} from "../../lib/admin-dashboard/mail-alerts";
import Avatar from "../../app/admin/email/_components/Avatar";
import { ActivityIcon } from "./dashboard/ActivityIcon";
import { tripName } from "./dashboard/format";
import { TEST_ALERT, useAlertPreferences } from "./useAlertPreferences";
import s from "./admin-alerts.module.css";

const NOTES = [
  [659.25, 0],
  [987.77, 0.13],
];
function chime(ctx: AudioContext) {
  for (const [hz, delay] of NOTES) {
    const start = ctx.currentTime + 0.02 + delay;
    // The quiet octave above keeps it audible on small laptop speakers.
    for (const [ratio, volume] of [
      [1, 0.3],
      [2, 0.07],
    ]) {
      const note = ctx.createOscillator(),
        gain = ctx.createGain();
      note.frequency.value = hz * ratio;
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(volume, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.9);
      note.connect(gain).connect(ctx.destination);
      note.start(start);
      note.stop(start + 0.92);
    }
  }
}

function useChime(enabled: boolean) {
  const audio = useRef<AudioContext | null>(null);
  const ready = useCallback(async () => {
    if (!window.AudioContext) return null;
    if (!audio.current || audio.current.state === "closed")
      audio.current = new AudioContext();
    const ctx = audio.current;
    // Browsers also pause audio after sleep or when the output device changes.
    if (ctx.state !== "running") await ctx.resume();
    return ctx.state === "running" ? ctx : null;
  }, []);
  useEffect(() => {
    if (!enabled) return;
    const unlock = () => void ready().catch(() => {});
    window.addEventListener("pointerup", unlock);
    window.addEventListener("keydown", unlock);
    return () => {
      window.removeEventListener("pointerup", unlock);
      window.removeEventListener("keydown", unlock);
      void audio.current?.close().catch(() => {});
      audio.current = null;
    };
  }, [enabled, ready]);
  return useCallback((mayPlay?: () => Promise<boolean>) => {
    if (!enabled) return;
    const asked = Date.now();
    // Until the first click on the page, the browser holds the sound back:
    // it still plays if that click comes while the notice is fresh.
    ready()
      .then(async (ctx) => {
        if (!ctx || Date.now() - asked >= 10000) return;
        // Asked only now, so a tab without sound never takes the turn of another.
        if (!mayPlay || (await mayPlay())) chime(ctx);
      })
      .catch(() => {});
  }, [enabled, ready]);
}

/** Notices wait for the admin to come back to this tab. */
function useTabHidden() {
  const [hidden, setHidden] = useState(() => document.hidden);
  useEffect(() => {
    const update = () => setHidden(document.hidden);
    update();
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);
  return hidden;
}

const labels: Record<Activity["type"], string> = {
  booking: "Peregrinação",
  member: "Quota",
  order: "Loja",
  donation: "Donativo",
  auction: "Leilão",
  house_booking: "Casa do Apostolado",
  salary: "Contabilidade",
  system: "Aviso",
  email: "Email",
};
const EXAMPLE = "example:";
const example = (): Activity => ({
  id: EXAMPLE + Date.now(),
  type: "booking",
  title: "Maria Exemplo",
  detail: "Isto é só um teste",
  amount: "350,00\u00a0€",
  method: { key: "mbway", label: "MB WAY" },
  paid: true,
  date: new Date().toISOString(),
  href: "/admin/dashboard",
  unread: false,
});

function Notice({
  item,
  expire,
  close,
}: {
  item: Activity;
  /** Time is up in this tab only. */
  expire: (id: string) => void;
  /** The admin dealt with it: it leaves every tab. */
  close: (id: string) => void;
}) {
  const { markAsRead } = useAdminNotifications();
  const reduced = useReducedMotion();
  const [hover, setHover] = useState(false);
  const [focus, setFocus] = useState(false);
  const dragged = useRef(false);
  const away = useTabHidden();
  const paused = hover || focus || away;
  const remaining = useRef(7000);
  const timed = useRef(item.id);
  useEffect(() => {
    // The email notice changes in place when more arrive: its time starts over.
    if (timed.current !== item.id) remaining.current = 7000;
    timed.current = item.id;
    if (paused) return;
    const start = performance.now();
    const timer = setTimeout(() => expire(item.id), remaining.current);
    return () => {
      clearTimeout(timer);
      remaining.current -= performance.now() - start;
    };
  }, [paused, item.id, expire]);
  return (
    <motion.div
      layout={!reduced}
      className={item.type === "email" ? `${s.card} ${s.quiet}` : s.card}
      initial={reduced ? { opacity: 0 } : { opacity: 0, y: -28, scale: 0.92 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={
        reduced
          ? { opacity: 0 }
          : { opacity: 0, x: 60, transition: { duration: 0.2, ease: "easeIn" } }
      }
      transition={
        reduced
          ? { duration: 0 }
          : { type: "spring", stiffness: 380, damping: 28 }
      }
      drag={reduced ? false : "x"}
      dragConstraints={{ left: 0, right: 0 }}
      dragElastic={{ left: 0.05, right: 1 }}
      onDragStart={() => {
        dragged.current = true;
      }}
      onDragEnd={(_, info) => {
        if (info.offset.x > 90 || info.velocity.x > 500) close(item.id);
        // The click that follows a drag must not open the page.
        setTimeout(() => {
          dragged.current = false;
        });
      }}
      onMouseMove={(e) => {
        if (e.movementX || e.movementY) setHover(true);
      }}
      onMouseLeave={() => setHover(false)}
      onFocus={(e) => setFocus(e.target.matches(":focus-visible"))}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setFocus(false);
      }}
    >
      <Link
        href={item.href}
        prefetch={false}
        draggable={false}
        onClick={(e) => {
          if (dragged.current) {
            e.preventDefault();
            return;
          }
          close(item.id);
          if (item.type !== "email" && !item.id.startsWith(EXAMPLE))
            void markAsRead(item.id);
        }}
      >
        <motion.span
          initial={reduced ? false : { scale: 0.5, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: "spring", stiffness: 420, damping: 18, delay: reduced ? 0 : 0.12 }}
        >
          {item.person ? (
            <span className="grid w-[46px] place-items-center">
              <Avatar person={item.person} photo={item.person.photo} />
            </span>
          ) : (
            <ActivityIcon kind={item.type} method={item.method?.key} />
          )}
        </motion.span>
        <span className={s.content}>
          <strong>{item.title}</strong>
          <span>{tripName(item.detail)}</span>
        </span>
        <span className={s.value}>
          {item.amount && (
            <strong>
              {item.paid && "+"}
              {item.amount}
            </strong>
          )}
          <span>
            {item.method && item.method.key !== "other"
              ? item.method.label
              : labels[item.type]}
          </span>
        </span>
      </Link>
      <button
        type="button"
        onClick={() => close(item.id)}
        aria-label="Dispensar aviso"
      >
        <X size={14} strokeWidth={2.25} />
      </button>
    </motion.div>
  );
}

// Every open tab shows the notice, but only the first one to get here rings.
// Keep only event IDs across tabs, never personal or billing details.
async function claimSound(items: Activity[], adminId: string) {
  const key = "garabandal.admin.recent." + adminId;
  const claim = () => {
    try {
      const ids = new Set<string>(
        JSON.parse(localStorage.getItem(key) || "[]"),
      );
      const fresh = items.filter((item) => !ids.has(item.id));
      if (fresh.length)
        localStorage.setItem(
          key,
          JSON.stringify([...fresh.map((n) => n.id), ...ids].slice(0, 80)),
        );
      return fresh.length > 0;
    } catch {
      return true;
    }
  };
  return navigator.locks ? navigator.locks.request(key, claim) : claim();
}

type TabMessage = { test: Activity } | { closed: string };

function AlertStack({ adminId }: { adminId: string }) {
  const { notifications, mail, failed, isLoading } = useAdminNotifications();
  // The email page shows new messages in its own list.
  const inMailbox = usePathname() === "/admin/email";
  const mailWatch = useRef<MailWatch>();
  const [mails, setMails] = useState<NewMail[]>([]);
  const { sound, popups, emails } = useAlertPreferences();
  const play = useChime(sound);
  const previous = useRef<Activity[]>();
  const [queue, setQueue] = useState<Activity[]>([]);
  const tabs = useRef<BroadcastChannel>();
  const dismiss = useCallback(
    (id: string) =>
      id.startsWith("mail:")
        ? setMails([])
        : setQueue((q) => q.filter((n) => n.id !== id)),
    [],
  );
  const close = useCallback(
    (id: string) => {
      dismiss(id);
      tabs.current?.postMessage({ closed: id } satisfies TabMessage);
    },
    [dismiss],
  );
  useEffect(() => {
    if (!window.BroadcastChannel) return;
    const channel = new BroadcastChannel("garabandal.admin.alerts." + adminId);
    channel.onmessage = ({ data }: MessageEvent<TabMessage>) => {
      if ("test" in data) setQueue((q) => [...q, data.test]);
      else dismiss(data.closed);
    };
    tabs.current = channel;
    return () => {
      channel.close();
      tabs.current = undefined;
    };
  }, [adminId, dismiss]);
  useEffect(() => {
    if (failed || isLoading) return;
    const current = notifications.map(notificationItem);
    const added = arrivals(previous.current, current);
    previous.current = current;
    if (!added.length) return;
    play(() => claimSound(added, adminId));
    if (popups) setQueue((q) => [...q, ...added]);
  }, [notifications, failed, isLoading, adminId, play, popups]);
  useEffect(() => {
    if (!mail) return;
    const { watch, arrived } = mailArrivals(mailWatch.current, mail);
    mailWatch.current = watch;
    // Silent on purpose: the sound means money came in.
    if (arrived.length && popups && emails && !inMailbox)
      setMails((m) => [...arrived, ...m]);
  }, [mail, emails, inMailbox, popups]);
  useEffect(() => {
    if (!popups) setQueue([]);
    if (!popups || !emails || inMailbox) setMails([]);
  }, [popups, emails, inMailbox]);
  useEffect(() => {
    const test = () => {
      const item = example();
      setQueue((q) => [...q, item]);
      tabs.current?.postMessage({ test: item } satisfies TabMessage);
      play();
    };
    window.addEventListener(TEST_ALERT, test);
    return () => window.removeEventListener(TEST_ALERT, test);
  }, [play]);
  return (
    <div
      className={s.stack}
      role="status"
      aria-live="polite"
      aria-label="Novos avisos"
    >
      <AnimatePresence>
        {queue.slice(0, 3).map((item) => (
          <Notice key={item.id} item={item} expire={dismiss} close={close} />
        ))}
        {/* Always one, always last: emails never push a payment away. */}
        {mails.length > 0 && (
          <Notice
            key="mail"
            item={mailNotice(mails)}
            expire={dismiss}
            close={close}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
export function AdminAlerts() {
  const { adminId } = useAdminNotifications();
  return adminId ? <AlertStack key={adminId} adminId={adminId} /> : null;
}
