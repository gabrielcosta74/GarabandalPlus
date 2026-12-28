"use client";
import { useEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import s from "./dashboard.module.css";

/** Side panel over the page. It slides in and out, and Escape or the veil close it. */
export function Drawer({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  // The last content stays in place while the panel slides out.
  const last = useRef({ title, children });
  if (open) last.current = { title, children };
  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (open && !element.open) element.showModal();
    if (!open && element.open) element.close();
  }, [open]);
  return (
    <dialog
      ref={dialog}
      className={s.drawer}
      aria-label={last.current.title}
      onClose={onClose}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div>
        <div className={s.drawerHead}>
          <h2>{last.current.title}</h2>
          <button className={s.iconBtn} onClick={onClose} aria-label="Fechar">
            <X size={19} />
          </button>
        </div>
        {last.current.children}
      </div>
    </dialog>
  );
}
