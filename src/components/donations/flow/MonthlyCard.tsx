import type { ReactNode } from 'react';
import styles from './monthlyCard.module.css';

/** O donativo mensal em forma de cartão: o mesmo na confirmação e na gestão. */
export function MonthlyCard({ label, amount, per, note, name, detail, action }: {
    label: string;
    amount: string;
    per: string;
    /** Valor aproximado na moeda da pessoa, quando não é em euros. */
    note?: string | null;
    name: string;
    detail: ReactNode;
    action?: { label: string; onClick: () => void; disabled?: boolean };
}) {
    return (
        <div className={styles.card}>
            <div className="flex items-start justify-between gap-4">
                <p className="pt-1 text-[15px] font-medium text-white/80">{label}</p>
                {action && (
                    <button type="button" onClick={action.onClick} disabled={action.disabled} className={styles.action}>
                        <span className="text-[15px] font-semibold">{action.label}</span>
                    </button>
                )}
            </div>
            <div>
                <p className="flex flex-wrap items-baseline gap-x-2.5">
                    <span className="text-[clamp(2.5rem,12vw,3.25rem)] font-semibold leading-none tracking-[-0.045em] tabular-nums">{amount}</span>
                    <span className="text-lg text-white/80">{per}</span>
                </p>
                {note && <p className="mt-1.5 text-[15px] text-white/80">{note}</p>}
            </div>
            <div className="flex items-end justify-between gap-4 text-[15px] leading-snug">
                <p className="min-w-0 truncate font-semibold">{name}</p>
                <p className="shrink-0 text-right text-white/80 tabular-nums">{detail}</p>
            </div>
        </div>
    );
}
