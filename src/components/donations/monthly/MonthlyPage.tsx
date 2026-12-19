'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { MONTHLY_MAX_CENTS } from '../../../lib/donation-monthly';
import type { MonthlySnapshot } from '../../../lib/reduniq/monthly-donations';
import flow from '../flow/flow.module.css';
import AmountPicker from '../page/AmountPicker';
import { parseAmount } from '../page/money';
import { COPY, formatAmount } from '../page/content';
import { THANKS_COPY } from '../thanks/copy';
import ThanksDialog from '../thanks/ThanksDialog';
import { MONTHLY_COPY, type MonthlyCopy } from './copy';

const STORAGE_KEY = 'garabandal.monthly-link.v1';
const CHECKS = 8;

type Action = { action: 'view' | 'cancel' | 'card' } | { action: 'amount'; amountCents: number };

class ManageError extends Error {}

async function manage<T>(token: string, action: Action): Promise<T> {
    const res = await fetch('/api/donations/monthly/manage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, ...action }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new ManageError(data.error || 'other');
    return data as T;
}

/** A ligação sai da barra de endereço logo que é lida; fica só nesta aba. */
function readToken() {
    const token = new URLSearchParams(window.location.hash.slice(1)).get('t');
    try {
        if (!token) return window.sessionStorage.getItem(STORAGE_KEY);
        window.history.replaceState(null, '', window.location.pathname);
        window.sessionStorage.setItem(STORAGE_KEY, token);
    } catch {
        // Sem armazenamento, a ligação serve só até a página fechar.
    }
    return token;
}

const THANKED_KEY = 'garabandal.monthly-thanked.v1';

/** `true` só na primeira vez que este pagamento é mostrado neste navegador. */
function firstTimeSeen(paymentId: string) {
    try {
        if (window.localStorage.getItem(THANKED_KEY) === paymentId) return false;
        window.localStorage.setItem(THANKED_KEY, paymentId);
    } catch {
        // Sem armazenamento, agradece outra vez.
    }
    return true;
}

const isToday = (value: string) => new Date(value).toDateString() === new Date().toDateString();

/** Depois de pagar, e sempre que a pessoa abre a ligação do email. */
export default function MonthlyPage({ isEn }: { isEn: boolean }) {
    const copy = isEn ? MONTHLY_COPY.en : MONTHLY_COPY.pt;
    const [token, setToken] = useState<string | null>(null);
    const [data, setData] = useState<MonthlySnapshot | null>(null);
    const [needsLink, setNeedsLink] = useState<'ask' | 'expired' | null>(null);
    const [checks, setChecks] = useState(0);
    const [loadFailed, setLoadFailed] = useState(false);

    const load = useCallback(async (value: string) => {
        setLoadFailed(false);
        try {
            setData(await manage<MonthlySnapshot>(value, { action: 'view' }));
        } catch (error) {
            if (error instanceof ManageError && ['link', 'invalid', 'not_found'].includes(error.message)) setNeedsLink('expired');
            else setLoadFailed(true);
        }
    }, []);

    useEffect(() => {
        const open = () => {
            const value = readToken();
            setToken(value);
            if (!value) return setNeedsLink('ask');
            setNeedsLink(null);
            setChecks(0);
            void load(value);
        };
        open();
        // Abrir outra ligação na mesma aba só muda o que está depois do «#».
        const changed = () => { if (window.location.hash.includes('t=')) open(); };
        window.addEventListener('hashchange', changed);
        return () => window.removeEventListener('hashchange', changed);
    }, [load]);

    // A confirmação do banco pode demorar uns segundos a chegar.
    useEffect(() => {
        if (!token || data?.status !== 'pending' || checks >= CHECKS) return;
        const timer = setTimeout(() => {
            setChecks((count) => count + 1);
            void load(token);
        }, 3000);
        return () => clearTimeout(timer);
    }, [checks, data, load, token]);

    let body: ReactNode;
    if (needsLink) body = <AskLink copy={copy} expired={needsLink === 'expired'} />;
    else if (data && token) body = <Manage key={data.status} copy={copy} isEn={isEn} token={token} data={data} waiting={checks >= CHECKS} onData={setData} />;
    else if (loadFailed && token) {
        body = (
            <>
                <Intro title={copy.title} text={copy.errors.other} />
                <Primary onClick={() => load(token)}>{copy.retry}</Primary>
            </>
        );
    } else body = <p role="status" className="text-[17px] text-muted">{copy.loading}</p>;

    return (
        <main className="home-page min-h-screen bg-white text-ink">
            <div className="mx-auto grid max-w-6xl gap-10 px-5 pb-24 pt-24 sm:px-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,27rem)] lg:items-start lg:gap-20 lg:pt-36">
                <div className="relative aspect-[16/10] overflow-hidden rounded-3xl bg-paper lg:sticky lg:top-32 lg:aspect-[4/3]">
                    <Image src="/images/casaantes2.webp" alt="" fill priority sizes="(min-width: 1024px) 600px, 100vw" className="object-cover" />
                </div>
                <div className="min-w-0">{body}</div>
            </div>
        </main>
    );
}

function Intro({ title, text }: { title: string; text: string }) {
    return (
        <div className="mb-8">
            <h1 className="text-[2.25rem] font-semibold leading-[1.08] tracking-[-0.035em] text-balance">{title}</h1>
            <p className="mt-3 text-[17px] leading-relaxed text-muted text-pretty">{text}</p>
        </div>
    );
}

function Primary({ children, disabled, onClick, type = 'button' }: { children: ReactNode; disabled?: boolean; onClick?: () => void; type?: 'button' | 'submit' }) {
    return (
        <button type={type} disabled={disabled} onClick={onClick} className={flow.primary}>
            <span className="text-lg font-semibold tracking-[-0.015em] tabular-nums">{children}</span>
        </button>
    );
}

/** Ação secundária, com a mesma altura da principal para ser fácil de tocar. */
function Secondary({ children, disabled, onClick }: { children: ReactNode; disabled?: boolean; onClick: () => void }) {
    return (
        <button type="button" disabled={disabled} onClick={onClick} className="flex h-16 w-full cursor-pointer items-center justify-center rounded-full bg-paper text-ink transition-colors duration-200 hover:bg-line focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-default disabled:opacity-55">
            <span className="text-lg font-semibold tracking-[-0.015em]">{children}</span>
        </button>
    );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
    return (
        <div className="flex items-baseline justify-between gap-6 border-t border-line py-4">
            <dt className="shrink-0 text-[17px] text-muted">{label}</dt>
            <dd className="text-right text-[17px] font-semibold tracking-[-0.01em] tabular-nums">{children}</dd>
        </div>
    );
}

function Manage({ copy, isEn, token, data, waiting, onData }: {
    copy: MonthlyCopy;
    isEn: boolean;
    token: string;
    data: MonthlySnapshot;
    waiting: boolean;
    onData: (data: MonthlySnapshot) => void;
}) {
    const [mode, setMode] = useState<'view' | 'amount' | 'cancel'>('view');
    const [amountText, setAmountText] = useState(String(data.amountCents / 100));
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [notice, setNotice] = useState<string | null>(null);
    const [thanks, setThanks] = useState(false);
    const amountInput = useRef<HTMLInputElement>(null);
    const area = useRef<HTMLDivElement>(null);

    const money = (cents: number) => formatAmount(cents / 100, isEn);
    const date = (value: string) => new Date(value.length === 10 ? `${value}T12:00:00` : value)
        .toLocaleDateString(isEn ? 'en-GB' : 'pt-PT', { day: 'numeric', month: 'long', year: 'numeric' });

    const firstPayment = data.status === 'active' && !data.cancelling && data.payments.length === 1 && isToday(data.payments[0].paidOn) ? data.payments[0].id : null;
    useEffect(() => {
        if (firstPayment && firstTimeSeen(firstPayment)) setThanks(true);
    }, [firstPayment]);

    const open = (next: typeof mode) => {
        setMode(next);
        setError(null);
        setNotice(null);
        setAmountText(String(data.amountCents / 100));
        area.current?.focus({ preventScroll: true });
        window.scrollTo({ top: 0 });
    };

    const run = async (action: Action) => {
        setBusy(true);
        setError(null);
        try {
            if (action.action === 'card') {
                window.location.href = (await manage<{ url: string }>(token, action)).url;
                return;
            }
            const next = await manage<MonthlySnapshot>(token, action);
            if (action.action === 'amount') {
                setNotice(next.nextAmountCents === next.amountCents ? copy.saved : copy.savedLater(money(next.nextAmountCents ?? next.amountCents)));
            }
            setMode('view');
            onData(next);
            window.scrollTo({ top: 0 });
        } catch (problem) {
            const code = problem instanceof ManageError ? problem.message : 'other';
            setError(code === 'busy' || code === 'not_allowed' ? copy.errors[code] : copy.errors.other);
        }
        setBusy(false);
    };

    const problem = error && <p role="alert" className="mb-4 text-[15px] font-medium leading-snug text-red-700">{error}</p>;
    const history = data.payments.length > 0 && (
        <section className="mt-12">
            <h2 className="mb-3 text-xl font-semibold tracking-[-0.02em]">{copy.history}</h2>
            <dl className="border-b border-line">
                {data.payments.map((payment) => <Row key={payment.id} label={date(payment.paidOn)}>{money(payment.amountCents)}</Row>)}
                {data.payments.length > 1 && <Row label={copy.total}>{money(data.payments.reduce((total, payment) => total + payment.amountCents, 0))}</Row>}
            </dl>
        </section>
    );
    const toHouse = (
        <Link href={isEn ? '/en/donations' : '/donations'} className="mt-2 inline-flex min-h-12 items-center text-brand underline-offset-4 hover:underline">
            <span className="text-base font-semibold">{copy.back}</span>
        </Link>
    );

    let content: ReactNode;
    if (data.cancelling) content = <><Intro title={copy.cancelPending} text={copy.cancelPendingText} />{history}</>;
    else if (data.status === 'cancelled') content = <><Intro title={copy.cancelled} text={copy.cancelledText} />{toHouse}{history}</>;
    else if (data.cardMissing) content = <><Intro title={copy.single} text={copy.singleText} />{toHouse}</>;
    else if (data.status === 'pending' || data.status === 'failed') {
        const unpaid = data.status === 'failed';
        content = (
            <>
                <div role="status">
                    <Intro
                        title={unpaid ? copy.unpaid : waiting ? copy.waiting : copy.checking}
                        text={unpaid ? copy.unpaidText : waiting ? copy.waitingText : copy.checkingText}
                    />
                </div>
                {problem}
                {unpaid && <Primary disabled={busy} onClick={() => run({ action: 'card' })}>{busy ? copy.opening : copy.retry}</Primary>}
                {!unpaid && waiting && <Secondary disabled={busy} onClick={() => run({ action: 'card' })}>{busy ? copy.opening : copy.notPaid}</Secondary>}
            </>
        );
    } else if (mode === 'amount') {
        const cents = Math.round(parseAmount(amountText) * 100);
        content = (
            <form
                noValidate
                onSubmit={(event) => {
                    event.preventDefault();
                    if (!cents || cents > MONTHLY_MAX_CENTS) setError(copy.errors.amount);
                    else if (cents === data.amountCents) open('view');
                    else void run({ action: 'amount', amountCents: cents });
                }}
            >
                <Intro title={copy.changeTitle} text={data.nextChargeOn ? copy.changeText(date(data.nextChargeOn)) : ''} />
                <AmountPicker copy={isEn ? COPY.en : COPY.pt} isEn={isEn} value={amountText} onChange={(value) => { setAmountText(value); setError(null); }} inputRef={amountInput} />
                <div className="mt-8 space-y-3">
                    {problem}
                    <Primary type="submit" disabled={busy}>{busy ? copy.saving : copy.save}</Primary>
                    <Secondary disabled={busy} onClick={() => open('view')}>{copy.keepAmount}</Secondary>
                </div>
            </form>
        );
    } else if (mode === 'cancel') {
        content = (
            <>
                <Intro title={copy.cancelTitle} text={copy.cancelText} />
                {problem}
                <div className="space-y-3">
                    <Primary disabled={busy} onClick={() => run({ action: 'cancel' })}>{busy ? copy.cancelling : copy.confirmCancel}</Primary>
                    <Secondary disabled={busy} onClick={() => open('view')}>{copy.keep}</Secondary>
                </div>
            </>
        );
    } else {
        const late = data.status === 'past_due';
        const first = Boolean(firstPayment);
        content = (
            <>
                <Intro
                    title={late ? copy.failed : first ? copy.started : copy.title}
                    text={late ? copy.failedText : first ? copy.startedText(data.firstName, data.email) : copy.activeText(data.firstName)}
                />
                {notice && <p role="status" className="mb-6 rounded-2xl bg-brand-50 px-5 py-4 text-[17px] font-medium leading-snug">{notice}</p>}
                <p className="mb-5 flex flex-wrap items-baseline gap-x-3">
                    <span className="text-[3.25rem] font-semibold leading-none tracking-[-0.045em] tabular-nums">{money(data.amountCents)}</span>
                    <span className="text-xl text-muted">{data.testIntervalDays ? copy.perDays(data.testIntervalDays) : copy.perMonth}</span>
                </p>
                <dl className="border-b border-line">
                    {data.nextChargeOn && <Row label={copy.next}>{date(data.nextChargeOn)}</Row>}
                    {data.card?.suffix && (
                        <Row label={copy.card}>
                            {copy.cardEnding(data.card.brand ? data.card.brand[0].toUpperCase() + data.card.brand.slice(1).toLowerCase() : copy.card, data.card.suffix)}
                            {data.card.expires && <span className="block text-[15px] font-normal text-muted">{copy.cardExpires(data.card.expires)}</span>}
                        </Row>
                    )}
                </dl>
                <div className="mt-8 space-y-3">
                    {problem}
                    {late
                        ? <Primary disabled={busy} onClick={() => run({ action: 'card' })}>{busy ? copy.opening : copy.newCard(money(data.amountCents))}</Primary>
                        : <Secondary onClick={() => open('amount')}>{copy.change}</Secondary>}
                    <Secondary disabled={busy} onClick={() => open('cancel')}>{copy.cancel}</Secondary>
                </div>
                {history}
            </>
        );
    }

    const thanksCopy = isEn ? THANKS_COPY.en : THANKS_COPY.pt;
    return (
        <>
            <div ref={area} key={mode} tabIndex={-1} className={`${mode === 'view' ? '' : flow.enter} outline-none`}>{content}</div>
            <ThanksDialog
                isEn={isEn}
                open={thanks}
                state="paid"
                title={thanksCopy.paid.title(data.firstName)}
                text={thanksCopy.monthly.text}
                amount={money(data.amountCents)}
                per={data.testIntervalDays ? copy.perDays(data.testIntervalDays) : copy.perMonth}
                rows={[
                    ...(data.nextChargeOn ? [{ label: copy.next, value: date(data.nextChargeOn) }] : []),
                    { label: thanksCopy.receipt, value: data.email },
                    { label: thanksCopy.monthly.cancel, value: thanksCopy.monthly.cancelHow },
                ]}
                primary={{ label: thanksCopy.monthly.button, onClick: () => setThanks(false) }}
                onClose={() => setThanks(false)}
            />
        </>
    );
}

function AskLink({ copy, expired }: { copy: MonthlyCopy; expired: boolean }) {
    const [email, setEmail] = useState('');
    const [busy, setBusy] = useState(false);
    const [sent, setSent] = useState(false);
    const [error, setError] = useState<string | null>(null);

    if (sent) return <div role="status"><Intro title={copy.link.sent} text={copy.link.sentText(email.trim())} /></div>;

    const send = async () => {
        setBusy(true);
        setError(null);
        try {
            const res = await fetch('/api/donations/monthly/link', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email }),
            });
            if (res.ok) setSent(true);
            else setError(res.status === 400 ? copy.link.invalid : copy.errors.other);
        } catch {
            setError(copy.errors.other);
        }
        setBusy(false);
    };

    return (
        <form noValidate onSubmit={(event) => { event.preventDefault(); if (!busy) void send(); }}>
            <Intro title={copy.link.title} text={expired ? copy.link.expired : copy.link.text} />
            <label htmlFor="monthly-email" className="mb-2 block text-base font-semibold tracking-[-0.01em]">{copy.link.email}</label>
            <input id="monthly-email" type="email" inputMode="email" autoComplete="email" value={email} aria-invalid={Boolean(error)} aria-describedby={error ? 'monthly-email-error' : undefined} onChange={(event) => { setEmail(event.target.value); setError(null); }} className={flow.input} style={{ fontSize: '1.0625rem' }} />
            {error && <p id="monthly-email-error" role="alert" className="mt-2 text-[15px] font-medium text-red-700">{error}</p>}
            <div className="mt-6"><Primary type="submit" disabled={busy}>{busy ? copy.link.sending : copy.link.send}</Primary></div>
        </form>
    );
}
