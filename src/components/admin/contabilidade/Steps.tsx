"use client";

import type { ReactNode } from 'react';
import { Check } from 'lucide-react';

import { cx } from './ui';

export type StepState = 'active' | 'done' | 'todo';

/**
 * One step of a short guided flow. Only the active step is open; a finished
 * step folds into one line saying what was chosen, with "Alterar" to reopen
 * it; later steps show only their title, so the admin always sees where they
 * are and what is left.
 */
export function Step({ n, title, state, summary, onEdit, editDisabled, children }: {
  n: number;
  title: string;
  state: StepState;
  summary?: ReactNode;
  onEdit?: () => void;
  editDisabled?: boolean;
  children?: ReactNode;
}) {
  return (
    <li className={cx('relative border-b border-zinc-200/70 last:border-0', state === 'active' ? 'py-5' : 'py-4')}>
      <div className="flex items-start gap-3">
        <span
          className={cx(
            'mt-px flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold',
            state === 'done' && 'bg-zinc-900 text-white',
            state === 'active' && 'bg-zinc-900 text-white',
            state === 'todo' && 'bg-zinc-100 text-zinc-500',
          )}
          aria-hidden
        >
          {state === 'done' ? <Check className="h-3.5 w-3.5" /> : n}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <p className={cx('text-[16px] font-semibold', state === 'todo' ? 'text-zinc-500' : 'text-zinc-900')}>{title}</p>
            {state === 'done' && onEdit && (
              <button
                type="button"
                onClick={onEdit}
                disabled={editDisabled}
                className="cursor-pointer -my-2 h-10 rounded-[8px] px-2 font-semibold! text-brand-700 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-brand disabled:cursor-not-allowed disabled:opacity-50"
              >
                Alterar
              </button>
            )}
          </div>
          {state === 'done' && summary && <div className="mt-0.5 text-zinc-600">{summary}</div>}
          {state === 'active' && <div className="mt-3 space-y-3">{children}</div>}
        </div>
      </div>
    </li>
  );
}

export function Steps({ children }: { children: ReactNode }) {
  return <ol className="border-t border-zinc-200/70">{children}</ol>;
}

/** A large, clickable choice: the whole card is the target, the state is visible. */
export function ChoiceCard({ selected, disabled, onSelect, children }: {
  selected?: boolean;
  disabled?: boolean;
  onSelect: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      disabled={disabled}
      aria-pressed={selected}
      className={cx(
        'flex w-full cursor-pointer items-start gap-3 rounded-[10px] bg-white p-3.5 text-left outline-none ring-1 transition-[background-color,box-shadow,transform] duration-150 ease-out active:scale-[0.99]',
        'focus-visible:ring-2 focus-visible:ring-brand disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100',
        selected ? 'ring-2 ring-zinc-900' : 'ring-zinc-200 hover:ring-zinc-400',
      )}
    >
      <span
        className={cx('mt-0.5 h-[18px] w-[18px] shrink-0 rounded-full border-2 transition-[border-width,border-color]', selected ? 'border-[5px] border-zinc-900' : 'border-zinc-300')}
        aria-hidden
      />
      <span className="min-w-0 flex-1">{children}</span>
    </button>
  );
}

/** A short remark beside a name. Words, not a coloured pill. */
export function Pill({ tone = 'neutral', children }: { tone?: 'neutral' | 'good' | 'info' | 'attention'; children: ReactNode }) {
  return <span className={cx('text-[14px] font-medium', tone === 'attention' ? 'text-orange-700' : 'text-zinc-500')}>{children}</span>;
}
