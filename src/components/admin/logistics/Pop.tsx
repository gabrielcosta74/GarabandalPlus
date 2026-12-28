"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowLeft, X } from "lucide-react";
import s from "./logistics.module.css";

/**
 * A window in the middle of the page (from the bottom on a phone). Its height
 * follows what is inside, so going from one step to the next feels like one move.
 */
export function Pop({
  open,
  label,
  step,
  busy,
  onBack,
  onClose,
  children,
}: {
  open: boolean;
  label: string;
  /** Changes whenever other content comes in. */
  step: string;
  busy?: boolean;
  onBack?: () => void;
  onClose: () => void;
  children: ReactNode;
}) {
  const still = useReducedMotion();
  const dialog = useRef<HTMLDialogElement>(null);
  const inside = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState<number | "auto">("auto");
  // What was there stays while the window goes away.
  const kept = useRef({ children, step, label, onBack });
  if (open) kept.current = { children, step, label, onBack };
  const now = kept.current;
  // Each opening starts afresh: a form must not come back with what was typed for another.
  const opening = useRef({ open: false, count: 0 });
  if (open && !opening.current.open) opening.current.count += 1;
  opening.current.open = open;

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (open && !element.open) element.showModal();
    if (!open && element.open) element.close();
  }, [open]);
  useEffect(() => {
    if (!open || !inside.current) return;
    const watch = new ResizeObserver(([entry]) => {
      const size = Math.ceil(entry.borderBoxSize[0].blockSize);
      if (size) setHeight(size);
    });
    watch.observe(inside.current);
    return () => {
      watch.disconnect();
      setHeight("auto");
    };
  }, [open]);
  const first = useRef(true);
  useEffect(() => {
    if (!open) {
      first.current = true;
      return;
    }
    if (first.current) {
      first.current = false;
      return;
    }
    // The button that was pressed is gone, so the new title takes the focus.
    dialog.current?.scrollTo({ top: 0 });
    dialog.current?.querySelector<HTMLElement>("h2")?.focus({ preventScroll: true });
  }, [open, step]);

  return (
    <dialog
      ref={dialog}
      className={s.pop}
      aria-label={now.label}
      onCancel={(e) => {
        if (busy) e.preventDefault();
      }}
      onClose={() => open && onClose()}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div className={s.popTop}>
        {now.onBack && (
          <button type="button" aria-label="Voltar" disabled={busy} onClick={now.onBack}>
            <ArrowLeft size={20} />
          </button>
        )}
        <button type="button" aria-label="Fechar" disabled={busy} onClick={onClose}>
          <X size={20} />
        </button>
      </div>
      <motion.div
        className={s.popBody}
        initial={false}
        animate={{ height }}
        transition={still ? { duration: 0 } : { type: "spring", stiffness: 420, damping: 38 }}
      >
        <div ref={inside}>
          <div key={`${opening.current.count}:${now.step}`} className={s.popStep}>
            {now.children}
          </div>
        </div>
      </motion.div>
    </dialog>
  );
}
