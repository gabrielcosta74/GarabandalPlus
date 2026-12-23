'use client';

import { useId, useState, type InputHTMLAttributes, type ReactNode, type Ref } from 'react';
import { Check } from 'lucide-react';

const FOCUS = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand';

// 16 px ou mais: abaixo disso o iPhone amplia a página ao tocar no campo.
export const CONTROL = 'h-14 w-full rounded-xl border border-ink/25 bg-white px-4 text-[17px] text-ink outline-none transition-[border-color,box-shadow] duration-200 placeholder:text-muted/70 hover:border-ink/45 focus:border-brand focus:ring-3 focus:ring-brand/15 aria-invalid:border-red-700 aria-invalid:focus:ring-red-700/15 disabled:opacity-60';

/** Abre e fecha em altura, com o conteúdo a acompanhar. */
export function Collapse({ open, children }: { open: boolean; children: ReactNode }) {
    return (
        <div inert={!open} className={`grid transition-[grid-template-rows,opacity] duration-[420ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr] opacity-0'}`}>
            <div className={`min-h-0 ${open ? '' : 'overflow-hidden'}`}>{children}</div>
        </div>
    );
}

export function CheckField({ checked, onChange, invalid, inputRef, children }: { checked: boolean; onChange: (checked: boolean) => void; invalid?: boolean; inputRef?: Ref<HTMLInputElement>; children: ReactNode }) {
    return (
        <label className="flex min-h-11 cursor-pointer items-start gap-3 py-2 text-[17px] leading-snug">
            <span className="relative mt-px flex size-6 shrink-0">
                <input ref={inputRef} type="checkbox" checked={checked} aria-invalid={invalid || undefined} onChange={(event) => onChange(event.target.checked)} className={`peer size-6 cursor-pointer appearance-none rounded-md border border-ink/35 bg-white bg-none transition-colors checked:border-brand checked:bg-brand aria-invalid:border-red-700 ${FOCUS}`} />
                <Check size={17} strokeWidth={3} aria-hidden className="pointer-events-none absolute inset-0 m-auto scale-50 text-white opacity-0 transition duration-200 peer-checked:scale-100 peer-checked:opacity-100" />
            </span>
            <span className="min-w-0">{children}</span>
        </label>
    );
}

export function TextField({ label, error, hint, corner, reveal, inputRef, type = 'text', ...input }: {
    label: string;
    error?: string | null;
    hint?: string;
    /** Ligação à direita do nome do campo. */
    corner?: ReactNode;
    /** Textos do botão que mostra a password. */
    reveal?: { show: string; hide: string };
    inputRef?: Ref<HTMLInputElement>;
} & InputHTMLAttributes<HTMLInputElement>) {
    const id = useId();
    const [shown, setShown] = useState(false);
    const note = error || hint;
    return (
        <div>
            <div className="flex min-h-11 items-end justify-between gap-4 pb-2">
                <label htmlFor={id} className="text-[15px] font-semibold">{label}</label>
                {corner}
            </div>
            <div className="relative">
                <input ref={inputRef} id={id} type={reveal && shown ? 'text' : type} aria-invalid={Boolean(error) || undefined} aria-describedby={note ? `${id}-note` : undefined} className={`${CONTROL} ${reveal ? 'pr-24' : ''}`} {...input} />
                {reveal && (
                    <button type="button" onClick={() => setShown((value) => !value)} aria-controls={id} className={`absolute inset-y-1 right-1 cursor-pointer rounded-lg px-3 text-[15px]! font-semibold! text-muted hover:text-ink ${FOCUS}`}>{shown ? reveal.hide : reveal.show}</button>
                )}
            </div>
            {note && <p key={note} id={`${id}-note`} className={`checkout-roll mt-2 text-[15px] ${error ? 'font-semibold text-red-800' : 'text-muted'}`}>{note}</p>}
        </div>
    );
}
