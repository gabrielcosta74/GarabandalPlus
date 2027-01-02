"use client";

import { useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Info, LoaderCircle } from 'lucide-react';

import { categoryLabel, isBankDebit, looksLikeBankDebit, requiresInvoice, KIND_LABELS } from '../../../lib/ledger/categories';
import { isSalary } from '../../../lib/ledger/salary';
import { RAIL_NAME } from '../../../lib/ledger/terminal-close';
import { formatDay, formatEur } from '../../../lib/ledger/format';
import PaymentMark from '../PaymentMark';
import { STATE_PILL, visualFor, type RowState } from './theme';
import type { LedgerMovement } from './types';

export function cx(...values: Array<string | false | null | undefined>) {
  return values.filter(Boolean).join(' ');
}

/** Critically damped: settles fast, never wobbles. */
export const SPRING = { type: 'spring', stiffness: 460, damping: 42, mass: 0.9 } as const;

// ---------------------------------------------------------------------------
// Surfaces and buttons
// ---------------------------------------------------------------------------

/** A group of rows on the white page: a line above and below, never a box. */
export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={cx('border-y border-zinc-200/70', className)}>{children}</section>;
}

type Variant = 'primary' | 'dark' | 'secondary' | 'outline' | 'danger' | 'ghost';
const DARK = 'bg-zinc-900 text-white hover:bg-zinc-800 disabled:bg-zinc-100 disabled:text-zinc-500';
const VARIANTS: Record<Variant, string> = {
  primary: DARK,
  dark: DARK,
  secondary: 'bg-zinc-50 text-zinc-900 hover:bg-zinc-200/70 disabled:text-zinc-400 disabled:hover:bg-zinc-50',
  /** The button of a row: quiet until the pointer is on it. */
  outline: 'border border-zinc-300 bg-white text-zinc-900 hover:border-zinc-900 hover:bg-zinc-900 hover:text-white disabled:border-zinc-200 disabled:bg-white disabled:text-zinc-400',
  /** Only inside a confirmation. */
  danger: 'bg-rose-700 text-white hover:bg-[#951616] disabled:bg-zinc-100 disabled:text-zinc-500',
  ghost: 'text-zinc-600 hover:bg-zinc-50 hover:text-zinc-900 disabled:text-zinc-300 disabled:hover:bg-transparent',
};

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md' | 'lg' };

// `button { font: inherit }` in globals.css beats the classes: weight and size need «!».
export function Button({ variant = 'secondary', size = 'md', className, children, ...props }: ButtonProps) {
  return (
    <button
      type="button"
      {...props}
      className={cx(
        'inline-flex h-11 cursor-pointer select-none items-center justify-center gap-2 whitespace-nowrap rounded-[10px] px-4 text-[15px]! font-semibold! outline-none',
        'transition-[background-color,border-color,color,transform] duration-150 ease-out active:scale-[0.97] motion-reduce:active:scale-100',
        'focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:active:scale-100',
        size === 'lg' && 'h-12',
        VARIANTS[variant],
        className,
      )}
    >
      {children}
    </button>
  );
}

export function Tick({ className = 'h-3.5 w-3.5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={cx('lg-tick shrink-0', className)} aria-hidden>
      <path d="M2.5 6.3l2.3 2.3 4.7-5" />
    </svg>
  );
}

const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

/**
 * A button that tells what is happening: saving, then a drawn tick, then
 * `onDone` (the row leaves, the panel closes). `action` returns false when it failed.
 */
export function ActionButton({ action, onDone, label, saving = 'A guardar', done, variant = 'outline', disabled, className, ...props }: Omit<ButtonProps, 'onClick' | 'children'> & {
  action: () => Promise<boolean>; onDone?: () => void; label: string; saving?: string; done: string;
}) {
  const [phase, setPhase] = useState<'idle' | 'saving' | 'done' | 'failed'>('idle');
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const run = async () => {
    if (phase === 'saving' || phase === 'done') return;
    setPhase('saving');
    const ok = await action().catch(() => false);
    if (ok) {
      if (alive.current) setPhase('done');
      await wait(620);
      // Also when the button is gone: the list still has to be read again.
      onDone?.();
    }
    if (alive.current) setPhase(ok ? 'idle' : 'failed');
  };

  const settled = phase === 'saving' || phase === 'done';
  return (
    <Button
      {...props}
      variant={variant}
      disabled={disabled}
      aria-busy={phase === 'saving'}
      onClick={event => { event.stopPropagation(); void run(); }}
      className={cx(
        settled && 'pointer-events-none',
        variant === 'outline' && phase === 'saving' && 'border-zinc-100! bg-zinc-100! text-zinc-600!',
        variant !== 'primary' && phase === 'done' && 'border-zinc-900! bg-zinc-900! text-white!',
        className,
      )}
    >
      {phase === 'saving' && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden />}
      {phase === 'done' && <Tick />}
      <span aria-live="polite">{phase === 'saving' ? saving : phase === 'done' ? done : phase === 'failed' ? 'Tentar de novo' : label}</span>
    </Button>
  );
}

/** Square icon-only button. */
export function IconButton({ label, className, children, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      {...props}
      className={cx(
        'flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] text-zinc-500 outline-none transition-[background-color,color,transform] duration-150 ease-out',
        'hover:bg-zinc-50 hover:text-zinc-900 active:scale-95 focus-visible:ring-2 focus-visible:ring-brand',
        'disabled:text-zinc-300 disabled:hover:bg-transparent disabled:active:scale-100',
        className,
      )}
    >
      {children}
    </button>
  );
}

/** Explanations live here, one hover away, instead of on the page. */
export function Hint({ children, align = 'left' }: { children: ReactNode; align?: 'left' | 'right' }) {
  return (
    <span className="group/hint relative inline-flex">
      <button type="button" className="flex h-5 w-5 items-center justify-center rounded-full text-zinc-400 outline-none transition-colors duration-150 hover:text-zinc-900 focus-visible:text-zinc-900" aria-label="Ajuda">
        <Info className="h-3.5 w-3.5" aria-hidden />
      </button>
      <span
        role="tooltip"
        className={cx(
          'lg-float pointer-events-none absolute top-full z-40 mt-2 w-72 rounded-[10px] px-3.5 py-3 text-[14px] font-normal leading-relaxed tracking-normal text-zinc-700 opacity-0',
          'translate-y-1 scale-[0.98] transition-[opacity,transform] duration-150 ease-out',
          'group-hover/hint:translate-y-0 group-hover/hint:scale-100 group-hover/hint:opacity-100 group-focus-within/hint:translate-y-0 group-focus-within/hint:scale-100 group-focus-within/hint:opacity-100',
          align === 'left' ? 'left-0 origin-top-left' : 'right-0 origin-top-right',
        )}
      >
        {children}
      </span>
    </span>
  );
}

/** A number beside a title or a tab. */
export function Count({ value, tone = 'neutral' }: { value: number; tone?: 'neutral' | 'attention' }) {
  return <span className={cx('text-[15px] font-medium tabular-nums', tone === 'attention' ? 'text-orange-700' : 'text-zinc-500')}>{value}</span>;
}

// ---------------------------------------------------------------------------
// Category, state and amount
// ---------------------------------------------------------------------------

export function IconTile({ code }: { code: string | null | undefined }) {
  const { icon: Icon } = visualFor(code);
  return (
    <span className="lg-icon flex h-8 w-[46px] shrink-0 items-center justify-center text-zinc-700" aria-hidden>
      <Icon className="h-[18px] w-[18px]" strokeWidth={1.6} />
    </span>
  );
}

/** The logo of who sent the money when it has one, else the icon of the category. */
export function MovementMark({ movement }: { movement: LedgerMovement }) {
  const code = effectiveCategory(movement);
  if (movement.close) return <PaymentMark method={movement.close.rail} />;
  if (code === 'liquidacao_reduniq' || code === 'comissao_reduniq') return <PaymentMark method="reduniq" />;
  return <IconTile code={code} />;
}

export function CategoryPill({ code, tentative = false }: { code: string | null | undefined; tentative?: boolean }) {
  if (!code) return <span className="text-[15px] text-zinc-500">Sem categoria</span>;
  return (
    <span
      className={cx('block max-w-full truncate', tentative ? 'text-zinc-500' : 'text-zinc-900')}
      title={tentative ? 'Sugestão do sistema, por confirmar' : undefined}
    >
      {categoryLabel(code)}{tentative ? '?' : ''}
    </span>
  );
}

export function rowState(movement: LedgerMovement): { state: RowState; label: string } {
  if (movement.status === 'ignored') return { state: 'ignored', label: 'Ignorado' };
  if (movement.split && isOpen(movement)) {
    const issued = movement.split.filter(part => part.state === 'issued').length;
    return {
      state: movement.split.some(part => part.state === 'failed') ? 'missing' : 'confirm',
      label: `${issued} de ${movement.split.length} faturas`,
    };
  }
  // Before "Falta a fatura": a bank fee never gets one.
  if (bankDebitGuess(movement)) return { state: 'guess', label: 'É do banco?' };
  const items = missingItems(movement);
  if (items.length === 0 && isBankDebit(movement.amount, movement.categoryCode)) return { state: 'bank', label: 'Débito do banco' };
  if (items.length === 0) return { state: 'complete', label: 'Completo' };
  if (items.includes('fatura')) return { state: 'missing', label: 'Sem fatura' };
  if (items.includes('documento')) return { state: 'missing', label: isSalary(movement) ? 'Falta o recibo' : 'Falta a fatura' };
  if (items.includes('categoria')) return { state: 'missing', label: 'Sem categoria' };
  return { state: 'confirm', label: 'Por confirmar' };
}

/** The state of a row, in words. Colour only on the letters, never a coloured pill. */
export const BADGE = 'inline-flex max-w-full items-center gap-1.5 truncate whitespace-nowrap bg-transparent! px-0! text-[15px] font-medium';

export function StatePill({ movement }: { movement: LedgerMovement }) {
  const { state, label } = rowState(movement);
  return <span className={cx(BADGE, STATE_PILL[state])}>{label}</span>;
}

export function Amount({ value, className }: { value: number | null; className?: string }) {
  return (
    <span className={cx('whitespace-nowrap font-semibold tracking-[-0.01em] tabular-nums text-zinc-900', className)}>
      {formatEur(value, { signed: true })}
    </span>
  );
}

export function Delta({ current, previous, invert = false }: { current: number; previous: number | null; invert?: boolean }) {
  if (previous === null || previous === 0) return null;
  const change = ((current - previous) / Math.abs(previous)) * 100;
  const good = invert ? change <= 0 : change >= 0;
  return (
    <span className="inline-flex items-center gap-0.5 text-[12px] font-medium tabular-nums text-zinc-400" title="Face ao mês anterior">
      <span className={good ? 'text-emerald-500' : 'text-rose-500'} aria-hidden>{change >= 0 ? '↑' : '↓'}</span>
      {Math.abs(change).toFixed(0)}%
    </span>
  );
}

// ---------------------------------------------------------------------------
// States
// ---------------------------------------------------------------------------

export function EmptyState({ icon, title, children, action }: { icon?: ReactNode; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-16 text-center">
      {icon ? <div className="mb-4">{icon}</div> : null}
      <p className="text-lg font-semibold tracking-[-0.015em] text-zinc-900">{title}</p>
      {children ? <div className="mx-auto mt-1 max-w-sm text-zinc-500">{children}</div> : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-wrap items-center justify-between gap-3 border-y border-zinc-200/70 py-3">
      <span className="font-medium text-rose-700">{message}</span>
      {onRetry ? <Button onClick={onRetry}>Tentar de novo</Button> : null}
    </div>
  );
}

const Bar = ({ className }: { className: string }) => <span className={cx('block animate-pulse rounded-md bg-zinc-50 motion-reduce:animate-none', className)} />;

export function LoadingRows({ rows = 7 }: { rows?: number }) {
  return (
    <div role="status" aria-label="A carregar os movimentos">
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="flex items-center gap-4 border-b border-zinc-200/70 py-4">
          <Bar className="h-8 w-[46px]" />
          <div className="flex-1 space-y-2"><Bar className="h-4 w-40" /><Bar className="h-3.5 w-56 max-w-full" /></div>
          <Bar className="h-11 w-28 max-sm:hidden" />
        </div>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Movement helpers
// ---------------------------------------------------------------------------

/** First line for a movement: the person, else the kind of movement. */
export function movementTitle(movement: Pick<LedgerMovement, 'counterpartyName' | 'description' | 'kind' | 'close'>): string {
  if (movement.close) return `Pagamentos ${RAIL_NAME[movement.close.rail]} de ${formatDay(movement.close.paidOn)}`;
  if (movement.counterpartyName) return movement.counterpartyName;
  return movement.kind !== 'other' ? KIND_LABELS[movement.kind] : movement.description;
}

export function isOpen(movement: LedgerMovement): boolean {
  return movement.status === 'unreviewed' || movement.status === 'suggested';
}

export function effectiveCategory(movement: LedgerMovement): string | null {
  return movement.categoryCode || movement.suggestedCategoryCode || null;
}

export function missingDocument(movement: LedgerMovement): boolean {
  return movement.amount < 0 && movement.needsDocument && movement.documentCount === 0 && !movement.paperDocument;
}

/**
 * The words look like a bank fee but nobody confirmed it: either the app only
 * suggests it, or it was filed as an expense and is waiting for a document.
 */
export function bankDebitGuess(movement: LedgerMovement): boolean {
  if (movement.status === 'ignored') return false;
  if (!movement.categoryCode) return isBankDebit(movement.amount, movement.suggestedCategoryCode);
  return missingDocument(movement) && looksLikeBankDebit(movement);
}

/** An invoice is really missing: a line that reads like a bank fee is a question, not a paper to look for. */
export function needsInvoiceFile(movement: LedgerMovement): boolean {
  return missingDocument(movement) && !bankDebitGuess(movement);
}

export function missingInvoice(movement: LedgerMovement): boolean {
  return movement.amount > 0 && requiresInvoice(effectiveCategory(movement)) && movement.invoiceRefs.length === 0;
}

/** What still has to be done for a movement to be complete, in plain words. */
export function missingItems(movement: LedgerMovement): string[] {
  if (movement.status === 'ignored') return [];
  const items: string[] = [];
  if (!movement.categoryCode) items.push(movement.suggestedCategoryCode ? 'confirmar' : 'categoria');
  if (missingInvoice(movement)) items.push('fatura');
  if (missingDocument(movement)) items.push('documento');
  if (items.length === 0 && isOpen(movement)) items.push('confirmar');
  return items;
}
