"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Volume2, VolumeX, X } from "lucide-react";
import { useAdminNotifications } from "../../context/AdminNotificationContext";
import {
  arrivals,
  notificationItem,
  type Activity,
} from "../../lib/admin-dashboard/activity";
import { ActivityIcon } from "./dashboard/ActivityIcon";
import { useAlertPreferences } from "./useAlertPreferences";
import s from "./admin-alerts.module.css";

function useChime(enabled: boolean) {
  const audio = useRef<AudioContext | null>(null);
  useEffect(() => {
    // Unlock from a real gesture. Autoplay restrictions must never block the notice.
    function unlock() {
      if (!window.AudioContext) return;
      try {
        const ctx = (audio.current ??= new AudioContext());
        if (ctx.state === "suspended") void ctx.resume().catch(() => {});
      } catch {}
    }
    if (enabled) {
      if (navigator.userActivation?.isActive) unlock();
      window.addEventListener("pointerup", unlock);
      window.addEventListener("keydown", unlock);
    }
    return () => {
      window.removeEventListener("pointerup", unlock);
      window.removeEventListener("keydown", unlock);
      if (audio.current) void audio.current.close().catch(() => {});
      audio.current = null;
    };
  }, [enabled]);
  return useCallback(() => {
    const ctx = audio.current;
    if (!enabled || ctx?.state !== "running") return;
    for (const [hz, delay] of [
      [659.25, 0],
      [987.77, 0.105],
    ]) {
      const note = ctx.createOscillator(),
        gain = ctx.createGain(),
        start = ctx.currentTime + delay;
      note.frequency.value = hz;
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(0.055, start + 0.016);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.7);
      note.connect(gain).connect(ctx.destination);
      note.start(start);
      note.stop(start + 0.72);
    }
  }, [enabled]);
}

const labels: Record<Activity["type"], string> = {
  booking: "Pagamento de peregrinação",
  member: "Quota recebida",
  order: "Loja",
  donation: "Doação recebida",
  auction: "Leilão",
  house_booking: "Casa do Apostolado",
  system: "Aviso",
};

function Notice({
  item,
  dismiss,
}: {
  item: Activity;
  dismiss: (id: string) => void;
}) {
  const { markAsRead } = useAdminNotifications();
  const { sound, toggleSound } = useAlertPreferences();
  const reduced = useReducedMotion();
  const [hover, setHover] = useState(false);
  const [focus, setFocus] = useState(false);
  const paused = hover || focus;
  const remaining = useRef(7000);
  useEffect(() => {
    if (paused) return;
    const start = performance.now();
    const timer = setTimeout(() => dismiss(item.id), remaining.current);
    return () => {
      clearTimeout(timer);
      remaining.current -= performance.now() - start;
    };
  }, [paused, item.id, dismiss]);
  return (
    <motion.div
      layout={!reduced}
      className={s.card}
      data-kind={item.type}
      data-paused={paused}
      initial={{ opacity: 0, y: reduced ? 0 : -14, scale: reduced ? 1 : 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{
        opacity: 0,
        x: reduced ? 0 : 14,
        transition: { duration: reduced ? 0 : 0.18 },
      }}
      transition={{ duration: reduced ? 0 : 0.34, ease: [0.22, 1, 0.36, 1] }}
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
        onClick={() => {
          dismiss(item.id);
          void markAsRead(item.id);
        }}
      >
        <ActivityIcon kind={item.type} />
        <span className={s.content}>
          <span className={s.label}>{labels[item.type]}</span>
          <strong>
            {item.title}
            {item.amount && <b>{item.amount}</b>}
          </strong>
          <span className={s.detail}>{item.detail}</span>
        </span>
      </Link>
      <div className={s.buttons}>
        <button onClick={() => dismiss(item.id)} aria-label="Dispensar aviso">
          <X size={16} />
        </button>
        <button
          onClick={toggleSound}
          aria-label={sound ? "Desativar som" : "Ativar som"}
          title={sound ? "Desativar som" : "Ativar som"}
        >
          {sound ? <Volume2 size={15} /> : <VolumeX size={15} />}
        </button>
      </div>
    </motion.div>
  );
}

// Keep only event IDs across tabs, never personal or billing details.
function claim(items: Activity[], adminId: string) {
  const key = "garabandal.admin.recent." + adminId;
  try {
    const ids = new Set<string>(JSON.parse(localStorage.getItem(key) || "[]"));
    const fresh = items.filter((item) => !ids.has(item.id));
    if (fresh.length)
      localStorage.setItem(
        key,
        JSON.stringify([...fresh.map((n) => n.id), ...ids].slice(0, 80)),
      );
    return fresh;
  } catch {
    return items;
  }
}

function AlertStack({ adminId }: { adminId: string }) {
  const { notifications, failed, isLoading } = useAdminNotifications();
  const { sound, popups } = useAlertPreferences();
  const play = useChime(sound);
  const previous = useRef<Activity[]>();
  const [queue, setQueue] = useState<Activity[]>([]);
  const dismiss = useCallback(
    (id: string) => setQueue((q) => q.filter((n) => n.id !== id)),
    [],
  );
  useEffect(() => {
    if (failed || isLoading) return;
    const current = notifications.map(notificationItem);
    const added = arrivals(previous.current, current);
    previous.current = current;
    if (!added.length || document.hidden) return;
    const fresh = claim(added, adminId);
    if (!fresh.length) return;
    play();
    if (popups) setQueue((q) => [...q, ...fresh]);
  }, [notifications, failed, isLoading, adminId, play, popups]);
  useEffect(() => {
    if (!popups) setQueue([]);
  }, [popups]);
  return (
    <div
      className={s.stack}
      role="status"
      aria-live="polite"
      aria-label="Novos avisos"
    >
      <AnimatePresence>
        {queue.slice(0, 3).map((item) => (
          <Notice key={item.id} item={item} dismiss={dismiss} />
        ))}
      </AnimatePresence>
    </div>
  );
}
export function AdminAlerts() {
  const { adminId } = useAdminNotifications();
  return adminId ? <AlertStack key={adminId} adminId={adminId} /> : null;
}
