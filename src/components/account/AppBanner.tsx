"use client";

import { useSiteLocale } from '../../contexts/LocaleContext';
import { useEffect, useState } from 'react';
import Image from 'next/image';
import { captureAnalyticsEvent } from '../../lib/analytics';
import { appShortLink } from '../../lib/app-links';
import base from '../booking/booking.module.css';
import s from './app.module.css';

/** A app Garabandal+. `/app` leva cada telemóvel à sua loja; no computador, o código QR passa-a para o telemóvel. */
export default function AppBanner({ isEn }: { isEn: boolean }) {
    const isEs = useSiteLocale().locale === 'es';
    const t = (pt: string, en: string, es: string) => isEs ? es : isEn ? en : pt;
    const [qr, setQr] = useState<string | null>(null);

    useEffect(() => {
        if (!window.matchMedia('(min-width: 1024px)').matches) return;
        let gone = false;
        import('qrcode')
            .then((QR) => QR.toDataURL(appShortLink(isEn ? 'en' : 'pt', 'profile_qr'), { margin: 1, width: 288, color: { dark: '#0F1B33', light: '#FFFFFF' } }))
            .then((url) => { if (!gone) setQr(url); }, () => { /* fica o botão */ });
        return () => { gone = true; };
    }, [isEn]);

    return (
        <section className={s.app} aria-labelledby="app-banner">
            <Image src="/images/app/screen-complete.webp" alt="" fill sizes="(max-width: 767px) 100vw, 460px" className={s.phones} />
            <div className={s.words}>
                <Image src="/images/app-icon-512.png" alt="" width={56} height={56} className={s.icon} />
                <h2 id="app-banner">{t('Leva o Garabandal+ contigo', 'Take Garabandal+ with you', 'Lleva Garabandal+ contigo')}</h2>
                <p>{t('Orações, novenas e a liturgia do dia, no teu telemóvel.', 'Prayers, novenas and the daily liturgy, on your phone.', 'Oraciones, novenas y la liturgia del día en tu móvil.')}</p>
                {qr && (
                    <div className={s.scan}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={qr} alt={t('Código QR para descarregar a app Garabandal+', 'QR code to download the Garabandal+ app', 'Código QR para descargar Garabandal+')} width={112} height={112} />
                        <span>{t('Aponta a câmara do telemóvel para descarregar.', 'Point your phone camera here to download.', 'Apunta con la cámara del móvil para descargarla.')}</span>
                    </div>
                )}
                <a
                    href={t('/app?src=profile', '/en/app?src=profile', '/app?src=profile')}
                    data-qr={!!qr}
                    className={`${base.solid} ${s.go}`}
                    onClick={() => captureAnalyticsEvent('app_promo_click', { store: 'auto', platform: 'profile' })}
                >
                    {t('Descarregar a app', 'Download the app', 'Descargar la aplicación')}
                </a>
            </div>
        </section>
    );
}
