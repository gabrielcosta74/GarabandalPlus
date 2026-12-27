"use client";

import { MotionConfig } from 'framer-motion';
import { useLayoutEffect, useRef, type ReactNode } from 'react';

import { ToastProvider } from './Toasts';

/** Colours, letter and notices of the Contabilidade, for the admin and for the accountant. */
export default function LedgerRoot({ children }: { children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  // Dialogs are drawn in the body, outside the layout that defines the letter of the admin.
  useLayoutEffect(() => {
    const font = root.current && getComputedStyle(root.current).getPropertyValue('--font-admin-sans');
    if (!font) return;
    document.body.style.setProperty('--font-admin-sans', font);
    return () => { document.body.style.removeProperty('--font-admin-sans'); };
  }, []);
  return (
    <MotionConfig reducedMotion="user">
      <ToastProvider><div ref={root} className="ledger">{children}</div></ToastProvider>
    </MotionConfig>
  );
}
