'use client';

import { useSiteLocale } from '../../../contexts/LocaleContext';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import Image from 'next/image';
import { captureAnalyticsEvent } from '../../../lib/analytics';
import type { AppDonationAttribution } from '../../../lib/app-donation-attribution';
import { BANK_TRANSFER_SITE_CONTENT_KEY, normalizeBankTransferDetails, type BankTransferDetails } from '../../../lib/bank-transfer-details';
import { formatPostalCode } from '../../../lib/country-utils';
import { fiscalBillingMissingFields, type FiscalBillingField } from '../../../lib/fiscal-billing';
import { supabaseBrowser } from '../../../lib/supabase-browser';
import AmountPicker from '../page/AmountPicker';
import { COPY, formatAmount } from '../page/content';
import { formatMoney, parseAmount, PRESETS, toEuros, type Currency } from '../page/money';
import { ProofError, registerTransfer, startCheckout, startMonthlyDonation, uploadProof } from './api';
import { FLOW_COPY, methodsFor, type MethodId } from './copy';
import { AddressStep, PersonStep } from './DetailsSteps';
import { FrequencyChoice } from './FrequencyChoice';
import { MonthlyConfirm, PaymentStep } from './PaymentStep';
import { ProofStep, TransferStep } from './TransferSteps';
import { ThanksScene } from '../thanks/ThanksDialog';
import thanks from '../thanks/thanks.module.css';
import { MONTHLY_VISIBLE, type DetailField, type Frequency, type StepName } from './types';
import { useDonationUnit } from './useDonationUnit';
import { rememberDetails, rememberDonation, rememberMonthlyCheckout, useDonorDetails } from './useDonorDetails';
import styles from './flow.module.css';

const ORDER: StepName[] = ['amount', 'person', 'address', 'payment', 'transfer', 'proof', 'done'];
const PERSON_FIELDS: FiscalBillingField[] = ['name', 'email'];
const ADDRESS_FIELDS: FiscalBillingField[] = ['country', 'postalCode', 'city', 'address', 'nif'];

/**
 * Donativo, uma pergunta de cada vez, a começar pelo valor. Uma ligação com o
 * valor (por exemplo, da app) salta esse passo; quem tem a conta completa vai do
 * valor direto ao pagamento.
 */
export default function DonationFlow({
    isEn,
    isOpen,
    onClose,
    initialAmount,
    initialFrequency = 'once',
    appAttribution,
}: {
    isEn: boolean;
    isOpen: boolean;
    onClose: () => void;
    initialAmount: number | null;
    /** Escolhida na página ou na ligação; a pessoa pode sempre mudar no 1.º passo. */
    initialFrequency?: Frequency;
    appAttribution: AppDonationAttribution | null;
}) {
    const spanish = useSiteLocale().locale === 'es';
    const copy = spanish ? FLOW_COPY.es : isEn ? FLOW_COPY.en : FLOW_COPY.pt;
    const locale = isEn ? 'en' : 'pt';
    const formId = useId();
    const dialog = useRef<HTMLDialogElement>(null);
    const scroller = useRef<HTMLDivElement>(null);
    const heading = useRef<HTMLHeadingElement>(null);
    const amountInput = useRef<HTMLInputElement>(null);

    const { details, complete, update } = useDonorDetails(isEn);
    const [step, setStep] = useState<StepName>('amount');
    const [backwards, setBackwards] = useState(false);
    /** O número escrito e a moeda dele: nunca passa de uma moeda para outra sozinho. */
    const [entry, setEntry] = useState<{ text: string; currency: Currency }>({ text: '', currency: 'EUR' });
    const [frequency, setFrequency] = useState<Frequency>('once');
    const [chosenMethod, setChosenMethod] = useState<MethodId | null>(null);
    const [applePay, setApplePay] = useState(false);
    const [bank, setBank] = useState<BankTransferDetails | null>(null);
    const [proof, setProof] = useState<{ path: string; name: string } | null>(null);
    const [uploading, setUploading] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [invalid, setInvalid] = useState<FiscalBillingField[]>([]);

    const { unit, local, setChoice } = useDonationUnit();
    const inEuros = unit.currency === 'EUR';
    const amountText = entry.currency === unit.currency ? entry.text : '';
    const chosen = parseAmount(amountText);
    /** Sempre em euros: é o que se cobra, regista e fatura. */
    const amount = toEuros(chosen, unit);
    const monthly = frequency === 'monthly';
    const methods = monthly ? { main: ['reduniq_card' as const], more: [], usual: 'reduniq_card' as const } : methodsFor(details.country, applePay);
    const method = monthly ? 'reduniq_card' : chosenMethod ?? methods.usual;
    const amountLabel = `${formatAmount(amount, isEn)}${monthly ? ` ${copy.perMonth}` : ''}`;

    // Abrir: começa no primeiro passo que ainda falta.
    useEffect(() => {
        if (!isOpen) return;
        if (initialAmount) {
            // As ligações trazem euros.
            setChoice('euros');
            setEntry({ text: String(initialAmount), currency: 'EUR' });
        }
        setFrequency(MONTHLY_VISIBLE ? initialFrequency : 'once');
        setBackwards(false);
        setError(null);
        setInvalid([]);
        setBusy(false);
        setApplePay('ApplePaySession' in window);
        setStep(!initialAmount || MONTHLY_VISIBLE ? 'amount' : complete ? 'payment' : 'person');
        captureAnalyticsEvent('donation_modal_opened', { locale, frequency: MONTHLY_VISIBLE ? initialFrequency : 'once' });
        // Só quando abre: os dados que chegam depois não podem mudar o passo.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen]);

    useEffect(() => {
        const element = dialog.current;
        if (!element) return;
        if (!isOpen) {
            element.close();
            return;
        }
        element.showModal();
        const { body } = document;
        const overflow = body.style.overflow;
        body.style.overflow = 'hidden';
        return () => { body.style.overflow = overflow; };
    }, [isOpen]);

    useEffect(() => {
        if (!isOpen) return;
        captureAnalyticsEvent('donation_step_viewed', { step: ORDER.indexOf(step) + 1, step_name: step, flow: 'v2', locale });
        scroller.current?.scrollTo({ top: 0 });
        heading.current?.focus({ preventScroll: true });
    }, [isOpen, locale, step]);

    // Voltar atrás a partir da Reduniq pode repor a página tal como estava.
    useEffect(() => {
        const restore = (event: PageTransitionEvent) => { if (event.persisted) setBusy(false); };
        window.addEventListener('pageshow', restore);
        return () => window.removeEventListener('pageshow', restore);
    }, []);

    useEffect(() => {
        if (step !== 'transfer' || bank) return;
        supabaseBrowser
            .from('site_content')
            .select('content')
            .eq('key', BANK_TRANSFER_SITE_CONTENT_KEY)
            .maybeSingle()
            .then(({ data }) => {
                // Nunca mostrar o IBAN de exemplo: ou vem o verdadeiro, ou vem o erro.
                if (data?.content) setBank(normalizeBankTransferDetails(data.content));
                else setError(copy.errors.transfer);
            });
    }, [bank, copy, step]);

    const go = (next: StepName) => {
        setBackwards(ORDER.indexOf(next) < ORDER.indexOf(step));
        setError(null);
        setInvalid([]);
        setStep(next);
    };

    const chooseAmount = (text: string) => {
        // Fixa a moeda: se o câmbio chegar a meio, o número já escrito não muda de valor.
        setChoice(inEuros ? 'euros' : 'local');
        setEntry({ text, currency: unit.currency });
        setError(null);
    };

    const change = (field: DetailField, value: string) => {
        setInvalid((current) => current.filter((name) => name !== field));
        if (field === 'country') {
            setChosenMethod(null);
            update({ country: value, postalCode: formatPostalCode(details.postalCode, value) });
            return;
        }
        update({ [field]: field === 'postalCode' ? formatPostalCode(value, details.country) : value });
    };

    /** Devolve `true` se os campos deste ecrã estiverem certos; senão leva ao primeiro errado. */
    const check = (fields: FiscalBillingField[]) => {
        const missing = fiscalBillingMissingFields(details);
        const wrong = fields.filter((field) => missing.includes(field));
        setInvalid(wrong);
        if (wrong.length) document.getElementById(`${formId}-${wrong[0]}`)?.focus();
        return wrong.length === 0;
    };

    const pay = async () => {
        if (!complete) {
            go(PERSON_FIELDS.some((field) => fiscalBillingMissingFields(details).includes(field)) ? 'person' : 'address');
            return;
        }
        if (method === 'bank_transfer') {
            go('transfer');
            return;
        }
        setBusy(true);
        setError(null);
        rememberDetails(details);
        rememberDonation(amount, details);
        if (monthly) rememberMonthlyCheckout();
        try {
            const donation = { amount, details, locale, appAttribution } as const;
            window.location.href = monthly ? await startMonthlyDonation(donation) : await startCheckout(donation, method);
        } catch (problem) {
            setError((problem instanceof Error && problem.message) || copy.errors.checkout);
            setBusy(false);
        }
    };

    const finishTransfer = async () => {
        if (!proof) {
            setError(copy.proof.missing);
            return;
        }
        setBusy(true);
        setError(null);
        try {
            await registerTransfer({ amount, details, locale, appAttribution }, proof.path);
            setProof(null);
            go('done');
        } catch (problem) {
            setError((problem instanceof Error && problem.message) || copy.errors.transfer);
        } finally {
            setBusy(false);
        }
    };

    const chooseProof = async (file: File) => {
        setUploading(true);
        setError(null);
        try {
            setProof({ path: await uploadProof(file), name: file.name });
        } catch (problem) {
            setError(copy.errors.proof[problem instanceof ProofError ? problem.problem : 'failed']);
        } finally {
            setUploading(false);
        }
    };

    const submit = () => {
        if (busy || uploading) return;
        if (step === 'amount') {
            if (amount) go(complete ? 'payment' : 'person');
            else {
                setError(copy.amount.missing);
                amountInput.current?.focus();
            }
        } else if (step === 'person') {
            if (check(PERSON_FIELDS)) go('address');
        } else if (step === 'address') {
            if (check(ADDRESS_FIELDS)) go('payment');
        } else if (step === 'payment') void pay();
        else if (step === 'transfer') go('proof');
        else if (step === 'proof') void finishTransfer();
        else onClose();
    };

    const previous: Partial<Record<StepName, StepName>> = {
        person: 'amount',
        address: 'person',
        payment: 'address',
        transfer: 'payment',
        proof: 'transfer',
    };

    const screens: Record<StepName, { title: string; text: string; button: string; body: ReactNode }> = {
        amount: {
            ...copy.amount,
            button: monthly && amount ? copy.amount.nextMonthly(formatMoney(chosen, unit.currency, isEn)) : copy.next,
            body: (
                <>
                    {MONTHLY_VISIBLE && (
                        <FrequencyChoice
                            copy={copy}
                            name={`${formId}-frequency`}
                            value={frequency}
                            onChange={setFrequency}
                        />
                    )}
                    <AmountPicker copy={spanish ? COPY.es : isEn ? COPY.en : COPY.pt} isEn={isEn} value={amountText} onChange={chooseAmount} inputRef={amountInput} presets={PRESETS[unit.currency][frequency]} unit={unit} />
                    {local && (
                        <div className="-mb-3 text-center">
                            <button type="button" onClick={() => { setChoice(inEuros ? 'local' : 'euros'); setError(null); }} className={styles.link}>
                                <span className="text-[15px] font-semibold">{(spanish ? COPY.es : isEn ? COPY.en : COPY.pt).give.use[inEuros ? local.currency : 'EUR']}</span>
                            </button>
                        </div>
                    )}
                </>
            ),
        },
        person: {
            ...copy.person,
            button: copy.next,
            body: <PersonStep copy={copy} formId={formId} details={details} invalid={invalid} onChange={change} />,
        },
        address: {
            ...copy.address,
            button: copy.next,
            body: (
                <AddressStep
                    copy={copy}
                    isEn={isEn}
                    formId={formId}
                    details={details}
                    invalid={invalid}
                    onChange={change}
                    onTaxId={(taxIdRequested) => {
                        update({ taxIdRequested });
                        setInvalid((current) => current.filter((field) => field !== 'nif'));
                    }}
                />
            ),
        },
        payment: {
            title: monthly ? copy.payment.monthlyTitle : copy.payment.title,
            text: monthly ? '' : copy.payment.methods[method][2],
            button: busy ? copy.payment.opening : `${copy.payment.donate} ${amountLabel}`,
            body: monthly ? (
                <MonthlyConfirm
                    copy={copy}
                    isEn={isEn}
                    amount={formatAmount(amount, isEn)}
                    note={inEuros ? null : `${(spanish ? COPY.es : isEn ? COPY.en : COPY.pt).give.about} ${formatMoney(chosen, unit.currency, isEn)}`}
                    details={details}
                    onEditAmount={() => go('amount')}
                    onEditDetails={() => go('person')}
                />
            ) : (
                <PaymentStep
                    copy={copy}
                    formId={formId}
                    methods={methods}
                    method={method}
                    details={details}
                    onMethod={(next) => { setChosenMethod(next); setError(null); }}
                    onEditDetails={() => go('person')}
                />
            ),
        },
        transfer: {
            ...copy.transfer,
            button: copy.transfer.next,
            body: <TransferStep copy={copy} amountLabel={amountLabel} amount={amount} bank={bank} />,
        },
        proof: {
            ...copy.proof,
            button: copy.proof.submit,
            body: <ProofStep copy={copy} proofName={proof?.name ?? null} uploading={uploading} onFile={chooseProof} />,
        },
        done: {
            title: copy.done.title,
            text: `${copy.done.text} ${details.email}.`,
            button: copy.done.close,
            body: (
                <div className={thanks.night}>
                    <ThanksScene state="pending" />
                </div>
            ),
        },
    };
    const screen = screens[step];
    const before = previous[step];
    const progress = Math.min(1, (ORDER.indexOf(step) + 1) / 4);

    return (
        <dialog
            ref={dialog}
            aria-label={copy.dialog}
            className={`${styles.dialog} home-page text-ink`}
            onClose={onClose}
            onCancel={(event) => { if (busy) event.preventDefault(); }}
            onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}
        >
            <div className={styles.sheet}>
                <div className="flex shrink-0 items-center gap-3 px-3 pt-3 sm:px-5 sm:pt-5">
                    <button type="button" aria-label={copy.back} disabled={!before || busy} onClick={() => before && go(before)} className={`${styles.round} disabled:invisible`}>
                        <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M15 5l-7 7 7 7" /></svg>
                    </button>
                    <div className="h-1 flex-1 overflow-hidden rounded-full bg-ink/10" aria-hidden>
                        <div className="h-full origin-left rounded-full bg-brand transition-transform duration-500 ease-out" style={{ transform: `scaleX(${progress})` }} />
                    </div>
                    <button type="button" aria-label={copy.close} disabled={busy} onClick={onClose} className={styles.round}>
                        <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><path d="M6 6l12 12M18 6L6 18" /></svg>
                    </button>
                </div>

                <div ref={scroller} className={`flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain px-5 pt-5 sm:px-10 sm:pt-6 ${step === 'amount' ? 'pb-5' : 'pb-8'}`}>
                    {/* O que está em causa, sempre à vista: a casa e o valor. */}
                    {step !== 'amount' && step !== 'done' && !(monthly && step === 'payment') && (
                        <div className="mb-7 flex shrink-0 items-center gap-4">
                            <div className="relative h-14 w-[4.75rem] shrink-0 overflow-hidden rounded-xl bg-paper">
                                <Image src="/images/donations/casa-atual-3465.webp" alt="" fill sizes="76px" className="object-cover" />
                            </div>
                            <div className="min-w-0 flex-1">
                                <p className="truncate text-[15px] text-muted">{copy.house}</p>
                                <p className="text-lg font-semibold leading-snug tracking-[-0.02em] tabular-nums">
                                    {inEuros ? amountLabel : <>{formatMoney(chosen, unit.currency, isEn)} <span className="whitespace-nowrap text-[15px] font-normal tracking-normal text-muted">({amountLabel})</span></>}
                                </p>
                            </div>
                            {step !== 'proof' && (
                                <button type="button" disabled={busy} onClick={() => go('amount')} className={styles.link}>
                                    <span className="text-base font-semibold">{copy.change}</span>
                                </button>
                            )}
                        </div>
                    )}

                    <div key={step} className={`flex grow shrink-0 flex-col ${backwards ? styles.enterBack : styles.enter}`}>
                        <h2 ref={heading} tabIndex={-1} className="text-[2rem] font-semibold leading-[1.1] tracking-[-0.035em] text-balance outline-none">{screen.title}</h2>
                        {screen.text && <p className={`mt-3 text-[17px] leading-relaxed text-muted text-pretty ${step === 'amount' ? styles.amountText : ''}`}>{screen.text}</p>}
                        <form id={formId} noValidate onSubmit={(event) => { event.preventDefault(); submit(); }} className={step === 'amount' ? 'mt-auto pt-5' : 'mt-7'}>
                            {screen.body}
                        </form>
                    </div>
                </div>

                <div className={styles.footer}>
                    {error && <p role="alert" className="mb-3 text-[15px] font-medium leading-snug text-red-700">{error}</p>}
                    <button type="submit" form={formId} disabled={busy || uploading || (step === 'transfer' && !bank)} className={styles.primary}>
                        <span className="text-lg font-semibold tracking-[-0.015em] tabular-nums">{screen.button}</span>
                    </button>
                    {monthly && step === 'payment' && <p className="mt-3 text-center text-[15px] leading-snug text-muted text-balance">{copy.payment.secure}</p>}
                </div>
            </div>
        </dialog>
    );
}
