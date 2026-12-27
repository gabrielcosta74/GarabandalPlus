"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import DonationFlow from '../../components/donations/flow/DonationFlow';
import DonationLanding from '../../components/donations/page/DonationLanding';
import PaymentReturn from '../../components/donations/thanks/PaymentReturn';
import type { Frequency } from '../../components/donations/flow/types';
import type { DonationProgress } from '../../components/donations/page/content';
import { useLocale } from '../../contexts/LocaleContext';
import { captureAnalyticsEvent } from '../../lib/analytics';
import {
    attributionFromParams,
    initialAmountFromParams,
    saveAttribution,
    type AppDonationAttribution,
} from '../../lib/app-donation-attribution';

const NO_PARAMS = new URLSearchParams();

/**
 * Lê os parâmetros do URL dentro do seu próprio Suspense. Assim o resto da
 * página vem já desenhado no HTML, em vez de esperar pelo JavaScript.
 */
function SearchParamsReader({ onRead }: { onRead: (params: URLSearchParams) => void }) {
    const params = useSearchParams();
    useEffect(() => {
        onRead(new URLSearchParams(params.toString()));
    }, [onRead, params]);
    return null;
}

export default function DonationsClient({ initialProgress }: { initialProgress: DonationProgress }) {
    const { locale } = useLocale();
    const isEn = locale === 'en';
    const [progress, setProgress] = useState<DonationProgress>(initialProgress);
    const [modalOpen, setModalOpen] = useState(false);
    const [initialAmount, setInitialAmount] = useState<number | null>(null);
    const [initialFrequency, setInitialFrequency] = useState<Frequency>('once');
    const [appAttribution, setAppAttribution] = useState<AppDonationAttribution | null>(null);
    const handledDonationLinkRef = useRef(false);
    const [searchParams, setSearchParams] = useState<URLSearchParams>(NO_PARAMS);

    const loadProgress = useCallback(async () => {
        try {
            const res = await fetch('/api/donations/meta', { cache: 'no-store' });
            if (!res.ok) return;
            const data = await res.json();
            setProgress({ goal: Number(data.goal || 0), raised: Number(data.raised || 0), count: data.donationsCount ?? null });
        } catch {
            setProgress((prev) => prev);
        }
    }, []);

    useEffect(() => {
        loadProgress();
    }, [loadProgress]);

    useEffect(() => {
        if (handledDonationLinkRef.current || searchParams.get('donate') !== '1') return;
        handledDonationLinkRef.current = true;
        // A app pode trazer o valor escolhido e uma referência do pedido.
        const attribution = attributionFromParams(searchParams);
        if (attribution) {
            saveAttribution(attribution);
            setAppAttribution(attribution);
        }
        setInitialAmount(initialAmountFromParams(searchParams));
        // `/donations?donate=1&frequency=monthly` abre já em «Todos os meses».
        setInitialFrequency(searchParams.get('frequency') === 'monthly' ? 'monthly' : 'once');
        setModalOpen(true);
        captureAnalyticsEvent('donation_modal_opened_from_link', {
            locale,
            source: searchParams.get('source') || 'direct-link',
        });
    }, [locale, searchParams]);

    const open = (frequency: Frequency) => {
        setInitialAmount(null);
        setInitialFrequency(frequency);
        setModalOpen(true);
    };
    const openModal = () => open('once');

    return (
        <main className="home-page min-h-screen bg-white text-ink">
            <Suspense fallback={null}>
                <SearchParamsReader onRead={setSearchParams} />
            </Suspense>
            <PaymentReturn isEn={isEn} params={searchParams} onPaid={loadProgress} onRetry={openModal} />

            <DonationLanding isEn={isEn} progress={progress} modalOpen={modalOpen} onDonate={openModal} onDonateMonthly={() => open('monthly')} />

            <DonationFlow
                isEn={isEn}
                appAttribution={appAttribution}
                initialAmount={initialAmount}
                initialFrequency={initialFrequency}
                isOpen={modalOpen}
                onClose={() => setModalOpen(false)}
            />
        </main>
    );
}
