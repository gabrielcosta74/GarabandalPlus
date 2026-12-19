import type { FlowCopy } from './copy';
import type { Frequency } from './types';
import styles from './flow.module.css';

/** Doze pedras em fiadas desencontradas, de baixo para cima: uma por cada mês. */
const STONES: ReadonlyArray<readonly [x: number, y: number, width: number]> = [
    [0, 48, 26], [29, 48, 20], [52, 48, 28],
    [0, 32, 18], [21, 32, 30], [54, 32, 26],
    [0, 16, 28], [31, 16, 22], [56, 16, 24],
    [0, 0, 20], [23, 0, 27], [53, 0, 27],
];

export function FrequencyChoice({
    copy,
    name,
    value,
    yearTotal,
    onChange,
}: {
    copy: FlowCopy;
    name: string;
    value: Frequency;
    /** O que a ajuda mensal soma em doze meses, já na moeda da pessoa; `null` sem valor escolhido. */
    yearTotal: string | null;
    onChange: (next: Frequency) => void;
}) {
    return (
        <fieldset className="mb-3">
            <legend className="sr-only">{copy.amount.frequency}</legend>
            <div className={styles.frequency} data-value={value}>
                {(['once', 'monthly'] as const).map((option) => (
                    <label key={option} className={styles.option} data-option={option}>
                        <input type="radio" name={name} value={option} checked={value === option} onChange={() => onChange(option)} className="sr-only" />
                        <span className="text-[17px] font-semibold leading-tight tracking-[-0.015em]">{copy.amount[option]}</span>
                        <span className={styles.optionHint}>{copy.amount.hints[option]}</span>
                    </label>
                ))}
            </div>
            {value === 'monthly' && (
                <div className={styles.monthly}>
                    <svg viewBox="0 0 80 62" className="w-[5.25rem] shrink-0" fill="currentColor" aria-hidden>
                        {STONES.map(([x, y, width], month) => (
                            <rect key={month} x={x} y={y} width={width} height="13" rx="3" className={styles.stone} style={{ animationDelay: `${120 + month * 55}ms`, fillOpacity: 0.72 + ((month * 5) % 7) * 0.045 }} />
                        ))}
                    </svg>
                    <div className="min-w-0">
                        {yearTotal && <p className="mb-1 text-lg font-semibold leading-snug tracking-[-0.02em] text-balance tabular-nums">{copy.amount.year(yearTotal)}</p>}
                        <p className={yearTotal ? 'text-[15px] leading-snug' : 'text-[17px] font-medium leading-snug text-balance'}>{copy.amount.monthlyNote}</p>
                    </div>
                </div>
            )}
        </fieldset>
    );
}
