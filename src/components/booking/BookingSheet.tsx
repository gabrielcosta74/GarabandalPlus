"use client";

import { useEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import s from './sheet.module.css';

/** Folha por cima da página. Fecha com Escape, no véu ou na cruz. */
export default function BookingSheet({ open, onClose, title, intro, foot, isEn, isEs, children }: {
    open: boolean;
    onClose: () => void;
    title: string;
    intro?: ReactNode;
    foot?: ReactNode;
    isEn: boolean;
    isEs?: boolean;
    children: ReactNode;
}) {
    const dialog = useRef<HTMLDialogElement>(null);

    useEffect(() => {
        const element = dialog.current;
        if (!element) return;
        if (open && !element.open) element.showModal();
        if (!open && element.open) element.close();
        if (!open) return;
        const previous = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        return () => { document.body.style.overflow = previous; };
    }, [open]);

    return (
        <dialog
            ref={dialog}
            className={s.sheet}
            aria-label={title}
            onClose={() => { if (open) onClose(); }}
            onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}
        >
            <div className={s.inner}>
                <div className={s.head}>
                    <div>
                        <h2>{title}</h2>
                        {intro && <p>{intro}</p>}
                    </div>
                    <button type="button" className={s.close} onClick={onClose} aria-label={isEs ? 'Cerrar' : isEn ? 'Close' : 'Fechar'}>
                        <X size={20} />
                    </button>
                </div>
                <div className={s.body}>{children}</div>
                {foot && <div className={s.foot}>{foot}</div>}
            </div>
        </dialog>
    );
}
