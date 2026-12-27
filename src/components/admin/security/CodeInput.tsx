'use client';

import { useEffect, useRef, useState } from 'react';
import styles from './security.module.css';

type Props = {
  id: string;
  label?: string;
  value: string;
  onChange: (value: string) => void;
  /** Called once, when the sixth digit goes in. */
  onComplete: (value: string) => void;
  busy?: boolean;
  invalid?: boolean;
  describedBy?: string;
};

/** Six boxes drawn over one real field, so pasting, autofill and screen readers work as usual. */
export default function CodeInput({ id, label = 'Código de seis dígitos', value, onChange, onComplete, busy = false, invalid = false, describedBy }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [focused, setFocused] = useState(false);

  useEffect(() => { if (!busy) input.current?.focus(); }, [busy]);

  return (
    <div className={`relative ${invalid ? styles.shake : ''}`}>
      <input
        ref={input} id={id} type="text" inputMode="numeric" autoComplete="one-time-code" required pattern="[0-9]{6}"
        aria-label={label} aria-invalid={invalid} aria-describedby={describedBy}
        value={value} readOnly={busy}
        onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
        onSelect={event => { const end = event.currentTarget.value.length; event.currentTarget.setSelectionRange(end, end); }}
        onChange={event => {
          const next = event.target.value.replace(/\D/g, '').slice(0, 6);
          onChange(next);
          if (next.length === 6 && next !== value) onComplete(next);
        }}
        className="absolute inset-0 z-10 h-full w-full cursor-text bg-transparent text-base text-transparent caret-transparent outline-none selection:bg-transparent"
      />
      <div aria-hidden="true" className={`flex gap-2 transition-opacity ${busy ? 'opacity-50' : ''}`}>
        {Array.from({ length: 6 }, (_, index) => {
          const active = focused && !busy && index === Math.min(value.length, 5);
          return (
            <span key={index} className={`grid h-14 min-w-0 flex-1 place-items-center rounded-[10px] text-[22px] font-semibold tabular-nums ring-inset transition-[background-color,box-shadow] ${index === 3 ? 'ml-2' : ''} ${invalid ? 'bg-red-50 ring-1 ring-red-700/40' : active ? 'bg-white ring-2 ring-brand' : value[index] ? 'bg-white ring-1 ring-line' : 'bg-paper'}`}>
              {value[index] ?? (active && <span className={styles.caret} />)}
            </span>
          );
        })}
      </div>
    </div>
  );
}
