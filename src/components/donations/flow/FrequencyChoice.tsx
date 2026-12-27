import { BankCard } from './BankCard';
import type { FlowCopy } from './copy';
import type { Frequency } from './types';
import styles from './flow.module.css';

/** Duas escolhas grandes, com o mensal primeiro. Escolher não muda a altura de nada. */
export function FrequencyChoice({
    copy,
    name,
    value,
    onChange,
}: {
    copy: FlowCopy;
    name: string;
    value: Frequency;
    onChange: (next: Frequency) => void;
}) {
    return (
        <fieldset className="mb-4">
            <legend className="sr-only">{copy.amount.frequency}</legend>
            <div className="grid gap-2.5">
                {(['monthly', 'once'] as const).map((option) => (
                    <label key={option} className={styles.option} data-option={option}>
                        <input type="radio" name={name} value={option} checked={value === option} onChange={() => onChange(option)} className="sr-only" />
                        <span className={styles.check} aria-hidden>
                            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
                        </span>
                        <span className="min-w-0 flex-1">
                            <span className={styles.optionTitle}>{copy.amount[option]}</span>
                            <span className={styles.optionHint}>{copy.amount.hints[option]}</span>
                        </span>
                        {option === 'monthly' && <span className={styles.bankCard}><BankCard className="block w-full" /></span>}
                    </label>
                ))}
            </div>
        </fieldset>
    );
}
