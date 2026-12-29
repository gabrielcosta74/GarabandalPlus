"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowLeft, X } from "lucide-react";
import s from "../trip/panel.module.css";

export type Notice = { text: string; at: number } | null;
/** Messages show inside the drawer: what sits on the page is behind it. */
export function useNotice() {
  const [notice, setNotice] = useState<Notice>(null);
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 2600);
    return () => window.clearTimeout(timer);
  }, [notice]);
  return [notice, (text: string) => setNotice({ text, at: Date.now() })] as const;
}

/** The inside of a drawer: one view at a time, sliding to the next and back. */
export function Sheet({
  view,
  onBack,
  onClose,
  foot,
  notice,
  children,
}: {
  /** Changes whenever another view comes in. */
  view: string;
  /** Leave out on the first view: it shows a cross instead of an arrow. */
  onBack?: () => void;
  onClose: () => void;
  foot?: ReactNode;
  notice?: Notice;
  children: ReactNode;
}) {
  const still = useReducedMotion();
  const body = useRef<HTMLDivElement>(null);
  const main = !onBack;
  useEffect(() => {
    body.current?.scrollTo({ top: 0 });
  }, [view]);
  return (
    <div className={s.sheet}>
      <div className={s.head}>
        {main ? (
          <button type="button" className={s.close} aria-label="Fechar" onClick={onClose}>
            <X size={20} />
          </button>
        ) : (
          <button type="button" aria-label="Voltar" onClick={onBack}>
            <ArrowLeft size={20} />
          </button>
        )}
      </div>
      <div className={s.body} ref={body}>
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.div
            key={view}
            className={s.view}
            initial={still ? false : { opacity: 0, x: main ? -36 : 60 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: still ? 0 : main ? 60 : -36, transition: { duration: 0.16 } }}
            transition={{ type: "spring", stiffness: 380, damping: 34 }}
          >
            {children}
          </motion.div>
        </AnimatePresence>
      </div>
      {foot && <div className={s.foot}>{foot}</div>}
      <div role="status" className={s.notice} data-foot={foot ? true : undefined}>
        <AnimatePresence>
          {notice && (
            <motion.p
              key={notice.at}
              initial={still ? false : { opacity: 0, y: 14, scale: 0.92 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: still ? 0 : 8 }}
              transition={{ type: "spring", stiffness: 420, damping: 28 }}
            >
              {notice.text}
            </motion.p>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
