'use client';

import { useSiteLocale } from '../../../contexts/LocaleContext';
import { MONTHLY_PATH } from '../../../lib/donation-monthly';
import type { ReactNode } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { MotionConfig, motion } from 'framer-motion';
import { CONTAINER, H2_CLASS, Section, TextLink } from '../../home/ui';
import { BankCard } from '../flow/BankCard';
import { MONTHLY_VISIBLE } from '../flow/types';
import { COPY, formatAmount, type DonationProgress } from './content';
import HouseComparison from './HouseComparison';
import HouseFilm from './HouseFilm';
import styles from './landing.module.css';

/** O mesmo contacto do rodapé. */
const CONTACT_EMAIL = 'geral@apostoladodegarabandal.com';
const BODY = 'text-lg leading-relaxed text-muted';

function Reveal({ children, className }: { children: ReactNode; className?: string }) {
    return (
        <motion.div
            initial={{ y: 28 }}
            whileInView={{ y: 0 }}
            viewport={{ once: true, margin: '0px 0px -10% 0px' }}
            transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
            className={className}
        >
            {children}
        </motion.div>
    );
}

/**
 * Página de doações. É só apresentação: «Doar» chama `onDonate`, e o valor e o
 * pagamento ficam todos no DonationFlow.
 */
export default function DonationLanding({
    isEn,
    progress,
    modalOpen,
    onDonate,
    onDonateMonthly,
}: {
    isEn: boolean;
    progress: DonationProgress;
    modalOpen: boolean;
    onDonate: () => void;
    /** Abre o DonationFlow já em «Todos os meses». */
    onDonateMonthly: () => void;
}) {
    const { locale } = useSiteLocale();
    const copy = COPY[locale];
    const percent = progress.goal > 0 ? Math.min(100, Math.round((progress.raised / progress.goal) * 100)) : 0;

    return (
        <MotionConfig reducedMotion="user">
            {/* O apelo escreve-se no céu da fotografia; a casa fica inteira por baixo. */}
            <section aria-labelledby="donation-title" className={styles.hero}>
                <div className={styles.photo}>
                    <Image src="/images/casaantes2.webp" alt={copy.hero.alt} fill preload sizes="(min-width: 1024px) 100vw, 116vw" className="object-cover" />
                </div>
                <div className={styles.intro}>
                    <h1 id="donation-title" className="text-[clamp(3rem,1.9rem+4.6vw,6rem)] font-semibold leading-[1] tracking-[-0.045em] text-balance">{copy.hero.title}</h1>
                    <p className="mt-5 max-w-[36rem] text-lg font-medium leading-relaxed text-pretty lg:text-xl lg:leading-relaxed">{copy.hero.text}</p>
                    {/* No telemóvel, «Doar» é o botão fixo no ecrã; aqui fica só o mensal. */}
                    <div className="mt-7 flex flex-wrap items-center gap-4 lg:justify-center">
                        <button
                            type="button"
                            onClick={onDonate}
                            className="hidden h-16 min-w-56 cursor-pointer rounded-full bg-white px-12 text-ink transition-[background-color,transform] duration-200 hover:bg-white/90 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white active:scale-[0.98] lg:block"
                        >
                            <span className="text-lg font-semibold tracking-[-0.015em]">{copy.give.button}</span>
                        </button>
                        {MONTHLY_VISIBLE && (
                            <button type="button" onClick={onDonateMonthly} className={styles.monthlyLink}>
                                <BankCard className="w-9 shrink-0" />
                                <span className="text-[17px] font-semibold tracking-[-0.015em] lg:text-lg">{copy.monthly.button}</span>
                            </button>
                        )}
                    </div>
                </div>
            </section>

            <HouseFilm copy={copy} onDonate={onDonate} />

            <Section labelledBy="donation-progress">
                <div className="mb-10 grid gap-5 md:mb-14 lg:grid-cols-2 lg:items-end lg:gap-16">
                    <h2 id="donation-progress" className={`${H2_CLASS} max-w-[14ch]`}>{copy.progress.title(percent)}</h2>
                    <p className={`${BODY} max-w-xl`}>{copy.progress.text}</p>
                </div>
                <HouseComparison percent={percent} copy={copy} />
                <dl className="mt-12 grid gap-8 border-t border-line pt-8 sm:grid-cols-3">
                    {[
                        [copy.progress.raised, formatAmount(Math.floor(progress.raised), isEn)],
                        [copy.progress.goal, formatAmount(progress.goal, isEn)],
                        ...(progress.count ? [[copy.progress.count, String(progress.count)]] : []),
                    ].map(([label, figure]) => (
                        <div key={label} className="flex flex-col-reverse">
                            <dt className="mt-2 text-base text-muted">{label}</dt>
                            <dd className="text-[clamp(2.25rem,1.6rem+2vw,3.5rem)] font-semibold leading-none tracking-[-0.04em] tabular-nums">{figure}</dd>
                        </div>
                    ))}
                </dl>
            </Section>

            {MONTHLY_VISIBLE && (
                <section aria-labelledby="donation-monthly" className={`${styles.closing} py-20 text-white md:py-28`}>
                    <div className={`${CONTAINER} grid gap-12 lg:grid-cols-2 lg:items-center lg:gap-20`}>
                        <Reveal>
                            <h2 id="donation-monthly" className={`${H2_CLASS} max-w-[14ch]`}>{copy.monthly.title}</h2>
                            <p className="mt-5 max-w-md text-lg font-medium leading-relaxed text-pretty">{copy.monthly.text}</p>
                        </Reveal>
                        <div>
                            <ol className="border-t border-white/25">
                                {copy.monthly.steps.map(([title, text], index) => (
                                    <li key={title} className="flex gap-5 border-b border-white/25 py-5">
                                        <span className="w-5 shrink-0 text-[17px] font-semibold tabular-nums" aria-hidden>{index + 1}</span>
                                        <div>
                                            <p className="text-[17px] font-semibold tracking-[-0.01em]">{title}</p>
                                            <p className="mt-1 text-[17px] leading-relaxed text-white/90">{text}</p>
                                        </div>
                                    </li>
                                ))}
                            </ol>
                            <button
                                type="button"
                                onClick={onDonateMonthly}
                                className="mt-8 flex h-16 w-full cursor-pointer items-center justify-center gap-3.5 rounded-full bg-white px-10 text-ink transition-[background-color,transform] duration-200 hover:bg-white/90 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white active:scale-[0.98] sm:w-auto"
                            >
                                <BankCard className="w-10 shrink-0" />
                                <span className="text-lg font-semibold tracking-[-0.015em]">{copy.monthly.button}</span>
                            </button>
                            <p className="mt-6 text-[17px] leading-relaxed">
                                {copy.monthly.already}{' '}
                                <Link href={locale === 'es' ? '/es/donaciones/mensual' : MONTHLY_PATH[isEn ? 'en' : 'pt']} className="font-semibold underline decoration-white/50 underline-offset-[6px] transition-colors hover:decoration-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">{copy.monthly.manage}</Link>
                            </p>
                        </div>
                    </div>
                </section>
            )}

            <Section tone="paper" labelledBy="donation-works">
                <div className="grid gap-10 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:gap-20">
                    <Reveal>
                        <h2 id="donation-works" className={`${H2_CLASS} max-w-[12ch]`}>{copy.works.title}</h2>
                        <p className={`${BODY} mt-5 max-w-md`}>{copy.works.text}</p>
                    </Reveal>
                    <dl className="border-t border-ink/10">
                        {copy.works.items.map(([title, text]) => (
                            <div key={title} className="grid gap-1 border-b border-ink/10 py-5 sm:grid-cols-2 sm:gap-8">
                                <dt className="text-[17px] font-semibold tracking-[-0.01em]">{title}</dt>
                                <dd className="text-[17px] leading-relaxed text-muted">{text}</dd>
                            </div>
                        ))}
                    </dl>
                </div>
            </Section>

            <Section labelledBy="donation-people">
                <div className="grid items-center gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,440px)] lg:gap-24">
                    <Reveal>
                        <h2 id="donation-people" className={`${H2_CLASS} max-w-[14ch]`}>{copy.people.title}</h2>
                        <div className={`${BODY} mt-6 max-w-xl space-y-5`}>
                            {copy.people.text.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
                        </div>
                    </Reveal>
                    <div className="relative aspect-[4/5] overflow-hidden rounded-3xl bg-line">
                        <Image src="/images/casaantes1.webp" alt={copy.people.alt} fill sizes="(min-width: 1024px) 440px, 100vw" className="object-cover object-[50%_20%]" />
                    </div>
                </div>
            </Section>

            <Section tone="paper" labelledBy="donation-faq">
                <div className="grid gap-10 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:gap-20">
                    <div>
                        <h2 id="donation-faq" className={H2_CLASS}>{copy.faq.title}</h2>
                        <p className={`${BODY} mt-5 max-w-md`}>{copy.faq.text}</p>
                        <div className="mt-7 flex flex-col items-start gap-4">
                            <a href={`mailto:${CONTACT_EMAIL}`} className="break-all text-lg font-semibold underline decoration-ink/25 underline-offset-[6px] transition-colors hover:decoration-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">{CONTACT_EMAIL}</a>
                            {copy.faq.href && copy.faq.link && <TextLink href={copy.faq.href}>{copy.faq.link}</TextLink>}
                            {MONTHLY_VISIBLE && <TextLink href={locale === 'es' ? '/es/donaciones/mensual' : MONTHLY_PATH[isEn ? 'en' : 'pt']}>{copy.faq.monthly}</TextLink>}
                        </div>
                    </div>
                    <div className="border-t border-ink/10">
                        {[...(MONTHLY_VISIBLE ? copy.monthly.faq : []), ...copy.faq.items].map(([question, answer]) => (
                            <details key={question} name="donation-faq" className={`${styles.faq} border-b border-ink/10`}>
                                <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-6 text-lg font-semibold tracking-[-0.015em] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand [&::-webkit-details-marker]:hidden">
                                    {question}
                                    <svg viewBox="0 0 16 16" className={`${styles.plus} h-4 w-4 shrink-0`} fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" aria-hidden><path d="M8 2v12M2 8h12" /></svg>
                                </summary>
                                <p className="max-w-[60ch] pb-7 text-[17px] leading-relaxed text-muted">{answer}</p>
                            </details>
                        ))}
                    </div>
                </div>
            </Section>

            <section aria-labelledby="donation-closing" className={`${styles.closing} py-24 text-center text-white md:py-32`}>
                <div className={CONTAINER}>
                    <h2 id="donation-closing" className="text-[clamp(2.5rem,1.6rem+3.6vw,4.5rem)] font-semibold leading-[1.04] tracking-[-0.04em]">{copy.closing.title}</h2>
                    <p className="mx-auto mt-5 max-w-[32rem] text-lg font-medium leading-relaxed text-pretty sm:text-xl">{copy.closing.text}</p>
                    <button
                        type="button"
                        onClick={onDonate}
                        className="mt-9 h-16 min-w-56 cursor-pointer rounded-full bg-white px-12 text-ink transition-[background-color,transform] duration-200 hover:bg-white/90 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white active:scale-[0.98]"
                    >
                        <span className="text-lg font-semibold tracking-[-0.015em]">{copy.give.button}</span>
                    </button>
                </div>
            </section>

            {/* Sempre à vista. Telemóvel: acima da MobileBottomNav e à esquerda do WhatsApp. */}
            {!modalOpen && (
                <div className={styles.float}>
                    <div className="hidden min-w-0 lg:block">
                        <p className="whitespace-nowrap text-[15px] font-semibold tracking-[-0.01em] tabular-nums">{copy.give.float(percent)}</p>
                        <div className="mt-2 h-1 w-40 overflow-hidden rounded-full bg-ink/10">
                            <div style={{ width: `${percent}%` }} className="h-full rounded-full bg-brand" />
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onDonate}
                        className="h-14 w-full cursor-pointer rounded-full bg-brand px-8 text-white transition-[background-color,transform] duration-200 hover:bg-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand active:scale-[0.98] lg:h-12 lg:w-auto"
                    >
                        <span className="whitespace-nowrap text-[17px] font-semibold tracking-[-0.01em] lg:text-base">{copy.give.button}</span>
                    </button>
                </div>
            )}
        </MotionConfig>
    );
}
