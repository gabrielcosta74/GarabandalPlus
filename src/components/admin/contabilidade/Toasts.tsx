"use client";

import { AnimatePresence, motion } from 'framer-motion';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';

import { cx } from './ui';

type ToastTone = 'success' | 'error' | 'info';

type Toast = {
  id: number;
  tone: ToastTone;
  title: string;
  description?: string;
  action?: { label: string; onClick: () => void };
  duration: number;
};

type ToastInput = Omit<Toast, 'id' | 'duration' | 'tone'> & { tone?: ToastTone; duration?: number };

const ToastContext = createContext<(toast: ToastInput) => void>(() => {});

export function useToast() {
  return useContext(ToastContext);
}

const ICONS: Record<ToastTone, { icon: typeof CheckCircle2; className: string }> = {
  success: { icon: CheckCircle2, className: 'text-white' },
  error: { icon: AlertCircle, className: 'text-[#ff9d95]' },
  info: { icon: Info, className: 'text-white' },
};

/** Small dark toasts, bottom-centre, stacked; actions such as "Desfazer". */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id: number) => setToasts(list => list.filter(t => t.id !== id)), []);

  const push = useCallback((input: ToastInput) => {
    const id = nextId.current++;
    const toast: Toast = { tone: 'success', duration: input.action ? 6000 : 3500, ...input, id };
    // Keep the stack short: at most three on screen.
    setToasts(list => [...list.slice(-2), toast]);
  }, []);

  const value = useMemo(() => push, [push]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-6 z-[60] flex flex-col items-center gap-2 px-4" aria-live="polite">
        <AnimatePresence initial={false}>
          {toasts.map(toast => <ToastItem key={toast.id} toast={toast} onDismiss={dismiss} />)}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

function ToastItem({ toast, onDismiss }: { toast: Toast; onDismiss: (id: number) => void }) {
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (paused) return;
    const timer = window.setTimeout(() => onDismiss(toast.id), toast.duration);
    return () => window.clearTimeout(timer);
  }, [paused, toast.id, toast.duration, onDismiss]);

  const { icon: Icon, className } = ICONS[toast.tone];
  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 16, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 8, scale: 0.96, transition: { duration: 0.15 } }}
      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      role={toast.tone === 'error' ? 'alert' : 'status'}
      className="pointer-events-auto flex min-h-14 w-full max-w-md items-center gap-3 rounded-[12px] bg-ink py-1.5 pl-4 pr-1.5 text-[15px] text-white shadow-[0_16px_40px_-12px_rgb(15_27_51/0.5)]"
    >
      <Icon className={cx('h-5 w-5 shrink-0', className)} aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{toast.title}</p>
        {toast.description && <p className="line-clamp-2 text-sm text-white/75">{toast.description}</p>}
      </div>
      {toast.action && (
        <button
          type="button"
          onClick={() => { toast.action!.onClick(); onDismiss(toast.id); }}
          className="h-11 shrink-0 cursor-pointer rounded-[8px] bg-white/15 px-4 font-semibold! text-white outline-none transition-colors hover:bg-white/25 focus-visible:ring-2 focus-visible:ring-white"
        >
          {toast.action.label}
        </button>
      )}
      <button
        type="button"
        onClick={() => onDismiss(toast.id)}
        className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-[8px] text-white/70 outline-none transition-colors hover:text-white focus-visible:ring-2 focus-visible:ring-white"
        aria-label="Fechar"
      >
        <X className="h-4 w-4" />
      </button>
    </motion.div>
  );
}
