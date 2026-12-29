"use client";
import { useEffect, useRef, type ReactNode } from "react";
import s from "./panel.module.css";

/** Slides in from the side on a computer and from below on a phone. */
export function Panel({
  open,
  label,
  onClose,
  locked,
  children,
}: {
  open: boolean;
  label: string;
  onClose: () => void;
  /** While something is being saved the panel stays. */
  locked?: boolean;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  // The last content stays in place while the panel slides out.
  const last = useRef<{ label: string; children: ReactNode }>({
    label,
    children,
  });
  if (open) last.current = { label, children };
  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (open && !element.open) element.showModal();
    if (!open && element.open) element.close();
  }, [open]);
  return (
    <dialog
      ref={dialog}
      className={s.panel}
      aria-label={last.current.label}
      onCancel={(e) => {
        if (locked) e.preventDefault();
      }}
      onClose={onClose}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !locked) onClose();
      }}
    >
      {last.current.children}
    </dialog>
  );
}
