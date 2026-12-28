"use client";
import { useEffect, useRef, useState } from "react";
import { LoaderCircle } from "lucide-react";
import s from "../pilgrimages/pilgrimages.module.css";

/** A short question before something that cannot be undone. */
export function Confirm({
  open,
  title,
  text,
  action,
  cancel = "Cancelar",
  onClose,
  onConfirm,
}: {
  open: boolean;
  title: string;
  text: string;
  action: string;
  cancel?: string;
  onClose: () => void;
  onConfirm: () => Promise<void> | void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const last = useRef({ title, text, action });
  if (open) last.current = { title, text, action };
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (open && !element.open) {
      setError("");
      element.showModal();
    }
    if (!open && element.open) element.close();
  }, [open]);
  return (
    <dialog
      ref={dialog}
      className={s.dialog}
      aria-label={last.current.title}
      onCancel={(e) => {
        if (busy) e.preventDefault();
      }}
      onClose={onClose}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          setBusy(true);
          setError("");
          try {
            await onConfirm();
            onClose();
          } catch (problem) {
            setError(
              problem instanceof Error
                ? problem.message
                : "Não foi possível concluir.",
            );
          } finally {
            setBusy(false);
          }
        }}
      >
        <h2>{last.current.title}</h2>
        <p>{last.current.text}</p>
        {error && (
          <p role="alert" className={s.problem}>
            {error}
          </p>
        )}
        <div className={s.answers}>
          <button type="button" onClick={onClose} disabled={busy}>
            {cancel}
          </button>
          <button type="submit" className={s.danger} disabled={busy}>
            {busy && <LoaderCircle size={17} className={s.spin} />}
            {last.current.action}
          </button>
        </div>
      </form>
    </dialog>
  );
}
