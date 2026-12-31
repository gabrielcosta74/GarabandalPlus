import { BUTTON, FIELD, FONT } from '../../../../components/admin/transaction-style';

export { BUTTON, FIELD, FONT };

/** O botão principal do admin (o mesmo do painel das Transações). */
export const PRIMARY = 'inline-flex h-11 shrink-0 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-[10px] bg-ink px-5 text-[15px]! font-semibold! text-white outline-none transition-colors hover:bg-ink-soft focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50';
export const ICON = 'relative inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-[10px] text-muted outline-none transition-colors hover:bg-paper hover:text-ink focus-visible:ring-2 focus-visible:ring-brand disabled:cursor-default disabled:opacity-40';
export const LINK = 'cursor-pointer font-semibold! text-brand-700 underline-offset-4 hover:underline';
export const FLOAT = 'rounded-2xl border border-line bg-white shadow-[0_18px_50px_rgba(15,27,51,0.14)]';

export const cx = (...values: (string | false | null | undefined)[]) => values.filter(Boolean).join(' ');
