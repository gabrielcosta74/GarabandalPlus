"use client";

import { Check, Loader2 } from 'lucide-react';
import { shortName } from './TripInfoPanel';
import base from './booking.module.css';
import s from './pass.module.css';

export type PilgrimPass = {
    id: string;
    status: 'active' | 'revoked';
    issued_at: string;
    pilgrim: {
        id: string;
        full_name: string;
        email?: string | null;
        phone?: string | null;
        room_type?: string | null;
        flight_option?: string | null;
    };
    qrSvg: string;
    qrPayload: string;
};

/** O que o passe diz da viagem, já escrito na língua da página. */
export type PassTrip = {
    title: string;
    dates: string | null;
    photo: string | null;
    meet: { when: string | null; place: string } | null;
};

export type PassesProps = {
    isEn: boolean;
    trip: PassTrip;
    passes: PilgrimPass[];
    message: string | null;
    activeIndex: number;
    onSelect: (index: number) => void;
};

/** O passe de cada pessoa. Com `reveal`, o código aparece com animação. */
export function PilgrimPasses({ isEn, trip, passes, message, activeIndex, onSelect, reveal }: PassesProps & { reveal?: boolean }) {
    const t = (pt: string, en: string) => (isEn ? en : pt);
    const pass = passes[activeIndex] || passes[0];

    return (
        <div className={s.passes} data-reveal={reveal || undefined}>
            {passes.length > 1 && (
                <div className={base.people}>
                    {passes.map((item, index) => (
                        <button key={item.id} type="button" aria-pressed={item === pass} onClick={() => onSelect(index)}>
                            {shortName(item.pilgrim.full_name) || t('Peregrino', 'Pilgrim')}
                        </button>
                    ))}
                </div>
            )}
            <article className={s.card}>
                <div className={s.trip}>
                    <div className={s.photo}>
                        {/* As fotografias do roteiro vêm de vários sites, fora do que o next/image aceita. */}
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        {trip.photo && <img src={trip.photo} alt="" decoding="async" referrerPolicy="no-referrer" onError={(event) => { event.currentTarget.hidden = true; }} />}
                        <div>
                            <h3>{trip.title}</h3>
                            {trip.dates && <p>{trip.dates}</p>}
                        </div>
                    </div>
                    {trip.meet && (
                        <dl>
                            <div><dt>{t('Encontro', 'Meeting point')}</dt><dd>{trip.meet.place}</dd></div>
                            {trip.meet.when && <div><dt>{t('Hora', 'Time')}</dt><dd>{trip.meet.when}</dd></div>}
                        </dl>
                    )}
                </div>
                <div className={s.code}>
                    {pass ? (
                        <>
                            <div key={pass.id} className={s.qr} role="img" aria-label={t(`QR code de ${pass.pilgrim.full_name}`, `QR code for ${pass.pilgrim.full_name}`)} dangerouslySetInnerHTML={{ __html: pass.qrSvg }} />
                            <b>{pass.pilgrim.full_name}</b>
                            <p>{t('Mostra este código ao entrar no autocarro.', 'Show this code when boarding the bus.')}</p>
                        </>
                    ) : message ? (
                        <p className={s.wait}>{message}</p>
                    ) : (
                        <p className={s.wait} role="status"><Loader2 size={24} className={base.spin} />{t('A preparar o teu passe…', 'Preparing your pass…')}</p>
                    )}
                </div>
            </article>
        </div>
    );
}

/** Só depois de tudo pago: a boa notícia e o código para entrar no autocarro. */
export default function PilgrimPassPanel({ loading, onRefresh, ...passes }: PassesProps & { loading: boolean; onRefresh: () => void }) {
    const t = (pt: string, en: string) => (passes.isEn ? en : pt);

    return (
        <section className={s.panel}>
            <h2><span className={base.ok}><Check size={18} strokeWidth={3.5} /></span>{t('Está tudo pago', 'All paid')}</h2>
            <PilgrimPasses {...passes} message={loading ? null : passes.message} />
            <button type="button" className={base.link} onClick={onRefresh} disabled={loading}>{t('Atualizar passe', 'Refresh pass')}</button>
        </section>
    );
}
