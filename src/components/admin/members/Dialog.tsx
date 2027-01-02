'use client';
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import s from './members.module.css';

/** A janela ou o painel lateral. O último conteúdo fica à vista enquanto fecha. */
export function Dialog({ open, onClose, title, hint, children, side = false, busy = false }: {
  open: boolean;
  onClose: () => void;
  title: string;
  hint?: string;
  children: ReactNode;
  side?: boolean;
  busy?: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useId();
  const last = useRef({ title, hint, children });
  if (open) last.current = { title, hint, children };
  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (open && !element.open) element.showModal();
    if (!open && element.open) element.close();
  }, [open]);
  return (
    <dialog
      ref={dialog}
      className={side ? s.side : s.box}
      {...(side ? { 'aria-label': last.current.title } : { 'aria-labelledby': heading })}
      onCancel={(event) => { if (busy) event.preventDefault(); }}
      onClose={(event) => { if (event.target === event.currentTarget) onClose(); }}
      onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}
    >
      {side ? last.current.children : (
        <div className={s.inside}>
          <header className={s.boxHead}>
            <div>
              <h2 id={heading}>{last.current.title}</h2>
              {last.current.hint && <p>{last.current.hint}</p>}
            </div>
            <button type="button" className={s.round} aria-label="Fechar" disabled={busy} onClick={onClose}><X size={19} /></button>
          </header>
          {last.current.children}
        </div>
      )}
    </dialog>
  );
}
