'use client';

import { useSiteLocale } from '../../../contexts/LocaleContext';
import { useCallback, useEffect, useRef, useState } from 'react';
import { captureAnalyticsEvent } from '../../../lib/analytics';
import { readLastDonation, type LastDonation } from '../flow/useDonorDetails';
import { formatAmount } from '../page/content';
import { THANKS_COPY } from './copy';
import ThanksDialog, { type ThanksState } from './ThanksDialog';

/** Confirmações seguidas enquanto o banco não responde (cerca de 40 segundos). */
const CHECKS = 8;

/** Regresso da Reduniq depois de um donativo único. O servidor é que confirma o pagamento. */
export default function PaymentReturn({ isEn, params, onPaid, onRetry }: {
    isEn: boolean;
    params: URLSearchParams;
    onPaid: () => void;
    onRetry: () => void;
}) {
    const spanish = useSiteLocale().locale === 'es';
    const copy = spanish ? THANKS_COPY.es : isEn ? THANKS_COPY.en : THANKS_COPY.pt;
    const token = params.get('token');
    const orderRef = params.get('orderRef');
    const returned = params.get('provider') === 'reduniq';
    const key = returned ? `${orderRef ?? ''}|${token ?? ''}` : null;
    const canceled = Boolean(params.get('canceled'));

    const [open, setOpen] = useState(false);
    const [state, setState] = useState<ThanksState>('checking');
    const [amount, setAmount] = useState<number | null>(null);
    const [last, setLast] = useState<LastDonation | null>(null);
    const [checks, setChecks] = useState(0);
    const started = useRef<string | null>(null);
    const paidKey = useRef<string | null>(null);

    const confirm = useCallback(async () => {
        try {
            const res = await fetch('/api/reduniq/confirm', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ ...(token ? { token } : {}), ...(orderRef ? { orderRef } : {}) }),
            });
            const data = await res.json();
            if (!res.ok || !data?.success) throw new Error('unconfirmed');
            const status = String(data.transactionStatus ?? '');
            if (status === '4') {
                // A Reduniq responde em cêntimos.
                const paid = Number(data.paymentAmount) / 100 || null;
                setAmount(paid);
                setState('paid');
                if (paidKey.current === key) return;
                paidKey.current = key;
                captureAnalyticsEvent('donation_completed', { amount: paid, payment_provider: 'reduniq', locale: isEn ? 'en' : 'pt' });
                onPaid();
            } else setState(status === '3' ? 'failed' : ['0', '1', '2'].includes(status) ? 'pending' : 'unknown');
        } catch {
            setState('unknown');
        }
    }, [isEn, key, onPaid, orderRef, token]);

    useEffect(() => {
        if (key === null || started.current === key) return;
        started.current = key;
        if (!token && !orderRef && !canceled) return;
        setLast(readLastDonation());
        setChecks(0);
        setOpen(true);
        if (token || orderRef) {
            setState('checking');
            void confirm();
        } else setState('failed');
    }, [canceled, confirm, key, orderRef, token]);

    // PIX, MB WAY e Multibanco podem demorar: a janela muda sozinha quando o pagamento chega.
    useEffect(() => {
        if (!open || state !== 'pending' || checks >= CHECKS) return;
        const timer = setTimeout(() => { void confirm().finally(() => setChecks((count) => count + 1)); }, 5000);
        return () => clearTimeout(timer);
    }, [checks, confirm, open, state]);

    const close = () => {
        setOpen(false);
        // Sem isto, atualizar a página voltava a abrir a janela.
        window.history.replaceState(null, '', window.location.pathname);
    };
    const retry = () => { close(); onRetry(); };

    const given = last?.amount ?? amount;
    const words = state === 'paid' ? { title: copy.paid.title(last?.firstName ?? ''), text: copy.paid.text } : { title: copy[state].title, text: copy[state].text };

    return (
        <ThanksDialog
            isEn={isEn}
            open={open}
            state={state}
            {...words}
            amount={given ? formatAmount(given, isEn) : null}
            aside={(
                <p className="text-right text-[15px] leading-snug text-muted">
                    {new Date().toLocaleDateString(isEn ? 'en-GB' : 'pt-PT', { day: 'numeric', month: 'long' })}
                    <span className="block">{new Date().getFullYear()}</span>
                </p>
            )}
            note={last?.email ? copy.receipt(last.email) : copy.receiptSoon}
            primary={state === 'failed'
                ? { label: copy.retry, onClick: retry }
                : state === 'unknown' && (token || orderRef)
                    ? { label: copy.recheck, onClick: () => { setState('checking'); void confirm(); } }
                    : { label: copy.back, onClick: close }}
            secondary={state === 'pending' ? { label: copy.notPaid, onClick: retry } : undefined}
            onClose={close}
        />
    );
}
