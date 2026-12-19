import { useRef, useState } from 'react';
import type { BankTransferDetails } from '../../../lib/bank-transfer-details';
import type { FlowCopy } from './copy';
import styles from './flow.module.css';

const groupIban = (iban: string) => iban.replace(/\s/g, '').replace(/(.{4})(?=.)/g, '$1 ');

export function TransferStep({ copy, amount, amountLabel, bank }: { copy: FlowCopy; amount: number; amountLabel: string; bank: BankTransferDetails | null }) {
    const [copied, setCopied] = useState<string | null>(null);
    if (!bank) return <div className="h-64 animate-pulse rounded-3xl bg-paper" />;

    const rows: Array<[label: string, shown: string, toCopy: string | null]> = [
        ['IBAN', groupIban(bank.iban), bank.iban.replace(/\s/g, '')],
        [copy.transfer.holder, bank.beneficiary_name, bank.beneficiary_name],
        [copy.transfer.amount, amountLabel, amount.toFixed(2).replace('.', ',')],
        [copy.transfer.bank, bank.bank_name, null],
        ['BIC/SWIFT', bank.bic_swift, bank.bic_swift],
        [copy.transfer.reference, bank.reference_note, bank.reference_note],
    ];
    const copyValue = async (label: string, value: string) => {
        await navigator.clipboard.writeText(value);
        setCopied(label);
    };

    return (
        <dl className="rounded-3xl bg-paper px-5">
            {rows.filter(([, shown]) => shown).map(([label, shown, value]) => (
                <div key={label} className="flex items-center gap-3 border-b border-ink/10 py-4 last:border-0">
                    <div className="min-w-0 flex-1">
                        <dt className="text-[15px] text-muted">{label}</dt>
                        <dd className="mt-0.5 text-[17px] font-semibold leading-snug tracking-[-0.01em] tabular-nums">{shown}</dd>
                    </div>
                    {value && (
                        <button type="button" aria-label={`${copy.transfer.copy} ${label}`} onClick={() => copyValue(label, value)} className={styles.copy}>
                            <span aria-live="polite" className="text-[15px] font-semibold">{copied === label ? copy.transfer.copied : copy.transfer.copy}</span>
                        </button>
                    )}
                </div>
            ))}
        </dl>
    );
}

export function ProofStep({ copy, proofName, uploading, onFile }: { copy: FlowCopy; proofName: string | null; uploading: boolean; onFile: (file: File) => void }) {
    const input = useRef<HTMLInputElement>(null);
    return (
        <>
            <input
                ref={input}
                type="file"
                accept="image/*,application/pdf"
                className="hidden"
                onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.target.value = '';
                    if (file) onFile(file);
                }}
            />
            <button type="button" disabled={uploading} onClick={() => input.current?.click()} className={styles.drop}>
                <span className="max-w-full truncate text-lg font-semibold tracking-[-0.015em]">
                    {uploading ? copy.proof.uploading : proofName ? copy.proof.ready : copy.proof.choose}
                </span>
                <span className="max-w-full truncate text-[15px] text-muted">{proofName ?? copy.proof.limit}</span>
                {proofName && !uploading && <span className="mt-2 text-[15px] font-semibold text-brand">{copy.proof.replace}</span>}
            </button>
        </>
    );
}
