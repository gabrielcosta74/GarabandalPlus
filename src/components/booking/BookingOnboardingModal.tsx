"use client";

import Image from 'next/image';
import Link from 'next/link';
import { Dialog } from '@headlessui/react';
import { motion } from 'framer-motion';
import { AlertTriangle, ArrowUpRight, Check, Clock, Hourglass, Mail, Monitor, Play, Smartphone } from 'lucide-react';
import { useLayoutEffect, useState, type ReactNode } from 'react';
import { useLocale } from '../../contexts/LocaleContext';
import { useAppInstallQr } from '../promo/AppInstallInvite';
import { GLASS, Glow, Showroom, SPRING, useShowroomMotion, type ShowroomStep } from '../showroom/Showroom';
import { APP_INSTALL_ICON } from '../../lib/app-install-copy';
import { appShortLink } from '../../lib/app-links';
import { PILGRIMAGE_COLLAGE_PHOTOS } from '../../lib/pilgrimage-collage-photos';
import {
    daysBetweenUtc,
    getRegistrationFeeDueDate,
} from '../../lib/pilgrimage-payment-deadlines';

interface BookingOnboardingModalProps {
    isOpen: boolean;
    onClose: () => void;
    onShowPayment: () => void;
    bookingCreatedAt?: string | null;
    isRegistrationFeePaid?: boolean;
    isReceiptUnderReview?: boolean;
    isNewAccount?: boolean;
    bookingId: string;
    showAppIntro?: boolean;
    forceAppIntro?: boolean;
}

export const bookingAppIntroKey = (bookingId: string) => `garabandal-booking-app-intro:v1:${bookingId}`;

const LONG_DATE = {
    pt: new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'long', timeZone: 'UTC' }),
    en: new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' }),
};
const SHORT_DATE = {
    pt: new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', timeZone: 'UTC' }),
    en: new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: '2-digit', timeZone: 'UTC' }),
};

const COPY = {
    pt: {
        dialogTitle: 'Sua inscrição foi recebida',
        next: 'Continuar',
        back: 'Voltar',
        close: 'Fechar',
        payNowTop: 'Pagar agora',
        progress: (n: number, total: number) => `Passo ${n} de ${total}`,
        newAccount: 'Criamos sua conta com o email da inscrição.',
        pass: {
            label: 'Peregrinação',
            received: 'Inscrição recebida',
            payBy: 'Pague a taxa até',
            paid: 'Taxa paga',
            review: 'Comprovante em análise',
            daysLeft: (d: number) => d === 0 ? 'Último dia' : d === 1 ? 'Falta 1 dia' : `Faltam ${d} dias`,
            overdue: 'Prazo terminado',
        },
        received: {
            kicker: 'Inscrição recebida',
            title: 'Falta só garantir sua vaga',
            overdueTitle: 'O prazo de 5 dias terminou',
            text: 'Pague a taxa de inscrição até 5 dias depois da inscrição. Até lá, a vaga ainda não está garantida.',
        },
        paid: {
            kicker: 'Taxa de inscrição paga',
            title: 'Sua vaga está garantida',
            text: 'As próximas parcelas são pagas por você, uma de cada vez. Veja como.',
        },
        review: {
            kicker: 'Comprovante recebido',
            title: 'Estamos validando seu pagamento',
            text: 'Não faça nem envie o mesmo pagamento de novo enquanto ele estiver em análise.',
        },
        how: {
            kicker: 'Como pagar',
            title: 'Três passos simples',
            steps: [
                ['Confira o valor', 'O valor em destaque é o que você paga agora.'],
                ['Escolha como pagar', 'Online, ou por transferência bancária.'],
                ['Transferência? Envie o comprovante', 'Sem comprovante não conseguimos validar.'],
            ],
            video: 'Ver em vídeo',
            videoLength: '25 s',
            videoFallback: 'Seu navegador não consegue reproduzir este vídeo.',
        },
        app: {
            kicker: 'Garabandal+',
            title: 'Sua peregrinação no celular',
            text: 'Inscrição, pagamentos e prazos sempre à mão. Entre com o email da inscrição.',
            cta: 'Instalar para continuar',
            qr: 'Aponte a câmera do celular',
            qrAlt: 'Código QR para instalar Garabandal+',
        },
        ways: {
            kicker: 'Próximas parcelas',
            title: 'Como voltar para pagar',
            text: 'Não há cobrança automática. Escolha um destes caminhos:',
            fastest: 'Mais fácil',
            items: [
                ['Pelo email', 'Abra o email da inscrição e toque no botão de pagamento. Não achou? Veja em Spam ou Promoções.'],
                ['Pelo app Garabandal+', 'Entre com o email da inscrição → Peregrinações → sua reserva → Pagar agora.'],
                ['Pelo site', 'Entre com o mesmo email → Menu → Minhas inscrições → Pagar agora.'],
            ],
            installApp: 'Instalar o app',
            openSite: 'Abrir Minhas inscrições',
            sitePath: '/peregrinacoes/minhas-inscricoes',
            payNow: 'Pagar a taxa agora',
            payLater: (date: string | null) => date ? `Pagar depois · até ${date}` : 'Pagar depois',
            viewPayments: 'Ver meus pagamentos',
            understood: 'Entendi',
        },
    },
    en: {
        dialogTitle: 'Your registration was received',
        next: 'Continue',
        back: 'Back',
        close: 'Close',
        payNowTop: 'Pay now',
        progress: (n: number, total: number) => `Step ${n} of ${total}`,
        newAccount: 'We created your account with your registration email.',
        pass: {
            label: 'Pilgrimage',
            received: 'Registration received',
            payBy: 'Pay the fee by',
            paid: 'Fee paid',
            review: 'Receipt under review',
            daysLeft: (d: number) => d === 0 ? 'Last day' : d === 1 ? '1 day left' : `${d} days left`,
            overdue: 'Deadline passed',
        },
        received: {
            kicker: 'Registration received',
            title: 'Now secure your place',
            overdueTitle: 'The 5-day deadline has passed',
            text: 'Pay the registration fee within 5 days of registering. Until then, your place is not yet secured.',
        },
        paid: {
            kicker: 'Registration fee paid',
            title: 'Your place is secured',
            text: 'You pay each remaining installment yourself, one at a time. Here is how.',
        },
        review: {
            kicker: 'Receipt received',
            title: 'We are checking your payment',
            text: 'Do not make or send the same payment again while it is under review.',
        },
        how: {
            kicker: 'How to pay',
            title: 'Three simple steps',
            steps: [
                ['Check the amount', 'The highlighted amount is what you pay now.'],
                ['Choose how to pay', 'Online, or by bank transfer.'],
                ['Bank transfer? Send the receipt', 'Without it we cannot confirm your payment.'],
            ],
            video: 'Watch the video',
            videoLength: '25 s',
            videoFallback: 'Your browser cannot play this video.',
        },
        app: {
            kicker: 'Garabandal+',
            title: 'Your pilgrimage on your phone',
            text: 'Your booking, payments and deadlines always at hand. Sign in with your registration email.',
            cta: 'Install to continue',
            qr: 'Point your phone camera',
            qrAlt: 'QR code to install Garabandal+',
        },
        ways: {
            kicker: 'Next installments',
            title: 'How to come back and pay',
            text: 'There are no automatic charges. Pick one of these ways:',
            fastest: 'Easiest',
            items: [
                ['By email', 'Open your registration email and tap the payment button. Can’t find it? Check Spam or Promotions.'],
                ['In the Garabandal+ app', 'Sign in with your registration email → Pilgrimages → your booking → Pay now.'],
                ['On the website', 'Sign in with the same email → Menu → My Registrations → Pay now.'],
            ],
            installApp: 'Install the app',
            openSite: 'Open My Registrations',
            sitePath: '/en/my-registrations',
            payNow: 'Pay the fee now',
            payLater: (date: string | null) => date ? `Pay later · by ${date}` : 'Pay later',
            viewPayments: 'View my payments',
            understood: 'Understood',
        },
    },
} as const;

type Copy = (typeof COPY)['pt' | 'en'];
type PassState = 'due' | 'overdue' | 'paid' | 'review';

export default function BookingOnboardingModal({
    isOpen,
    onClose,
    onShowPayment,
    bookingCreatedAt,
    isRegistrationFeePaid = false,
    isReceiptUnderReview = false,
    isNewAccount = false,
    bookingId,
    showAppIntro = false,
    forceAppIntro = false,
}: BookingOnboardingModalProps) {
    const { locale } = useLocale();
    const lang = locale === 'en' ? 'en' : 'pt';
    const c = COPY[lang];
    const reduceMotion = useShowroomMotion();
    const qr = useAppInstallQr(lang, 'booking_modal');
    const [showInstallStep, setShowInstallStep] = useState(false);

    useLayoutEffect(() => {
        if (!isOpen) return;
        try {
            setShowInstallStep(showAppIntro && (forceAppIntro || localStorage.getItem(bookingAppIntroKey(bookingId)) !== 'seen'));
        } catch {
            setShowInstallStep(showAppIntro);
        }
    }, [bookingId, forceAppIntro, isOpen, showAppIntro]);

    const markAppIntroSeen = () => {
        try { localStorage.setItem(bookingAppIntroKey(bookingId), 'seen'); } catch { /* private mode */ }
        setShowInstallStep(false);
    };

    const continueToPayment = () => {
        if (showInstallStep) markAppIntroSeen();
        onShowPayment();
    };

    const closeModal = () => {
        if (showInstallStep) markAppIntroSeen();
        onClose();
    };

    const dueDateValue = getRegistrationFeeDueDate(bookingCreatedAt);
    const dueDate = dueDateValue ? new Date(dueDateValue) : null;
    const daysLeft = dueDate ? daysBetweenUtc(new Date(), dueDate) : 5;
    const longDue = dueDate ? LONG_DATE[lang].format(dueDate) : null;
    const shortDue = dueDate ? SHORT_DATE[lang].format(dueDate) : null;

    const state: PassState = isReceiptUnderReview ? 'review' : isRegistrationFeePaid ? 'paid' : daysLeft < 0 ? 'overdue' : 'due';
    const canPay = state === 'due' || state === 'overdue';

    const first = state === 'review' ? c.review : state === 'paid' ? c.paid : {
        kicker: c.received.kicker,
        title: state === 'overdue' ? c.received.overdueTitle : c.received.title,
        text: c.received.text,
    };

    const steps: ShowroomStep[] = [
        {
            id: 'received',
            ...first,
            hero: <PassCard copy={c} state={state} longDue={longDue} daysLeft={daysLeft} reduceMotion={reduceMotion} />,
            ...(isNewAccount ? {
                secondary: null,
                footer: <p className="flex min-h-11 items-center justify-center text-center text-xs text-white/45">{c.newAccount}</p>,
            } : {}),
        },
        {
            id: 'how',
            kicker: c.how.kicker,
            title: c.how.title,
            hero: <HowToPay copy={c} lang={lang} reduceMotion={reduceMotion} />,
        },
    ];

    if (showInstallStep) {
        steps.push({
            id: 'app',
            ...c.app,
            hero: <AppBadge qr={qr} copy={c} reduceMotion={reduceMotion} />,
            primary: { label: c.app.cta, externalHref: appShortLink(lang, 'booking_modal'), advance: true },
        });
    }

    steps.push({
        id: 'ways',
        titleFirst: true,
        kicker: c.ways.kicker,
        title: c.ways.title,
        text: c.ways.text,
        hero: <ReturnWays copy={c} appHref={appShortLink(lang, 'booking_modal_ways')} reduceMotion={reduceMotion} />,
        primary: canPay
            ? { label: c.ways.payNow, onClick: continueToPayment }
            : { label: state === 'review' ? c.ways.understood : c.ways.viewPayments, onClick: continueToPayment },
        secondary: canPay ? { label: c.ways.payLater(shortDue), onClick: closeModal } : null,
    });

    return (
        <Dialog open={isOpen} onClose={closeModal} className="relative z-[210]">
            <div className="fixed inset-0 bg-[#02050c]/80 backdrop-blur-sm" aria-hidden="true" />
            <div className="fixed inset-0 flex items-stretch justify-center md:items-center md:p-6">
                <Dialog.Panel className="h-[100dvh] w-full overflow-hidden bg-[#060a14] md:h-[min(820px,92dvh)] md:max-w-[440px] md:rounded-[32px] md:shadow-[0_40px_120px_-30px_rgba(53,99,233,0.45)] md:ring-1 md:ring-white/10">
                    <Dialog.Title className="sr-only">{c.dialogTitle}</Dialog.Title>
                    <Showroom
                        steps={steps}
                        ariaLabel={c.dialogTitle}
                        labels={{ next: c.next, back: c.back, progress: c.progress }}
                        layout="fill"
                        lockScroll={false}
                        collage={PILGRIMAGE_COLLAGE_PHOTOS}
                        topAction={(_, isLast) => isLast
                            ? { label: c.close, onClick: closeModal, icon: 'close' }
                            : canPay
                                ? { label: c.payNowTop, onClick: continueToPayment }
                                : { label: c.close, onClick: closeModal }}
                    />
                </Dialog.Panel>
            </div>
        </Dialog>
    );
}

/* -------------------------------------------------------------------------- */
/*                                Step visuals                                */
/* -------------------------------------------------------------------------- */

function PassCard({ copy, state, longDue, daysLeft, reduceMotion }: {
    copy: Copy; state: PassState; longDue: string | null; daysLeft: number; reduceMotion: boolean;
}) {
    const p = copy.pass;
    const status = state === 'paid' ? p.paid : state === 'review' ? p.review : p.received;
    const StatusIcon = state === 'review' ? Hourglass : Check;
    const pill = state === 'overdue'
        ? { icon: AlertTriangle, label: p.overdue, tone: 'bg-[#ff6b6b]/20 text-[#ffb4b4]' }
        : state === 'due'
            ? { icon: Clock, label: p.daysLeft(Math.max(0, daysLeft)), tone: 'bg-white/15 text-white' }
            : null;

    return (
        <div className="w-full max-w-[340px] px-1 [perspective:1200px]">
            <motion.div
                initial={reduceMotion ? false : { rotateX: 24, rotateZ: -4, y: 24, opacity: 0 }}
                animate={{ rotateX: 6, rotateZ: -2, y: 0, opacity: 1 }}
                transition={{ ...SPRING, delay: 0.08 }}
                className="relative isolate flex min-h-[188px] w-full flex-col justify-between gap-7 overflow-hidden rounded-[22px] border border-white/20 bg-[linear-gradient(135deg,#2f6fe8_0%,#1b3f9e_48%,#0d1c4d_100%)] p-[clamp(16px,5vw,20px)] shadow-[0_40px_80px_-30px_rgba(53,99,233,0.8)] [backface-visibility:hidden] sm:min-h-[212px]"
            >
                <div aria-hidden="true" className="absolute -right-16 -top-20 -z-10 h-56 w-56 rounded-full bg-white/15 blur-2xl" />
                <div aria-hidden="true" className="absolute inset-0 -z-10 bg-[linear-gradient(115deg,transparent_35%,rgba(255,255,255,0.18)_50%,transparent_65%)]" />
                {/* Ticket notches */}
                <span aria-hidden="true" className="absolute -left-3 top-[54%] h-6 w-6 rounded-full bg-[#060a14]" />
                <span aria-hidden="true" className="absolute -right-3 top-[54%] h-6 w-6 rounded-full bg-[#060a14]" />

                <div className="flex items-center justify-between gap-3">
                    <span className="text-[11px] font-medium uppercase tracking-[0.14em] text-white/60">{p.label}</span>
                    <span className="flex items-center gap-1.5 whitespace-nowrap rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-semibold">
                        <StatusIcon className="h-3 w-3" aria-hidden="true" strokeWidth={3} />
                        {status}
                    </span>
                </div>

                <div className="border-t border-dashed border-white/25 pt-4">
                    {state === 'paid' || state === 'review' ? (
                        <p className="flex items-center gap-2.5 text-[clamp(22px,7vw,28px)] font-semibold leading-tight tracking-[-0.02em]">
                            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white text-[#1b3f9e]">
                                <StatusIcon className="h-5 w-5" aria-hidden="true" strokeWidth={3} />
                            </span>
                            {status}
                        </p>
                    ) : (
                        <div className="flex items-end justify-between gap-3">
                            <div className="min-w-0">
                                <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-white/60">{p.payBy}</p>
                                <p className="mt-1 text-[clamp(22px,7vw,28px)] font-semibold leading-none tracking-[-0.02em]">
                                    {longDue ?? '—'}
                                </p>
                            </div>
                            {pill && (
                                <span className={`flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-semibold ${pill.tone}`}>
                                    <pill.icon className="h-3 w-3" aria-hidden="true" strokeWidth={2.5} />
                                    {pill.label}
                                </span>
                            )}
                        </div>
                    )}
                </div>
            </motion.div>
        </div>
    );
}

function Rows({ children }: { children: ReactNode }) {
    return <ol className={`w-full divide-y divide-white/10 text-left ${GLASS}`}>{children}</ol>;
}

function Row({ index, lead, title, text, badge, action, reduceMotion }: {
    index: number; lead: ReactNode; title: string; text: string; badge?: string; action?: ReactNode; reduceMotion: boolean;
}) {
    return (
        <motion.li
            initial={reduceMotion ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ ...SPRING, delay: 0.05 + index * 0.06 }}
            className="flex items-start gap-3.5 px-4 py-3.5"
        >
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/10 text-[14px] font-semibold text-[#80c0fc]">
                {lead}
            </span>
            <span className="min-w-0 pt-0.5">
                <span className="flex flex-wrap items-center gap-2 text-[15px] font-semibold leading-snug tracking-[-0.01em]">
                    {title}
                    {badge && <span className="rounded-full bg-[#3563e9] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide">{badge}</span>}
                </span>
                <span className="mt-0.5 block text-[14px] leading-snug text-white/60">{text}</span>
                {action}
            </span>
        </motion.li>
    );
}

function HowToPay({ copy, lang, reduceMotion }: { copy: Copy; lang: 'pt' | 'en'; reduceMotion: boolean }) {
    const [video, setVideo] = useState(false);
    const src = lang === 'en' ? '/videos/tutorial-payments-en.mp4' : '/videos/tutorial-pagamentos-pt.mp4';
    const poster = lang === 'en' ? '/videos/tutorial-payments-en.jpg' : '/videos/tutorial-pagamentos-pt.jpg';

    if (video) {
        return (
            <video
                key={src}
                controls
                autoPlay
                playsInline
                poster={poster}
                className="max-h-[min(52svh,460px)] w-auto max-w-full rounded-[22px] bg-black ring-1 ring-white/15"
            >
                <source src={src} type="video/mp4" />
                {copy.how.videoFallback}
            </video>
        );
    }

    return (
        <div className="flex w-full flex-col items-center gap-4">
            <Rows>
                {copy.how.steps.map(([title, text], i) => (
                    <Row key={title} index={i} lead={i + 1} title={title} text={text} reduceMotion={reduceMotion} />
                ))}
            </Rows>
            <button
                type="button"
                onClick={() => setVideo(true)}
                className="flex min-h-11 items-center gap-2.5 rounded-full border border-white/12 bg-white/[0.07] py-1.5 pl-1.5 pr-4 text-[14px] font-medium backdrop-blur transition-colors hover:bg-white/12 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#80c0fc]"
            >
                <span className="grid h-8 w-8 place-items-center rounded-full bg-white text-[#0b1220]">
                    <Play className="ml-0.5 h-3.5 w-3.5 fill-current" aria-hidden="true" />
                </span>
                {copy.how.video}
                <span className="text-white/45">· {copy.how.videoLength}</span>
            </button>
        </div>
    );
}

const ROW_LINK = 'mt-2 inline-flex min-h-9 items-center gap-1.5 rounded-full bg-white/10 px-3 text-[13px] font-semibold text-white transition-colors hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#80c0fc]';

function ReturnWays({ copy, appHref, reduceMotion }: { copy: Copy; appHref: string; reduceMotion: boolean }) {
    const icons = [Mail, Smartphone, Monitor];
    const actions = [
        null,
        <a key="app" href={appHref} target="_blank" rel="noopener noreferrer" className={ROW_LINK}>
            {copy.ways.installApp}
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
        </a>,
        <Link key="site" href={copy.ways.sitePath} className={ROW_LINK}>{copy.ways.openSite}</Link>,
    ];
    return (
        <Rows>
            {copy.ways.items.map(([title, text], i) => {
                const Icon = icons[i];
                return (
                    <Row
                        key={title}
                        index={i}
                        lead={<Icon className="h-[18px] w-[18px]" aria-hidden="true" strokeWidth={1.8} />}
                        title={title}
                        text={text}
                        badge={i === 0 ? copy.ways.fastest : undefined}
                        action={actions[i]}
                        reduceMotion={reduceMotion}
                    />
                );
            })}
        </Rows>
    );
}

function AppBadge({ qr, copy, reduceMotion }: { qr: string | null; copy: Copy; reduceMotion: boolean }) {
    return (
        <div className="flex flex-col items-center gap-6">
            <motion.div
                initial={reduceMotion ? false : { scale: 0.85, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ ...SPRING, delay: 0.05 }}
            >
                <Glow color="rgba(53,99,233,0.55)">
                    <Image src={APP_INSTALL_ICON} alt="" width={112} height={112} className="h-28 w-28 rounded-[30px] shadow-2xl ring-1 ring-white/20" />
                </Glow>
            </motion.div>
            {qr && (
                <figure className={`flex items-center gap-3 p-2.5 pr-4 ${GLASS}`}>
                    <Image src={qr} width={72} height={72} unoptimized alt={copy.app.qrAlt} className="rounded-lg" />
                    <figcaption className="max-w-[16ch] text-[13px] leading-snug text-white/70">{copy.app.qr}</figcaption>
                </figure>
            )}
        </div>
    );
}
