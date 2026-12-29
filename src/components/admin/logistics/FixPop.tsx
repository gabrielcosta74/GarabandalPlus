"use client";
import { useState } from "react";
import { Actions, useSend } from "../trip/PaymentForms";
import { euros } from "../dashboard/format";
import type { LogisticsApi } from "./api";
import { Problem } from "./fields";
import { ICONS } from "./Mark";
import type { Fix, Todo } from "./model";
import s from "./logistics.module.css";

export const signed = (value: number) =>
  Math.round(value) === 0 ? "Total igual" : `${value > 0 ? "+" : "−"}${euros(Math.abs(value))}`;
/** Writes every row, or puts back those already written when one fails. */
export async function write(api: LogisticsApi, fix: Fix, back = false) {
  const done: Fix["writes"] = [];
  try {
    for (const row of fix.writes) {
      await api[row.table].change(row.id, back ? row.before : row.values);
      done.push(row);
    }
  } catch (problem) {
    for (const row of done)
      await api[row.table].change(row.id, back ? row.values : row.before).catch(() => undefined);
    throw problem;
  }
}

/** The problem, the ways out and what each does to the total. */
export function Settlement({
  todo,
  total,
  api,
  onBusy,
  onCancel,
  onOpen,
  onDone,
}: {
  todo: Todo;
  total: number;
  api: LogisticsApi;
  onBusy: (busy: boolean) => void;
  onCancel: () => void;
  onOpen: () => void;
  onDone: (fix: Fix) => void;
}) {
  const fixes = todo.fixes!;
  const [at, setAt] = useState(0);
  const { busy, error, send } = useSend(onBusy);
  const Icon = ICONS[todo.kind];
  const fix = fixes[at];
  return (
    <form
      className={s.settlement}
      onSubmit={(e) => {
        e.preventDefault();
        void send(() => write(api, fix), () => onDone(fix));
      }}
    >
      <Icon size={30} />
      <h2 tabIndex={-1}>{todo.title}</h2>
      <p>{todo.detail}</p>
      <fieldset disabled={busy} className={s.bank}>
        <legend className="sr-only">Como resolver</legend>
        {fixes.map((option, i) => (
          <label key={option.label}>
            <input type="radio" name="fix" checked={at === i} onChange={() => setAt(i)} />
            <span>
              <b>{option.label}</b>
            </span>
            <strong>{signed(option.change)}</strong>
          </label>
        ))}
      </fieldset>
      <p className={s.sums}>
        <span>
          Total da viagem<small>Agora são {euros(total)}</small>
        </span>
        <b>{euros(total + fix.change)}</b>
      </p>
      <Problem>{error}</Problem>
      <Actions busy={busy} onCancel={onCancel}>
        Aplicar
      </Actions>
      <button type="button" className={s.quiet} disabled={busy} onClick={onOpen}>
        Ver os detalhes
      </button>
    </form>
  );
}
