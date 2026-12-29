"use client";
import { useState, type ReactNode } from "react";
import { Trash2 } from "lucide-react";
import { readFigure } from "../trip/site/fields";
import p from "../trip/panel.module.css";
import s from "./logistics.module.css";

export function Words({
  label,
  value,
  onChange,
  example,
  rows,
  type = "text",
  hint,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  example?: string;
  rows?: number;
  type?: "text" | "email" | "tel";
  hint?: ReactNode;
}) {
  const shared = {
    value,
    placeholder: example,
    onChange: (e: { target: { value: string } }) => onChange(e.target.value),
  };
  return (
    <label className={p.field}>
      <span>{label}</span>
      {rows ? <textarea rows={rows} {...shared} /> : <input type={type} autoComplete="off" {...shared} />}
      {hint && <small className={s.hint}>{hint}</small>}
    </label>
  );
}

/** A number typed as people write it: "1.850", "134,50". */
export function Num({
  label,
  value,
  onChange,
  unit,
  whole,
  hint,
  example = "0",
}: {
  label: string;
  value: number | null;
  onChange: (value: number | null) => void;
  unit?: string;
  whole?: boolean;
  hint?: ReactNode;
  example?: string;
}) {
  const [typed, setTyped] = useState<string | null>(null);
  return (
    <label className={p.field}>
      <span>{label}</span>
      <span className={s.unit}>
        <input
          inputMode={whole ? "numeric" : "decimal"}
          autoComplete="off"
          placeholder={example}
          value={typed ?? (value ? (Number.isInteger(value) ? String(value) : value.toFixed(2)).replace(".", ",") : "")}
          onChange={(e) => {
            const text = e.target.value.replace(whole ? /\D/g : /[^\d.,]/g, "");
            setTyped(text);
            onChange(readFigure(text));
          }}
          onBlur={() => setTyped(null)}
        />
        {unit && <i>{unit}</i>}
      </span>
      {hint && <small className={s.hint}>{hint}</small>}
    </label>
  );
}

export function When({
  label,
  value,
  onChange,
  min,
  required,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  min?: string;
  required?: boolean;
}) {
  return (
    <label className={p.field}>
      <span>{label}</span>
      <input
        type="date"
        value={value}
        min={min || undefined}
        required={required}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}

/** One choice among a few short ones. */
export function Picks<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <div className={s.picks} role="group" aria-label={label}>
      <span>{label}</span>
      <div>
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            aria-pressed={value === option.value}
            onClick={() => onChange(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function Switch({
  label,
  note,
  checked,
  onChange,
}: {
  label: string;
  note?: ReactNode;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <label className={s.switch}>
      <span>
        <b>{label}</b>
        {note && <small>{note}</small>}
      </span>
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      <i aria-hidden />
    </label>
  );
}

export const Pair = ({ children }: { children: ReactNode }) => (
  <div className={s.pair}>{children}</div>
);
export const Problem = ({ children }: { children?: ReactNode }) =>
  children ? (
    <p role="alert" className={s.problem}>
      {children}
    </p>
  ) : null;

/** Deletes on the second tap, so that a slip does nothing. */
export function Remove({
  label,
  busy,
  onRemove,
}: {
  label: string;
  busy?: boolean;
  onRemove: () => void;
}) {
  const [sure, setSure] = useState(false);
  return (
    <button
      type="button"
      className={p.remove}
      disabled={busy}
      onBlur={() => setSure(false)}
      onClick={() => (sure ? onRemove() : setSure(true))}
    >
      <Trash2 size={17} />
      {sure ? "Toque outra vez para apagar" : label}
    </button>
  );
}
