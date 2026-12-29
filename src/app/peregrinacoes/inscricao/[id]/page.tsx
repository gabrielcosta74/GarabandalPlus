"use client";

import { useSiteLocale } from '../../../../contexts/LocaleContext';
import { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { useParams, useRouter } from 'next/navigation';
import VIPLayout from '../../../../components/member/VIPLayout';
import { supabaseBrowser } from '../../../../lib/supabase-browser';
import { AlertCircle, ArrowLeft, CheckCircle2, Clock, Loader2, Mail, UserRound } from 'lucide-react';
import { differenceInCalendarDays, format } from 'date-fns';
import { enUS, pt } from 'date-fns/locale';
import BookingOnboardingModal from '../../../../components/booking/BookingOnboardingModal';
import BankTransferModal from '../../../../components/booking/BankTransferModal';
import BillingDetailsModal from '../../../../components/booking/BillingDetailsModal';
import {
    hasCompleteFiscalBilling,
    type FiscalBillingDetails,
} from '../../../../lib/fiscal-billing';
import PaymentConfirmationModal, {
    resolvePaymentConfirmationInvoiceState,
    type PaymentConfirmationFiscalDocument,
} from '../../../../components/booking/PaymentConfirmationModal';
import CustomPaymentAmount, { buildPaymentPreview } from '../../../../components/booking/CustomPaymentAmount';
import DietaryPanel from '../../../../components/booking/DietaryPanel';
import { getDietaryInfo } from '../../../../lib/pilgrimage-dietary';
import { AutopayChoice, AutopayStatus, type Autopay } from '../../../../components/booking/Autopay';
import { resolvePaymentMethod } from '../../../../lib/payment-method';
import BookingTabs, { type BookingTabId } from '../../../../components/booking/BookingTabs';
import TripInfoPanel, {
    tripMeeting,
    tripPhoto,
    type TripItineraryItem,
    type TripPilgrimage,
} from '../../../../components/booking/TripInfoPanel';
import { UNIFIED_ONLINE_PAYMENT_OPTIONS } from '../../../../lib/payment-options';
import {
    BANK_TRANSFER_SITE_CONTENT_KEY,
    DEFAULT_BANK_TRANSFER_DETAILS,
    normalizeBankTransferDetails,
} from '../../../../lib/bank-transfer-details';
import { calculatePilgrimageReduniqCharge } from '../../../../lib/pilgrimage-reduniq-fees';
import { useLocale } from '../../../../contexts/LocaleContext';
import { useCurrency } from '../../../../components/providers/CurrencyProvider';
import PaymentCurrencyDisplay from '../../../../components/pilgrimage/PaymentCurrencyDisplay';
import {
    getInstallmentPaymentState,
    resolveOutstandingInstallment,
} from '../../../../lib/pilgrimage-payment-selection';
import { getRegistrationFeeDueDate } from '../../../../lib/pilgrimage-payment-deadlines';
import { parseCivilDate } from '../../../../lib/utils';
import { bookingInstallments } from '../../../../lib/booking-autopay-plan';
import { multibancoReference } from '../../../../lib/multibanco-reference';
import PaymentPanel, { SAVED_CARD, TRANSFER } from '../../../../components/booking/PaymentPanel';
import PaymentOverview, { type PlanStep } from '../../../../components/booking/PaymentOverview';
import PilgrimPassPanel, { type PassesProps, type PilgrimPass } from '../../../../components/booking/PilgrimPassPanel';
import s from '../../../../components/booking/booking.module.css';

const PAID_COVER = <div className="fixed inset-0 z-[9999] bg-white" />;
/** Só se carrega no dia em que fica tudo pago; até abrir, tapa a página de branco. */
const PaidCelebration = dynamic(() => import('../../../../components/booking/PaidCelebration'), {
    ssr: false,
    loading: () => PAID_COVER,
});

/* -------------------------------------------------------------------------- */
/*                                    Types                                   */
/* -------------------------------------------------------------------------- */

type Booking = {
    id: string;
    total_amount: number;
    paid_amount: number;
    status: string;
    created_at: string;
    notes: string;
    pilgrims: any[];
    pilgrimage: {
        title: string;
        start_date: string;
        end_date: string;
        cover_image: string;
        deposit_value: number;
        base_price?: number;
        pricing_config?: any;
    } & TripPilgrimage;
    payments: BookingPayment[];
    payment_plan?: { date: string; amount: number }[];
    itinerary?: TripItineraryItem[];
    billing_profile?: FiscalBillingDetails | null;
    /** Só existe quando o servidor permite prestações automáticas nesta inscrição. */
    autopay?: Autopay | null;
};

type BookingPayment = {
    id: string;
    amount: number;
    processing_fee_amount?: number | null;
    charged_amount?: number | null;
    status: string;
    method: string;
    external_reference?: string | null;
    factpt_document?: PaymentConfirmationFiscalDocument;
    [key: string]: unknown;
};

type PaymentOption = {
    id: string;
    label: string;
    description: string;
    provider: 'reduniq';
    iconSrc?: string;
    iconAlt?: string;
};

const paymentOptions: PaymentOption[] = UNIFIED_ONLINE_PAYMENT_OPTIONS
    .filter((option) => option.provider === 'reduniq')
    .map((option) => ({
        id: option.id,
        label: option.label,
        description: option.description,
        provider: 'reduniq',
        iconSrc: option.iconSrc,
        iconAlt: option.iconAlt,
    }));
paymentOptions.push({ id: 'reduniq_apple_pay', label: 'Apple Pay', description: 'Apple Pay', provider: 'reduniq' });

/** A ordem de cada país. O primeiro já vem escolhido; o Apple Pay só aparece onde funciona. */
const METHOD_ORDER: Record<string, string[]> = {
    PT: ['reduniq_mbway', 'reduniq_card', 'reduniq_apple_pay', 'reduniq_multibanco', 'reduniq_pix'],
    BR: ['reduniq_pix', 'reduniq_card', 'reduniq_apple_pay', 'reduniq_mbway', 'reduniq_multibanco'],
};
const CARD_THEN_PIX = ['reduniq_card', 'reduniq_pix'];
const METHODS_ELSEWHERE = ['reduniq_card', 'reduniq_apple_pay', 'reduniq_pix', 'reduniq_mbway', 'reduniq_multibanco'];

const findConfirmedPayment = (
    booking: Booking | null,
    orderReference: string | null,
): BookingPayment | null => {
    const payments = booking?.payments || [];
    if (orderReference) {
        const exact = payments.find(
            (payment) => payment.external_reference === orderReference,
        );
        if (exact) return exact;
    }

    return payments.find(
        (payment) =>
            String(payment.method || '').startsWith('reduniq')
            && ['verified', 'succeeded', 'paid'].includes(
                String(payment.status || '').toLowerCase(),
            ),
    ) || null;
};

const getBookingApiUrl = (bookingId: string, provider: string): string => {
    const token = resolveBookingViewToken(provider, bookingId);

    return token
        ? `/api/booking/${bookingId}?token=${encodeURIComponent(token)}`
        : `/api/booking/${bookingId}`;
};

/**
 * Quem abre a inscrição pela ligação privada, sem sessão, volta da Reduniq sem essa
 * ligação no endereço. Fica guardada neste separador, e nunca é enviada à Reduniq.
 */
const resolveBookingViewToken = (provider: string, bookingId: string): string | null => {
    const urlParams = new URLSearchParams(window.location.search);
    const directViewToken = urlParams.get('viewToken');
    const tokenValues = urlParams.getAll('token');
    const legacyToken = provider === 'reduniq'
        ? (tokenValues.length > 1 ? tokenValues[0] : null)
        : (tokenValues[0] || null);
    const token = directViewToken || legacyToken;
    const key = `inscricao-ligacao:${bookingId}`;
    try {
        if (token) window.sessionStorage.setItem(key, token);
        else if (provider === 'reduniq') return window.sessionStorage.getItem(key);
    } catch { /* Sem armazenamento, fica como antes. */ }

    return token;
};

/* -------------------------------------------------------------------------- */
/*                                  Component                                 */
/* -------------------------------------------------------------------------- */

export default function BookingDashboardPage() {
    const isSpanishUI = useSiteLocale().locale === 'es';
    const params = useParams();
    const router = useRouter();
    const { locale } = useLocale();
    const { formatEUR } = useCurrency();
    const id = params.id as string;
    const isEn = locale === 'en';
    const dateLocale = isEn ? enUS : pt;
    const loginPath = isEn ? '/en/login' : '/login';
    const homePath = isEn ? '/en' : '/';
    const registrationsPath = isEn ? '/en/my-registrations' : '/peregrinacoes/minhas-inscricoes';

    const [processing, setProcessing] = useState(false);
    const searchParams = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
    const isSuccess = searchParams?.get('success') === 'true';
    const providerParam = (searchParams?.get('provider') || '').toLowerCase();
    const orderRefParam = searchParams?.get('orderRef') || null;
    const reduniqTokenParam = searchParams?.getAll('token')?.at(-1) || null;
    const statusParam = (searchParams?.get('status') || '').toLowerCase();
    const canceledParam = (searchParams?.get('canceled') || '').toLowerCase();
    const sessionId = searchParams?.get('session_id');
    const [selectedPaymentId, setSelectedPaymentId] = useState(paymentOptions[0].id);
    /** O método em que a pessoa tocou. Até lá vale o sugerido. */
    const [pickedMethod, setPickedMethod] = useState<string | null>(null);
    const [applePay, setApplePay] = useState(false);
    const [wantsAutopay, setWantsAutopay] = useState(false);
    const [paidWithCard, setPaidWithCard] = useState(false);
    const [payingNow, setPayingNow] = useState(false);
    useEffect(() => { setApplePay('ApplePaySession' in window); }, []);
    // «Pagar já» abre o pagamento por baixo do cartão guardado: leva a pessoa até lá.
    useEffect(() => {
        if (!payingNow) return;
        const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        document.getElementById('pay-title')?.scrollIntoView({ block: 'start', behavior: still ? 'auto' : 'smooth' });
    }, [payingNow]);
    const [reduniqConfirming, setReduniqConfirming] = useState(false);
    const [reduniqHandledKey, setReduniqHandledKey] = useState<string | null>(null);
    const [showPaymentConfirmation, setShowPaymentConfirmation] = useState(false);
    const [confirmedPayment, setConfirmedPayment] = useState<BookingPayment | null>(null);
    const REDUNIQ_CONFIRM_MAX_ATTEMPTS = 8;
    const REDUNIQ_CONFIRM_RETRY_MS = 2500;
    const [reduniqFeedback, setReduniqFeedback] = useState<{
        kind: 'success' | 'info' | 'error';
        title: string;
        message: string;
    } | null>(null);

    useEffect(() => {
        const verifyPayment = async () => {
            if (providerParam === 'reduniq') return;
            if (isSuccess && sessionId) {
                setProcessing(true); // Show spinner or loading state
                try {
                    // Call backend to force sync with Stripe (in case webhook failed)
                    await fetch(`/api/pilgrimages/verify-payment?session_id=${sessionId}`);

                    // Allow DB to propagate (minor delay often helps)
                    await new Promise(r => setTimeout(r, 1000));

                    // Reload page logic or re-fetch
                    window.location.href = window.location.pathname; // Clean URL? Or just fetchBooking.
                    // Actually, let's just re-fetch in the existing effect by toggling a trigger?
                    // Better: hard reload to clean URL params and show fresh state
                    router.replace(window.location.pathname);
                } catch (e) {
                    console.error("Verification failed", e);
                } finally {
                    setProcessing(false);
                }
            }
        };

        verifyPayment();
    }, [isSuccess, sessionId, router, providerParam]);

    useEffect(() => {
        if (providerParam !== 'reduniq') return;

        const key = `${orderRefParam || ''}|${reduniqTokenParam || ''}|${statusParam || ''}|${canceledParam || ''}`;
        if (!key || reduniqHandledKey === key) return;
        setReduniqHandledKey(key);

        const hasFailureHint = statusParam === 'failed' || statusParam === 'error' || statusParam === 'canceled' || canceledParam === 'true';

        if (!orderRefParam && !reduniqTokenParam) {
            if (hasFailureHint) {
                setReduniqFeedback({
                    kind: 'error',
                    title: isEn ? 'Payment not completed' : 'Pagamento não concluído',
                    message: isEn ? 'The pilgrimage payment was canceled or refused.' : 'O pagamento da peregrinação foi cancelado ou recusado.',
                });
            }
            return;
        }

        const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

        const confirmPayment = async () => {
            setReduniqConfirming(true);
            setProcessing(true);
            try {
                let finalStatus = '';
                let finalMessage = '';
                let gotTerminalStatus = false;

                for (let attempt = 1; attempt <= REDUNIQ_CONFIRM_MAX_ATTEMPTS; attempt++) {
                    const res = await fetch('/api/reduniq/confirm', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            ...(orderRefParam ? { orderRef: orderRefParam } : {}),
                            ...(reduniqTokenParam ? { token: reduniqTokenParam } : {}),
                        }),
                    });
                    const data = await res.json().catch(() => ({}));
                    if (!res.ok || !data?.success) {
                        throw new Error(data?.message || (isEn ? 'Failed to confirm Reduniq payment.' : 'Falha ao confirmar pagamento Reduniq.'));
                    }

                    const txStatus = String(data?.transactionStatus || '');
                    finalStatus = txStatus;
                    finalMessage = String(data?.resultMessage || '');

                    if (txStatus === '4') {
                        if (data?.updated !== true) {
                            throw new Error(
                                isEn
                                    ? 'Reduniq confirmed the payment, but the booking has not been updated yet. Do not pay again; contact support.'
                                    : 'A Reduniq confirmou o pagamento, mas a reserva ainda não foi atualizada. Não pagues novamente; contacta o suporte.',
                            );
                        }
                        gotTerminalStatus = true;
                        setReduniqFeedback({
                            kind: 'success',
                            title: isEn ? 'Payment confirmed' : 'Pagamento confirmado',
                            message: isEn ? 'We received your payment. The booking has been updated.' : 'Recebemos o teu pagamento. A reserva foi atualizada.',
                        });
                        setShowPaymentConfirmation(true);
                        const refreshedBooking = await fetchBooking(true);
                        setConfirmedPayment(findConfirmedPayment(refreshedBooking, orderRefParam));
                        break;
                    }

                    if (txStatus === '3') {
                        gotTerminalStatus = true;
                        setReduniqFeedback({
                            kind: 'error',
                            title: isEn ? 'Payment not completed' : 'Pagamento não concluído',
                            message: finalMessage || (isEn ? 'The transaction ended with an error or was canceled.' : 'A transação terminou com erro ou foi cancelada.'),
                        });
                        break;
                    }

                    // Uma referência Multibanco paga-se mais tarde: não vale a pena ficar à espera.
                    const reference = txStatus === '2' ? multibancoReference(data?.extraData) : null;
                    if (reference) {
                        gotTerminalStatus = true;
                        const until = reference.until ? format(parseCivilDate(reference.until), isEn ? 'd MMMM' : "d 'de' MMMM", { locale: dateLocale }) : null;
                        setReduniqFeedback({
                            kind: 'info',
                            title: isEn ? 'Now pay this Multibanco reference' : 'Falta pagares esta referência Multibanco',
                            message: [
                                `${isEn ? 'Entity' : 'Entidade'} ${reference.entity} · ${isEn ? 'Reference' : 'Referência'} ${reference.reference}${reference.amount === null ? '' : ` · ${formatEUR(reference.amount)}`}.`,
                                until && (isEn ? `Pay by ${until}.` : `Paga até ${until}.`),
                                isEn ? 'Your registration updates by itself afterwards.' : 'Depois, a tua inscrição atualiza-se sozinha.',
                            ].filter(Boolean).join(' '),
                        });
                        break;
                    }

                    if (attempt < REDUNIQ_CONFIRM_MAX_ATTEMPTS) {
                        await delay(REDUNIQ_CONFIRM_RETRY_MS);
                    }
                }

                if (!gotTerminalStatus) {
                    if (hasFailureHint && finalStatus !== '4') {
                        setReduniqFeedback({
                            kind: 'error',
                            title: isEn ? 'Payment not completed' : 'Pagamento não concluído',
                            message: finalMessage || (isEn ? 'The transaction ended with an error or was canceled.' : 'A transação terminou com erro ou foi cancelada.'),
                        });
                    } else {
                        setReduniqFeedback({
                            kind: 'info',
                            title: isEn ? 'Payment processing' : 'Pagamento em processamento',
                            message: isEn ? 'We are still waiting for the confirmation. If you have already paid, do not pay again: this page updates by itself.' : 'Ainda estamos à espera da confirmação. Se já pagaste, não pagues outra vez: esta página atualiza-se sozinha.',
                        });
                    }
                }
            } catch (err: any) {
                setReduniqFeedback({
                    kind: 'error',
                    title: isEn ? 'Confirmation failed' : 'Falha na confirmação',
                    message: err?.message || (isEn ? 'Could not confirm the Reduniq payment status.' : 'Não foi possível confirmar o estado do pagamento Reduniq.'),
                });
            } finally {
                setReduniqConfirming(false);
                setProcessing(false);
            }
        };

        confirmPayment();
    }, [providerParam, orderRefParam, reduniqTokenParam, statusParam, canceledParam, reduniqHandledKey]);

    const [booking, setBooking] = useState<Booking | null>(null);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [passes, setPasses] = useState<PilgrimPass[]>([]);
    const [passesLoading, setPassesLoading] = useState(false);
    const [passesMessage, setPassesMessage] = useState<string | null>(null);
    const [activePassIndex, setActivePassIndex] = useState(0);
    const [uploading, setUploading] = useState(false);
    const [showPilgrims, setShowPilgrims] = useState(false);
    const [authError, setAuthError] = useState(false);

    const [uploadSuccess, setUploadSuccess] = useState(false);

    // Onboarding State
    const [showOnboarding, setShowOnboarding] = useState(false);
    const [tutorialRequested, setTutorialRequested] = useState(false);
    const [tutorialIsNewAccount, setTutorialIsNewAccount] = useState(false);
    const [showBankModal, setShowBankModal] = useState(false); // New State for Bank Modal
    const [bankTransferDetails, setBankTransferDetails] = useState(DEFAULT_BANK_TRANSFER_DETAILS);
    const [customAmount, setCustomAmount] = useState<number | null>(null);
    const [showMobilePaySheet, setShowMobilePaySheet] = useState(false);

    // Invoice details. The fiscal document requires a complete billing address,
    // so payment is gated on it. Anything the user fixes here is sent with the
    // request and persisted server-side, replacing what registration stored.
    const [billingOverride, setBillingOverride] = useState<FiscalBillingDetails | null>(null);
    const [billingSavedNotice, setBillingSavedNotice] = useState<string | null>(null);
    const [showBilling, setShowBilling] = useState(false);
    const [billingNotice, setBillingNotice] = useState<string | null>(null);
    const [pendingBillingAction, setPendingBillingAction] = useState<
        { kind: 'checkout'; paymentId?: string } | { kind: 'upload' } | null
    >(null);

    // --- Tabs: payments (default) | trip logistics ---
    // The tab lives in the URL so a refresh keeps it and the browser back button
    // returns to the previous tab instead of leaving the page. It is read after
    // mount to keep the server and client render identical.
    const [activeTab, setActiveTab] = useState<BookingTabId>('payments');

    useEffect(() => {
        const syncTabFromUrl = () => {
            const tab = new URLSearchParams(window.location.search).get('tab');
            setActiveTab(tab === 'alergias' ? 'dietary' : tab === 'viagem' ? 'trip' : 'payments');
        };

        syncTabFromUrl();
        window.addEventListener('popstate', syncTabFromUrl);
        return () => window.removeEventListener('popstate', syncTabFromUrl);
    }, []);

    const handleTabChange = (tab: BookingTabId) => {
        if (tab === activeTab) return;
        setActiveTab(tab);

        // Rewrite only the `tab` param — viewToken/token/provider must survive.
        const params = new URLSearchParams(window.location.search);
        if (tab === 'dietary') {
            params.set('tab', 'alergias');
        } else if (tab === 'trip') {
            params.set('tab', 'viagem');
        } else {
            params.delete('tab');
        }
        const query = params.toString();
        window.history.pushState({}, '', `${window.location.pathname}${query ? `?${query}` : ''}`);
        window.scrollTo({ top: 0 });
    };

    useEffect(() => {
        const params = new URLSearchParams(window.location.search);
        const firstTimeAccount = params.get('first_time') === 'true';
        const paymentTutorial = params.get('payment_tutorial') === 'true';
        setTutorialIsNewAccount(firstTimeAccount);
        setTutorialRequested(firstTimeAccount || paymentTutorial);
    }, []);

    // -- Derived State (Moved to Top) --
    // Calculate the total deposit ignoring 100% discounted pilgrims (like infants)
    const depositPerPerson = Number(booking?.pilgrimage?.deposit_value) || 0;
    const depositValue = (booking?.pilgrims || []).length > 0
        ? booking!.pilgrims.reduce((acc: number, p: any) => {
            const age = p.birth_date ? (new Date().getFullYear() - new Date(p.birth_date).getFullYear()) : 30;
            const isInfant = age <= 2 && p.birth_date;
            return acc + (isInfant ? 0 : depositPerPerson);
        }, 0)
        : depositPerPerson;
    const totalAmount = booking?.total_amount || 0;
    const successfulStatuses = ['verified', 'succeeded', 'paid', 'manual'];
    const successfulPaidFromPayments = (booking?.payments || [])
        .filter((payment) => successfulStatuses.includes(String(payment.status || '').toLowerCase()))
        .reduce((sum, payment) => sum + (Number(payment.amount) || 0), 0);
    const paidAmount = Math.max(booking?.paid_amount || 0, successfulPaidFromPayments);

    const isFullyPaid = totalAmount > 0 && paidAmount >= totalAmount;
    /** null enquanto não se sabe se esta pessoa já viu a animação. */
    const [celebrating, setCelebrating] = useState<boolean | null>(null);
    // Uma vez por inscrição em cada aparelho, seja qual for a forma como ficou paga.
    useEffect(() => {
        if (!booking || !isFullyPaid) return;
        const over = ['cancelled', 'canceled', 'expired'].includes(booking.status)
            || differenceInCalendarDays(parseCivilDate(booking.pilgrimage.end_date), new Date()) < 0;
        const key = `inscricao-paga:${booking.id}`;
        let first = false;
        try {
            first = !over && !window.localStorage.getItem(key);
            if (first) window.localStorage.setItem(key, '1');
        } catch {
            // Sem armazenamento (navegação privada antiga), repetia-se em cada visita.
            first = false;
        }
        // Em desenvolvimento o efeito corre duas vezes: a segunda não desfaz a primeira.
        setCelebrating((current) => current || first);
    }, [booking?.id, booking?.status, isFullyPaid]);
    // Com tudo pago, a confirmação é a animação com o passe.
    const confirmationOpen = showPaymentConfirmation && (!isFullyPaid || celebrating === true);
    const isDepositPaid = depositValue > 0 && paidAmount >= depositValue;
    const isVerifying = booking?.payments?.some((payment) => payment.status === 'verifying' || payment.status === 'pending_verification');
    const verifyingAmount = (booking?.payments || [])
        .filter((payment) => payment.status === 'verifying' || payment.status === 'pending_verification')
        .reduce((sum, payment) => sum + (Number(payment.amount) || 0), 0);
    const registrationFeeRemaining = Math.max(0, depositValue - paidAmount);
    const isRegistrationFeeReceiptUnderReview =
        !isDepositPaid
        && registrationFeeRemaining > 0
        && verifyingAmount >= registrationFeeRemaining - 0.01;

    useEffect(() => {
        if (tutorialRequested && !loading && booking && totalAmount > 0) {
            setShowOnboarding(true);
        }
    }, [booking, loading, totalAmount, tutorialRequested]);

    // -- Advanced Installment Logic --
    // Parse paymentPlan from API safely
    let parsedPaymentPlan: { date: string; amount: number }[] = [];
    try {
        if (Array.isArray(booking?.payment_plan)) {
            parsedPaymentPlan = booking.payment_plan;
        } else if (typeof booking?.payment_plan === 'string') {
            parsedPaymentPlan = JSON.parse(booking.payment_plan);
        }
    } catch (e) {
        console.error("Error parsing payment plan on client side:", e);
    }

    const paymentPlan = parsedPaymentPlan;
    const hasPlan = paymentPlan.length > 0;
    const bookingNotes = String(booking?.notes || '').toLowerCase();
    const paymentMode: 'deposit' | 'full' =
        bookingNotes.includes('payment plan: full')
            ? 'full'
            : bookingNotes.includes('payment plan: installments')
                ? 'deposit'
                : hasPlan
                    ? 'deposit'
                    : 'full';
    const isFullPaymentFlow = paymentMode === 'full';

    const outstandingInstallment = resolveOutstandingInstallment({
        paidAmount,
        pendingAmount: verifyingAmount,
        depositValue,
        paymentPlan,
    });

    // Calculate Amount to Pay Now
    let nextAmountToPay = totalAmount - paidAmount;
    let nextLabel = isEn ? 'Remaining Total' : 'Total Restante';

    if (paymentMode === 'full') {
        nextAmountToPay = Math.max(0, parseFloat((totalAmount - paidAmount).toFixed(2)));
        nextLabel = paidAmount > 0 ? (isEn ? 'Remaining Amount' : 'Valor Restante') : (isEn ? 'Full Payment' : 'Pagamento Total');
    } else {
        if (!isDepositPaid) {
            nextAmountToPay = depositValue - paidAmount;
            nextLabel = isEn ? 'Registration Fee' : 'Taxa de Inscrição';
        } else if (hasPlan && !isFullyPaid) {
            if (outstandingInstallment) {
                nextAmountToPay = outstandingInstallment.amountDue;
                nextLabel = `${isEn ? 'Installment' : 'Prestação'} ${outstandingInstallment.index + 1} (${format(new Date(paymentPlan[outstandingInstallment.index].date), 'MMMM', { locale: dateLocale })})`;
            }
        }
    }

    const amountToPay = nextAmountToPay;

    // Gate for the custom payment amount UI: only show when on an installment plan,
    // the registration deposit is already settled, the booking is not fully paid,
    // and there is no receipt currently under review.
    const totalRemaining = Math.max(0, parseFloat((totalAmount - paidAmount).toFixed(2)));
    const customMinAmount = parseFloat(Math.min(amountToPay, totalRemaining).toFixed(2));
    const canUseCustomAmount =
        !isFullPaymentFlow &&
        hasPlan &&
        isDepositPaid &&
        !isFullyPaid &&
        !isVerifying &&
        totalRemaining > 0 &&
        customMinAmount > 0;

    const useCustomAmount =
        canUseCustomAmount &&
        customAmount != null &&
        customAmount >= customMinAmount - 0.009 &&
        customAmount <= totalRemaining + 0.009;

    const effectiveAmountToPay = useCustomAmount ? (customAmount as number) : amountToPay;
    const effectiveLabel = useCustomAmount
        ? (isEn ? 'Custom Payment' : 'Pagamento Personalizado')
        : nextLabel;

    const selectedPaymentOption = paymentOptions.find((opt) => opt.id === selectedPaymentId) || paymentOptions[0];
    const reduniqChargePreview = calculatePilgrimageReduniqCharge(effectiveAmountToPay);
    const showReduniqFeePreview = selectedPaymentOption?.provider === 'reduniq' && effectiveAmountToPay > 0;


    // Fetch Booking Data - Extracted for reuse
    const fetchBooking = async (isRefresh = false): Promise<Booking | null> => {
        if (isRefresh) {
            setRefreshing(true);
            console.log('🔄 [Client] Refreshing booking data...');
        }

        try {
            const res = await fetch(getBookingApiUrl(id, providerParam), {
                cache: 'no-store',
            });
            const data = await res.json();

            if (!res.ok) {
                // Check if it's an auth issue or just not found
                if (res.status === 401) {
                    setAuthError(true);
                    return null;
                }
                throw new Error(data.error || (isEn ? 'Error loading' : 'Erro ao carregar'));
            } else {
                const normalizedBooking = data as Booking;
                setBooking(normalizedBooking);
                if (isRefresh) {
                    console.log('✅ [Client] Booking refreshed successfully');
                }
                return normalizedBooking;
            }
        } catch (err: any) {
            console.error("Fetch error:", err);
            return null;
        } finally {
            if (isRefresh) setRefreshing(false);
            setLoading(false);
        }
    };

    useEffect(() => {
        if (
            !confirmationOpen
            || confirmedPayment?.factpt_document?.email_sent_at
        ) {
            return;
        }

        let canceled = false;
        const pollFiscalStatus = async () => {
            while (!canceled) {
                await new Promise((resolve) => setTimeout(resolve, 5000));
                if (canceled) return;

                const response = await fetch(getBookingApiUrl(id, providerParam), {
                    cache: 'no-store',
                });
                if (canceled || !response.ok) continue;

                const refreshedBooking = await response.json() as Booking;
                setBooking(refreshedBooking);

                const payment = findConfirmedPayment(refreshedBooking, orderRefParam);
                setConfirmedPayment(payment);
                if (payment?.factpt_document?.email_sent_at) return;
            }
        };

        void pollFiscalStatus();
        return () => {
            canceled = true;
        };
    }, [
        confirmationOpen,
        id,
        orderRefParam,
        providerParam,
        confirmedPayment?.factpt_document?.email_sent_at,
    ]);

    const getBookingViewToken = () => resolveBookingViewToken(providerParam || '', id);

    const fetchPilgrimPasses = async () => {
        setPassesLoading(true);
        setPassesMessage(null);
        try {
            const viewToken = getBookingViewToken();
            const url = viewToken
                ? `/api/pilgrimage-passes/booking/${id}?token=${encodeURIComponent(viewToken)}`
                : `/api/pilgrimage-passes/booking/${id}`;
            const res = await fetch(url, { cache: 'no-store' });
            const data = await res.json();

            if (!res.ok) throw new Error(data?.error || (isEn ? 'Could not load pilgrim pass.' : 'Não foi possível carregar o passe.'));

            setPasses(Array.isArray(data?.passes) ? data.passes : []);
            setActivePassIndex(0);
            setPassesMessage(data?.available ? null : (data?.message || null));
        } catch (err: any) {
            console.error('Pass fetch error:', err);
            setPasses([]);
            setPassesMessage(err?.message || (isEn ? 'Could not load pilgrim pass.' : 'Não foi possível carregar o passe.'));
        } finally {
            setPassesLoading(false);
        }
    };

    //  Initial fetch
    useEffect(() => {
        if (id) fetchBooking(false);
    }, [id, providerParam]);

    useEffect(() => {
        if (!booking || !isFullyPaid) {
            setPasses([]);
            return;
        }
        fetchPilgrimPasses();
    }, [booking?.id, isFullyPaid]);

    useEffect(() => {
        const fetchBankTransferDetails = async () => {
            if (!supabaseBrowser) return;

            const { data } = await supabaseBrowser
                .from('site_content')
                .select('content')
                .eq('key', BANK_TRANSFER_SITE_CONTENT_KEY)
                .maybeSingle();

            if (data?.content) {
                setBankTransferDetails(normalizeBankTransferDetails(data.content));
            }
        };

        fetchBankTransferDetails();
    }, []);

    // Auto-refresh every 30 seconds
    useEffect(() => {
        if (!id || loading) return;

        const interval = setInterval(() => {
            console.log('⏰ [Client] Auto-refresh triggered');
            fetchBooking(true);
        }, 30000); // 30 seconds

        return () => clearInterval(interval);
    }, [id, loading]);

    // ... (rest of logic)

    // Check if we have a token in URL - if so, don't show auth errors
    const hasToken = typeof window !== 'undefined' && Boolean(getBookingViewToken());

    // Inline Login Prompt if Auth Failed (but NOT if we have a valid token)
    if (authError && !booking && !hasToken) {
        // If it's a fresh booking (Guest Flow), show Success Message instead of potentially confusing Auth Prompt
        if (isSuccess) {
            return (
                <VIPLayout allowPublic={true} className={s.page}>
                    <div className={s.center}>
                        <span className={s.badge}><Mail size={26} /></span>
                        <h2>{isSpanishUI ? "Abre el correo electrónico que te enviamos" : isEn ? 'Open the email we just sent you' : 'Abre o email que te enviámos'}</h2>
                        <p>{isSpanishUI ? "El enlace de este correo electrónico te lleva a tu cuenta, donde haces el pago. Hasta allí, la reserva no es válida." : isEn
                            ? 'The link in that email takes you to your account, where you pay. Until then the booking is not valid.'
                            : 'O link desse email leva-te à tua conta, onde fazes o pagamento. Até lá, a reserva não fica válida.'}</p>
                        <p>{isSpanishUI ? "Guarda tu referencia:" : isEn ? 'Keep your reference:' : 'Guarda a tua referência:'} <strong className="font-semibold text-ink">#{id.slice(0, 8).toUpperCase()}</strong></p>
                        <button type="button" onClick={() => window.location.href = homePath} className={s.solid}>
                            {isSpanishUI ? "Volver a la página inicial" : isEn ? 'Back to the home page' : 'Voltar à página inicial'}
                        </button>
                    </div>
                </VIPLayout>
            );
        }

        return (
            <VIPLayout allowPublic={true} className={s.page}>
                <div className={s.center}>
                    <span className={s.badge}><UserRound size={26} /></span>
                    <h2>{isSpanishUI ? "Entra para ver tu inscripción" : isEn ? 'Sign in to see your registration' : 'Entra para veres a tua inscrição'}</h2>
                    <p>{isSpanishUI ? "Usa la cuenta con que te inscribiste." : isEn ? 'Use the account you registered with.' : 'Usa a conta com que te inscreveste.'}</p>
                    <button type="button" onClick={() => window.location.href = `${loginPath}?next=${encodeURIComponent(window.location.pathname)}`} className={s.solid}>
                        {isSpanishUI ? "Iniciar sesión" : isEn ? 'Sign in' : 'Entrar'}
                    </button>
                </div>
            </VIPLayout>
        );
    }

    if (loading) return (
        <VIPLayout allowPublic={true} className={s.page}>
            <div className={s.center} role="status" aria-label={isSpanishUI ? "Cargando" : isEn ? 'Loading' : 'A carregar'}><Loader2 size={30} className={s.spin} /></div>
        </VIPLayout>
    );

    if (!booking) return (
        <VIPLayout allowPublic={true} className={s.page}>
            <div className={s.center}>
                <h2>{isSpanishUI ? "Registro no encontrado" : isEn ? 'Registration not found' : 'Inscrição não encontrada'}</h2>
                <button type="button" onClick={() => router.push(registrationsPath)} className={s.solid}>
                    {isSpanishUI ? "Mis inscripciones" : isEn ? 'My registrations' : 'As minhas inscrições'}
                </button>
            </div>
        </VIPLayout>
    );

    const requestBillingDetails = (
        action: { kind: 'checkout'; paymentId?: string } | { kind: 'upload' },
        notice?: string,
    ) => {
        setPendingBillingAction(action);
        setBillingNotice(notice || null);
        setShowMobilePaySheet(false);
        setShowBilling(true);
    };

    const persistBillingProfile = async (billing: FiscalBillingDetails) => {
        const res = await fetch('/api/booking/billing', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                bookingId: id,
                token: getBookingViewToken(),
                locale: isEn ? 'en' : 'pt',
                billing,
            }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
            throw new Error(data?.error || (isEn
                ? 'Could not save the billing details.'
                : 'Não foi possível guardar os dados de faturação.'));
        }
    };

    const handleBillingConfirmed = (billing: FiscalBillingDetails) => {
        setBillingOverride(billing);
        setShowBilling(false);
        setBillingNotice(null);
        const action = pendingBillingAction;
        setPendingBillingAction(null);
        if (action?.kind === 'checkout') {
            void handleOnlinePayment(action.paymentId, billing);
        } else if (action?.kind === 'upload') {
            openReceiptFilePicker();
        } else {
            // Standalone edit: the payment routes are what normally persist the
            // profile, so a plain edit has to save on its own.
            void persistBillingProfile(billing)
                .then(() => setBillingSavedNotice(isEn
                    ? 'Billing details saved.'
                    : 'Dados de faturação guardados.'))
                .catch((error: Error) => setBillingSavedNotice(error.message));
        }
    };

    const handleOnlinePayment = async (
        paymentOverrideId?: string,
        billingForRequest?: FiscalBillingDetails,
    ) => {
        const paymentIdToUse = paymentOverrideId || selectedPaymentId;
        const selectedOption = paymentOptions.find((opt) => opt.id === paymentIdToUse);
        if (!selectedOption) return;
        setSelectedPaymentId(selectedOption.id);

        const billing = billingForRequest ?? billingOverride;
        if (!hasCompleteFiscalBilling(billing ?? booking.billing_profile ?? {})) {
            requestBillingDetails({ kind: 'checkout', paymentId: selectedOption.id });
            return;
        }

        setProcessing(true);
        setReduniqFeedback(null);

        // 1. Start checkout
        try {
            const res = await fetch('/api/payments/checkout', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    bookingId: id,
                    priceType: paymentMode,
                    provider: selectedOption.provider,
                    paymentOptionId: selectedOption.id,
                    amountToPay: effectiveAmountToPay,
                    viewToken: getBookingViewToken(),
                    ...(billing ? { billing } : {}),
                    ...(canAutopay && wantsAutopay && selectedOption.id === 'reduniq_card' ? { autopay: true } : {}),
                }),
            });
            const data = await res.json();

            if (!res.ok) {
                if (res.status === 400 && Array.isArray(data.fields) && data.fields.length > 0) {
                    setProcessing(false);
                    requestBillingDetails(
                        { kind: 'checkout', paymentId: selectedOption.id },
                        data.error,
                    );
                    return;
                }
                throw new Error(data.error || (isEn ? 'Error starting payment' : 'Erro ao iniciar pagamento'));
            }

            if (data.url) {
                const paymentUrl = String(data.url || '').trim();
                if (!paymentUrl) {
                    throw new Error(isEn ? 'Empty payment URL.' : 'URL de pagamento vazia.');
                }

                let redirectTo: string;
                try {
                    redirectTo = new URL(paymentUrl, window.location.origin).toString();
                } catch {
                    try {
                        redirectTo = encodeURI(paymentUrl);
                    } catch {
                        throw new Error(isEn ? 'Invalid payment URL. Please try again.' : 'URL de pagamento inválida. Tenta novamente.');
                    }
                }

                try {
                    window.location.assign(redirectTo);
                } catch {
                    window.location.href = redirectTo;
                }
                return;
            }
            throw new Error(isEn ? 'Gateway did not return a payment URL.' : 'Gateway não devolveu URL de pagamento.');
        } catch (e: any) {
            const msg = String(e?.message || (isEn ? 'Error starting payment' : 'Erro ao iniciar pagamento'));
            const safeMsg = msg.toLowerCase().includes('expected pattern')
                ? (isEn ? 'Failed to open the payment gateway. Please try again.' : 'Falha a abrir o gateway de pagamento. Tenta novamente.')
                : msg;
            alert((isEn ? 'Error: ' : 'Erro: ') + safeMsg);
            setProcessing(false);
        }
    };

    const openReceiptFilePicker = () => {
        const input = document.getElementById('receipt-upload') as HTMLInputElement;
        if (input) input.click();
    };

    const handleManualUpload = () => {
        if (!hasCompleteFiscalBilling(billingOverride ?? booking.billing_profile ?? {})) {
            requestBillingDetails({ kind: 'upload' });
            return;
        }
        openReceiptFilePicker();
    };

    const handleReceiptUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'application/pdf'];
        if (!allowedTypes.includes(file.type)) {
            alert(isEn ? 'Invalid file type. Use JPG, PNG, WEBP, HEIC or PDF.' : 'Tipo de ficheiro inválido. Use JPG, PNG, WEBP, HEIC ou PDF.');
            return;
        }

        if (file.size > 10 * 1024 * 1024) {
            alert(isEn ? 'File is too large (maximum 10MB).' : 'O ficheiro é demasiado grande (máximo 10MB).');
            return;
        }

        setUploading(true);
        try {
            const base64Content = await new Promise<string | undefined>((resolve, reject) => {
                const reader = new FileReader();
                reader.onload = () => resolve(reader.result?.toString().split(',')[1]);
                reader.onerror = () => reject(new Error(isEn ? 'Could not read the file.' : 'Não foi possível ler o ficheiro.'));
                reader.readAsDataURL(file);
            });

            const res = await fetch('/api/payments/upload-receipt', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    bookingId: id,
                    fileData: base64Content,
                    fileName: file.name,
                    fileType: file.type,
                    installmentLabel: effectiveLabel,
                    installmentAmount: effectiveAmountToPay,
                    token: getBookingViewToken(), // Send token for authentication if present
                    ...(billingOverride ? { billing: billingOverride } : {}),
                })
            });

            const data = await res.json();
            if (!res.ok) {
                if (res.status === 400 && Array.isArray(data.fields) && data.fields.length > 0) {
                    setUploading(false);
                    requestBillingDetails({ kind: 'upload' }, data.error);
                    return;
                }
                throw new Error(data.error || (isEn ? 'Upload error' : 'Erro no upload'));
            }

            setUploadSuccess(true);
            // Clean up success message after 5 seconds or keep it until reload
            setTimeout(() => {
                window.location.reload();
            }, 3000);
        } catch (e: any) {
            alert((isEn ? 'Error sending: ' : 'Erro ao enviar: ') + e.message);
        } finally {
            setUploading(false);
        }
    };

    const clearPaymentTutorialParams = () => {
        const urlParams = new URLSearchParams(window.location.search);
        urlParams.delete('payment_tutorial');
        urlParams.delete('first_time');
        const query = urlParams.toString();
        window.history.replaceState(
            {},
            '',
            `${window.location.pathname}${query ? `?${query}` : ''}`,
        );
    };

    const closePaymentTutorial = () => {
        setShowOnboarding(false);
        setTutorialRequested(false);
        clearPaymentTutorialParams();
    };

    const showPaymentFromTutorial = () => {
        closePaymentTutorial();
        setActiveTab('payments');
        window.requestAnimationFrame(() => {
            document.getElementById('booking-panel-payments')?.scrollIntoView({
                behavior: 'smooth',
                block: 'start',
            });
        });
    };

    // As prestações que este pagamento não cobre: são essas que podem sair sozinhas do cartão.
    // A mesma conta que o servidor faz para cobrar.
    const autopayUpcoming = bookingInstallments(booking, Math.round(effectiveAmountToPay * 100)).map((step) => ({
        key: String(step.index),
        day: format(parseCivilDate(step.date), isEn ? 'd MMMM' : "d 'de' MMMM", { locale: dateLocale }),
        amount: calculatePilgrimageReduniqCharge(step.amountCents / 100).chargedAmount,
    }));
    const canAutopay = booking.autopay?.status === 'available' && !isFullPaymentFlow && autopayUpcoming.length > 0;

    const handleAutopay = async (action: 'change_card' | 'stop' | 'pay_now') => {
        const res = await fetch('/api/booking/autopay', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                bookingId: id,
                token: getBookingViewToken(),
                action,
                ...(action === 'pay_now' ? { amountToPay: effectiveAmountToPay } : {}),
            }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data?.error || (isEn ? 'That did not work. Please try again.' : 'Não foi possível. Tenta outra vez.'));
        if (data?.url) window.location.assign(String(data.url));
        else await fetchBooking(true);
        return data as { url?: string; confirming?: boolean };
    };

    const payWithSavedCard = async () => {
        setProcessing(true);
        setReduniqFeedback(null);
        try {
            const { confirming } = await handleAutopay('pay_now');
            // Pago: volta a mostrar a próxima prestação. Sem resposta, é o cartão guardado que o diz.
            setPayingNow(false);
            setPickedMethod(null);
            setCustomAmount(null);
            if (!confirming) setPaidWithCard(true);
        } catch (error) {
            setReduniqFeedback({
                kind: 'error',
                title: isEn ? 'Payment not made' : 'O pagamento não foi feito',
                message: error instanceof Error ? error.message : '',
            });
        } finally {
            setProcessing(false);
        }
    };

    const paymentPreview = buildPaymentPreview({
        amount: effectiveAmountToPay,
        paymentPlan,
        depositValue,
        paidAmount,
        maxAmount: totalRemaining,
        isEn,
    });
    /* ------------------------------ Só apresentação ------------------------------ */
    const longDay = (date: Date) => format(date, isEn ? 'd MMMM yyyy' : "d 'de' MMMM 'de' yyyy", { locale: dateLocale });
    const isPast = (date: Date) => new Date(date).setHours(23, 59, 59, 999) < Date.now();
    const dueNote = (date: Date | null) => {
        if (!date || Number.isNaN(date.getTime())) return null;
        if (isPast(date)) return `${isEn ? 'Was due on' : 'Venceu a'} ${longDay(date)}`;
        return `${isEn ? 'By' : 'Até'} ${longDay(date)}`;
    };

    const feeDueDate = getRegistrationFeeDueDate(booking.created_at);
    const feeDue = feeDueDate ? new Date(feeDueDate) : null;
    const underReview = isEn ? 'Under review' : 'Em análise';
    const paidNote = isEn ? 'Paid' : 'Pago';

    const planRows = isFullPaymentFlow
        ? [{
            key: 'total',
            label: isEn ? 'Full payment' : 'Pagamento total',
            amount: totalAmount,
            state: isFullyPaid ? 'paid' : isVerifying ? 'verifying' : 'pending',
            due: null as Date | null,
        }]
        : [
            {
                key: 'fee',
                label: isEn ? 'Registration fee' : 'Taxa de inscrição',
                amount: depositValue,
                state: isDepositPaid ? 'paid' : isVerifying ? 'verifying' : 'pending',
                due: feeDue,
            },
            ...paymentPlan.map((step, index) => ({
                key: `step-${index}`,
                label: `${isEn ? 'Installment' : 'Prestação'} ${index + 1}`,
                amount: Number(step.amount),
                state: getInstallmentPaymentState({ index, paidAmount, pendingAmount: verifyingAmount, depositValue, paymentPlan }) as string,
                due: new Date(step.date) as Date | null,
            })),
        ];
    const firstPending = planRows.findIndex((row) => row.state === 'pending');
    const planSteps: PlanStep[] = planRows.map((row, index) => ({
        key: row.key,
        label: row.label,
        amount: row.amount,
        note: row.state === 'paid' ? paidNote
            : row.state === 'verifying' ? underReview
                : dueNote(row.due) || (isEn ? 'To pay' : 'Por pagar'),
        state: row.state === 'paid' || row.state === 'verifying' ? row.state
            : row.due && isPast(row.due) ? 'late'
                : index === firstPending ? 'next' : 'ahead',
    }));

    const currentDue = isFullPaymentFlow || useCustomAmount
        ? null
        : !isDepositPaid
            ? feeDue
            : outstandingInstallment ? new Date(paymentPlan[outstandingInstallment.index].date) : null;

    const shownPayments = (booking.payments || [])
        .filter((payment) => [...successfulStatuses, 'verifying', 'pending_verification'].includes(String(payment.status || '').toLowerCase()))
        .map((payment) => ({
            id: payment.id,
            amount: Number(payment.amount) || 0,
            method: payment.method,
            created_at: payment.created_at,
            reviewing: !successfulStatuses.includes(String(payment.status || '').toLowerCase()),
        }));

    const currency = <PaymentCurrencyDisplay amountInEur={effectiveAmountToPay} label={effectiveLabel} isEn={isEn} />;
    // Vem já escolhido o método do último pagamento ou, sem ele, o mais usado no país.
    const methodOrder = METHOD_ORDER[booking.billing_profile?.country || ''] || METHODS_ELSEWHERE;
    const lastPayment = (booking.payments || [])
        .filter((payment) => successfulStatuses.includes(String(payment.status || '').toLowerCase()))
        .sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')))[0];
    const lastMethod = lastPayment ? resolvePaymentMethod({ method: lastPayment.method }).key : null;
    const livePlan = booking.autopay && (booking.autopay.status === 'active' || booking.autopay.status === 'failed') ? booking.autopay : null;
    const savedCard = livePlan?.status === 'active' && !livePlan.confirming ? livePlan.card : null;
    const suggestedMethod = savedCard ? SAVED_CARD : canAutopay ? 'reduniq_card' : lastMethod === 'transfer' && !isVerifying
        ? TRANSFER
        : methodOrder.find((method) => method === `reduniq_${lastMethod}`) || methodOrder[0];
    const currentMethod = pickedMethod ?? suggestedMethod;
    const byTransfer = currentMethod === TRANSFER;
    const withFee = !byTransfer && showReduniqFeePreview;
    const dietaryPending = (booking.pilgrims || []).some((person) => getDietaryInfo(person).status === 'pending');
    const tripDates = [booking.pilgrimage.start_date, booking.pilgrimage.end_date]
        .map((value) => parseCivilDate(value))
        .filter((date) => !Number.isNaN(date.getTime()));

    // Uma frase no lugar da data, quando o valor não é o da próxima prestação.
    const settled = (paymentPreview?.steps || []).filter((step) => step.settles);
    const partial = (paymentPreview?.steps || []).find((step) => !step.settles);
    const coversNote = paymentPreview && [
        settled.length > 1 && (isEn ? `Pays ${settled.length} installments` : `Paga ${settled.length} prestações`),
        settled.length === 1 && (isEn ? `Pays ${settled[0].label.toLowerCase()}` : `Paga a ${settled[0].label.toLowerCase()}`),
        partial && (isEn
            ? `${formatEUR(partial.applied)} towards ${partial.label.toLowerCase()}`
            : `${formatEUR(partial.applied)} para a ${partial.label.toLowerCase()}`),
    ].filter(Boolean).join(isEn ? ' and ' : ' e ')
        + (paymentPreview.balanceAfter > 0
            ? (isEn ? `. ${formatEUR(paymentPreview.balanceAfter)} left.` : `. Ficam a faltar ${formatEUR(paymentPreview.balanceAfter)}.`)
            : (isEn ? '. Nothing left to pay.' : '. Fica tudo pago.'));

    // Com o cartão guardado, ou quando se pode guardar, o cartão vem no topo da lista.
    const cardFirst = Boolean(canAutopay || livePlan);
    const showPayPanel = !livePlan || payingNow;

    const paymentPanel = (
        <PaymentPanel
            isEn={isEn}
            title={useCustomAmount ? (isSpanishUI ? "Tu pago" : isEn ? 'Your payment' : 'O teu pagamento') : nextLabel}
            due={useCustomAmount ? coversNote : dueNote(currentDue)}
            late={Boolean(currentDue && isPast(currentDue))}
            amount={canUseCustomAmount ? (
                <CustomPaymentAmount
                    suggestedAmount={amountToPay}
                    minAmount={customMinAmount}
                    maxAmount={totalRemaining}
                    minLabel={nextLabel}
                    remainingInstallmentAmounts={outstandingInstallment?.remainingAmounts || []}
                    formatPrice={formatEUR}
                    active={useCustomAmount}
                    customAmount={customAmount}
                    onChange={setCustomAmount}
                    belowAmount={currency}
                />
            ) : (
                <>
                    <p className={s.amount} data-long="true">{formatEUR(effectiveAmountToPay)}</p>
                    <div className={s.under}>{currency}</div>
                </>
            )}
            methods={[
                ...(savedCard ? [SAVED_CARD] : []),
                ...(cardFirst ? CARD_THEN_PIX : []),
                // O PIX fica sempre logo por baixo do cartão, em todos os países.
                ...methodOrder
                    .filter((method) => method !== 'reduniq_pix' && (method !== 'reduniq_apple_pay' || applePay))
                    .flatMap((method) => (method !== 'reduniq_card' ? [method] : cardFirst ? [] : CARD_THEN_PIX)),
                TRANSFER,
            ]}
            automatic={canAutopay ? (
                <AutopayChoice
                    isEn={isEn}
                    on={wantsAutopay}
                    onChange={setWantsAutopay}
                    upcoming={autopayUpcoming}
                    formatPrice={formatEUR}
                />
            ) : null}
            method={currentMethod}
            onMethod={(method) => {
                setPickedMethod(method);
                if (method !== 'reduniq_card') setWantsAutopay(false);
            }}
            transferDisabled={Boolean(isVerifying)}
            savedCard={savedCard}
            fee={withFee ? reduniqChargePreview.feeAmount : null}
            total={withFee ? reduniqChargePreview.chargedAmount : effectiveAmountToPay}
            formatPrice={formatEUR}
            reviewing={Boolean(isVerifying)}
            processing={processing}
            uploading={uploading}
            uploaded={uploadSuccess}
            notice={reduniqConfirming
                ? {
                    kind: 'loading',
                    title: isEn ? 'Confirming your payment…' : 'A confirmar o teu pagamento…',
                    message: isEn ? 'This only takes a moment.' : 'É só um momento.',
                }
                : reduniqFeedback}
            invoiceName={(billingOverride ?? booking.billing_profile)?.name || null}
            invoiceNote={billingSavedNotice}
            onEditInvoice={() => {
                setBillingSavedNotice(null);
                setPendingBillingAction(null);
                setBillingNotice(null);
                setShowMobilePaySheet(false);
                setShowBilling(true);
            }}
            onPay={() => (currentMethod === SAVED_CARD ? payWithSavedCard() : handleOnlinePayment(currentMethod))}
            onTransfer={() => { setShowMobilePaySheet(false); setShowBankModal(true); }}
            onReload={() => window.location.reload()}
        />
    );

    const dateRange = tripDates.length === 2
        ? `${format(tripDates[0], tripDates[0].getMonth() === tripDates[1].getMonth() ? 'd' : (isEn ? 'd MMMM' : "d 'de' MMMM"), { locale: dateLocale })} ${isEn ? 'to' : 'a'} ${longDay(tripDates[1])}`
        : null;
    const meeting = tripMeeting(booking.pilgrimage, isEn);
    const passProps: PassesProps = {
        isEn,
        trip: {
            title: booking.pilgrimage.title?.replace(/\s{2,}/g, ' ').trim() || '',
            dates: dateRange,
            photo: tripPhoto(booking.itinerary || []),
            meet: meeting && {
                // «Aeroporto de Roma Fiumicino — Leonardo da Vinci»: o nome todo está em «A viagem».
                place: meeting.place.split(/\s+[—–]\s+/)[0],
                when: [tripDates[0] && format(tripDates[0], 'd MMM', { locale: dateLocale }), meeting.time].filter(Boolean).join(', ') || null,
            },
        },
        passes,
        message: passesMessage,
        activeIndex: activePassIndex,
        onSelect: setActivePassIndex,
    };
    // O anel da animação parte do que já estava pago antes do último pagamento.
    const latest = (booking.payments || [])
        .filter((payment) => successfulStatuses.includes(String(payment.status || '').toLowerCase()))
        .sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')))[0];
    const paidBefore = Math.min(0.92, Math.max(0, 1 - (Number(latest?.amount) || totalAmount) / totalAmount));

    return (
        <VIPLayout allowPublic={true} className={s.page}>
            <PaymentConfirmationModal
                open={confirmationOpen && !isFullyPaid && !refreshing}
                onClose={() => setShowPaymentConfirmation(false)}
                isEn={isEn}
                amountLabel={
                    confirmedPayment
                        ? formatEUR(
                            Number(
                                confirmedPayment.charged_amount
                                ?? confirmedPayment.amount,
                            ),
                        )
                        : null
                }
                fiscalDocument={confirmedPayment?.factpt_document || null}
            />
            {/* Sem isto via-se o passe por um instante, antes da animação. */}
            {isFullyPaid && celebrating === null && PAID_COVER}
            {celebrating && !showOnboarding && (
                <PaidCelebration
                    {...passProps}
                    from={paidBefore}
                    daysLeft={tripDates.length === 2 ? differenceInCalendarDays(tripDates[0], new Date()) : null}
                    invoice={!confirmedPayment
                        ? null
                        : resolvePaymentConfirmationInvoiceState(confirmedPayment.factpt_document || null) === 'sent'
                            ? (isEn ? 'Your invoice has been sent by email.' : 'A fatura já foi enviada por email.')
                            : (isEn ? 'Your invoice will arrive by email.' : 'A fatura segue por email.')}
                    onClose={() => {
                        setCelebrating(false);
                        setShowPaymentConfirmation(false);
                    }}
                />
            )}
            {/* Uma só vez na página: os handlers procuram-no pelo id. */}
            <input
                id="receipt-upload"
                type="file"
                accept="image/*,.pdf"
                className="hidden"
                onChange={handleReceiptUpload}
            />
            <div className={s.wrap}>
                {totalAmount === 0 && !loading && (
                    <div className={s.center}>
                        <span className={s.badge}><Clock size={26} /></span>
                        <h2>{isSpanishUI ? "Estamos calculando los importes" : isEn ? 'We are preparing your amounts' : 'Estamos a preparar os teus valores'}</h2>
                        <p>{isSpanishUI ? "Tu inscripción se ha registrado. Recibirá un correo electrónico en breve con los datos de pago." : isEn
                            ? 'Your registration is recorded. You will receive an email shortly with the payment details.'
                            : 'A tua inscrição ficou registada. Vais receber um email em breve com os dados de pagamento.'}</p>
                        <button type="button" onClick={() => window.location.reload()} className={s.solid}>{isSpanishUI ? "Actualizar" : isEn ? 'Refresh' : 'Atualizar'}</button>
                    </div>
                )}

                {totalAmount > 0 && (
                    <>
                        <header>
                            <button type="button" className={s.back} onClick={() => router.push(registrationsPath)}>
                                <ArrowLeft size={18} />
                                {isSpanishUI ? "Mis inscripciones" : isEn ? 'My registrations' : 'As minhas inscrições'}
                            </button>
                            <h1 className={s.title}>{booking.pilgrimage.title}</h1>
                            <p className={s.meta}>
                                {dateRange && `${dateRange} · `}
                                #{booking.id.slice(0, 8).toUpperCase()}
                            </p>
                        </header>

                        <div className={s.tabsBar}>
                            <BookingTabs
                                active={activeTab}
                                onChange={handleTabChange}
                                label={isSpanishUI ? "Secciones de la inscripción" : isEn ? 'Registration sections' : 'Secções da inscrição'}
                                tabs={[
                                    { id: 'payments', label: isEn ? 'Payment' : 'Pagamento' },
                                    { id: 'trip', label: isEn ? 'The trip' : 'A viagem' },
                                    { id: 'dietary', label: isEn ? 'Allergies' : 'Alergias' },
                                ]}
                            />
                        </div>

                        {dietaryPending && activeTab !== 'dietary' && (
                            <button type="button" className={s.alert} onClick={() => handleTabChange('dietary')}>
                                <AlertCircle size={21} />
                                <span>{isSpanishUI ? "Faltan los datos de alergias alimentarias de uno o más participantes. Rellene aquí." : isEn
                                    ? 'Food allergy details are missing for one or more participants. Fill them in here.'
                                    : 'Faltam os dados de alergias alimentares de um ou mais participantes. Preenche aqui.'}</span>
                            </button>
                        )}

                        {activeTab === 'dietary' && (
                            <div id="booking-panel-dietary" role="tabpanel" aria-labelledby="booking-tab-dietary" className="mt-6 w-full max-w-2xl">
                                <DietaryPanel bookingId={booking.id} pilgrims={booking.pilgrims || []} token={getBookingViewToken()} isEn={isEn}
                                    disabled={['cancelled', 'canceled', 'expired'].includes(booking.status)}
                                    onSaved={person => setBooking(current => current ? { ...current, pilgrims: current.pilgrims.map(pilgrim => pilgrim.id === person.id ? { ...pilgrim, ...person } : pilgrim) } : current)} />
                            </div>
                        )}

                        {activeTab === 'payments' && (
                            <div id="booking-panel-payments" role="tabpanel" aria-labelledby="booking-tab-payments" className={s.grid}>
                                {isFullyPaid ? (
                                    <PilgrimPassPanel
                                        {...passProps}
                                        loading={passesLoading}
                                        onRefresh={fetchPilgrimPasses}
                                    />
                                ) : (
                                    <div className="grid min-w-0 gap-8">
                                        {(paidWithCard || booking.autopay?.status === 'stopping') && (
                                            <p role="status" className={s.received}>
                                                <CheckCircle2 size={22} />
                                                {paidWithCard
                                                    ? (isSpanishUI ? "Pago recibido. ¡Gracias!" : isEn ? 'Payment received. Thank you!' : 'Pagamento recebido. Obrigado!')
                                                    : (isSpanishUI ? "Estamos desactivando el pago automático. Enviamos un correo electrónico tan pronto como se confirme." : isEn
                                                        ? 'We are turning off automatic payment. We will email you as soon as it is confirmed.'
                                                        : 'Estamos a desligar o pagamento automático. Enviamos um email assim que ficar confirmado.')}
                                            </p>
                                        )}
                                        {livePlan && (
                                            <AutopayStatus
                                                isEn={isEn}
                                                autopay={livePlan}
                                                nextDay={livePlan.next && format(parseCivilDate(livePlan.next.date), isEn ? 'd MMMM' : "d 'de' MMMM", { locale: dateLocale })}
                                                left={planRows.filter((row) => row.state === 'pending').length}
                                                formatPrice={formatEUR}
                                                onAction={async (action) => { await handleAutopay(action); }}
                                                onPayNow={() => { setPaidWithCard(false); setPayingNow(true); }}
                                                paying={payingNow}
                                            />
                                        )}
                                        {showPayPanel && paymentPanel}
                                    </div>
                                )}
                                <PaymentOverview
                                    isEn={isEn}
                                    paid={paidAmount}
                                    total={totalAmount}
                                    steps={planSteps}
                                    payments={shownPayments}
                                    formatPrice={formatEUR}
                                    refreshing={refreshing}
                                    onRefresh={() => fetchBooking(true)}
                                    onHelp={() => {
                                        setTutorialIsNewAccount(false);
                                        setShowOnboarding(true);
                                    }}
                                    onDietary={() => handleTabChange('dietary')}
                                    showPassSoon={!isFullyPaid}
                                />
                            </div>
                        )}

                        {activeTab === 'trip' && (
                            <div id="booking-panel-trip" role="tabpanel" aria-labelledby="booking-tab-trip">
                                <TripInfoPanel
                                    isEn={isEn}
                                    pilgrimage={booking.pilgrimage}
                                    pilgrims={booking.pilgrims || []}
                                    itinerary={booking.itinerary || []}
                                    onDietary={() => handleTabChange('dietary')}
                                />
                            </div>
                        )}
                    </>
                )}
            </div>
            {/* Onboarding Modal */}
            <BookingOnboardingModal
                isOpen={showOnboarding}
                bookingId={booking.id}
                onClose={closePaymentTutorial}
                onShowPayment={showPaymentFromTutorial}
                bookingCreatedAt={booking?.created_at}
                isRegistrationFeePaid={isDepositPaid}
                isReceiptUnderReview={isRegistrationFeeReceiptUnderReview}
                isNewAccount={tutorialIsNewAccount}
            />

            {/* Bank Transfer Modal */}
            <BankTransferModal
                isOpen={showBankModal}
                onClose={() => setShowBankModal(false)}
                totalAmount={effectiveAmountToPay}
                formattedTotal={formatEUR(effectiveAmountToPay)}
                iban={bankTransferDetails.iban}
                beneficiaryName={bankTransferDetails.beneficiary_name}
                bankName={bankTransferDetails.bank_name}
                bicSwift={bankTransferDetails.bic_swift}
                addressStreet={bankTransferDetails.address_street}
                addressPostalCode={bankTransferDetails.address_postal_code}
                addressCity={bankTransferDetails.address_city}
                addressCountry={bankTransferDetails.address_country}
                referenceNote={bankTransferDetails.reference_note}
                supportEmail={bankTransferDetails.support_email}
                onUploadClick={handleManualUpload}
            />

            <BillingDetailsModal
                isOpen={showBilling}
                isEnglish={isEn}
                initialValue={billingOverride ?? booking.billing_profile ?? null}
                confirmLabel={pendingBillingAction
                    ? undefined
                    : (isEn ? 'Save details' : 'Guardar dados')}
                description={billingNotice
                    ? `${billingNotice} ${isSpanishUI ? "Confirma los datos de la factura para continuar." : isEn
                        ? 'Confirm your invoice details to continue.'
                        : 'Confirma os dados da fatura para continuares.'}`
                    : undefined}
                onClose={() => {
                    setShowBilling(false);
                    setBillingNotice(null);
                    setPendingBillingAction(null);
                    setProcessing(false);
                }}
                onConfirm={handleBillingConfirmed}
            />

        </VIPLayout>
    );
}
