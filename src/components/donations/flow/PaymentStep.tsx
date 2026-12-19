import { useState } from 'react';
import type { FlowCopy, MethodId } from './copy';
import type { Details } from './types';
import styles from './flow.module.css';

const LOGOS: Partial<Record<MethodId, string>> = {
    reduniq_mbway: '/payment-icons/mbway.svg',
    reduniq_multibanco: '/payment-icons/multibanco.svg',
    reduniq_pix: '/payment-icons/pix-original.png',
};

export function PaymentStep({
    copy,
    formId,
    methods,
    method,
    details,
    onMethod,
    onEditDetails,
}: {
    copy: FlowCopy;
    formId: string;
    methods: { main: MethodId[]; more: MethodId[] };
    method: MethodId;
    details: Details;
    onMethod: (method: MethodId) => void;
    onEditDetails: () => void;
}) {
    const [expanded, setExpanded] = useState(methods.more.includes(method));
    const visible = expanded ? [...methods.main, ...methods.more] : methods.main;

    return (
        <>
            <div role="radiogroup" aria-label={copy.payment.title} className="space-y-2.5">
                {visible.map((id) => {
                    const [label, hint] = copy.payment.methods[id];
                    return (
                        <label key={id} className={styles.method}>
                            <input type="radio" name={`${formId}-method`} checked={method === id} onChange={() => onMethod(id)} className={styles.radio} />
                            <span className="min-w-0 flex-1">
                                <span className="block text-[17px] font-semibold leading-snug tracking-[-0.01em]">{label}</span>
                                <span className="block text-[15px] leading-snug text-muted">{hint}</span>
                            </span>
                            {LOGOS[id] && (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img src={LOGOS[id]} alt="" className="h-7 w-auto max-w-[5.5rem] shrink-0 object-contain" />
                            )}
                        </label>
                    );
                })}
            </div>
            {!expanded && methods.more.length > 0 && (
                <button type="button" onClick={() => setExpanded(true)} className={`${styles.link} mt-2`}>
                    <span className="text-base font-semibold">{copy.payment.more}</span>
                </button>
            )}
            <div className="mt-5 flex items-center justify-between gap-4 border-t border-line pt-5">
                <p className="min-w-0 text-[15px] leading-snug text-muted">
                    {copy.payment.invoice} <span className="font-semibold text-ink">{details.name}</span>
                    <span className="block truncate">{details.email}</span>
                </p>
                <button type="button" onClick={onEditDetails} className={styles.link}>
                    <span className="text-base font-semibold">{copy.change}</span>
                </button>
            </div>
        </>
    );
}
