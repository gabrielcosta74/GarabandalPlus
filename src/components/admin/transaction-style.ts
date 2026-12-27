import type { Tone } from '../../lib/admin-transactions';

// O `button { font: inherit }` de globals.css ganha às classes: nos botões, o peso e o tamanho da letra precisam de «!».
export const FIELD = 'h-11 rounded-[10px] bg-paper px-4 text-[15px] text-ink outline-none transition-colors hover:bg-line/70 focus-visible:ring-2 focus-visible:ring-brand';
export const BUTTON = `${FIELD} cursor-pointer font-semibold! disabled:cursor-not-allowed disabled:opacity-50`;

/** Plus Jakarta Sans: a letra do admin. */
export const FONT = '[font-family:var(--font-admin-sans)]';

export const TONES: Record<Tone, string> = { normal: 'text-ink', muted: 'text-muted', waiting: 'font-semibold text-amber-800', problem: 'font-semibold text-red-700' };

export const money = (value: number, currency = 'EUR') => new Intl.NumberFormat('pt-PT', { style: 'currency', currency, useGrouping: true }).format(value);
