"use client";

import Link from 'next/link';
import { ChevronRight, MapPin } from 'lucide-react';
import { todayCivilTimestamp } from '../../lib/utils';
import base from '../booking/booking.module.css';
import { Empty } from './AccountFrame';
import { civilDate, money } from './format';
import { amountLeft, isCancelledTrip, tripHref, tripStart, upcomingTrips, type Trip } from './trips';
import s from './area.module.css';

export function TripsView({ isEn, trips }: { isEn: boolean; trips: Trip[] }) {
    const t = (pt: string, en: string) => (isEn ? en : pt);
    const today = todayCivilTimestamp();
    const ahead = upcomingTrips(trips);
    const [next, ...later] = ahead;
    const past = trips.filter((trip) => !ahead.includes(trip)).sort((a, b) => tripStart(b) - tripStart(a));

    if (!trips.length) {
        return (
            <Empty
                icon={MapPin}
                title={t('Ainda não tens peregrinações', 'You have no pilgrimages yet')}
                text={t('Quando te inscreveres, encontras aqui a viagem e os pagamentos.', 'Once you register, your trip and payments will be here.')}
                href={t('/peregrinacoes', '/en/pilgrimages')}
                action={t('Ver as peregrinações', 'See the pilgrimages')}
            />
        );
    }

    const list = (title: string, items: Trip[]) => items.length > 0 && (
        <section className={`${s.section} ${s.narrow}`}>
            <h2>{title}</h2>
            <div className={s.rows}>
                {items.map((trip) => {
                    const owed = amountLeft(trip) > 0.01 && tripStart(trip) >= today && !isCancelledTrip(trip);
                    return (
                        <Link key={trip.id} href={tripHref(trip, isEn)}>
                            {trip.pilgrimage.cover_image
                                // eslint-disable-next-line @next/next/no-img-element
                                ? <img src={trip.pilgrimage.cover_image} alt="" className={s.thumb} loading="lazy" />
                                : <span className={s.thumb} />}
                            <div>
                                <b>{trip.pilgrimage.title}</b>
                                <small>{civilDate(trip.pilgrimage.start_date, isEn)}</small>
                                {isCancelledTrip(trip) && <small>{t('Cancelada', 'Cancelled')}</small>}
                                {owed && <small className={s.waiting}>{t('Falta pagar', 'Still to pay')} {money(amountLeft(trip), isEn)}</small>}
                            </div>
                            <ChevronRight size={20} className={s.quiet} />
                        </Link>
                    );
                })}
            </div>
        </section>
    );

    const owed = next ? amountLeft(next) : 0;
    return (
        <>
            {next && (
                <section className={s.trip} aria-label={t('A tua próxima viagem', 'Your next trip')}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {next.pilgrimage.cover_image && <img src={next.pilgrimage.cover_image} alt="" />}
                    <div>
                        <div>
                            <h2>{next.pilgrimage.title}</h2>
                            <p>{t('Partida a', 'Departs on')} {civilDate(next.pilgrimage.start_date, isEn)}</p>
                            <p>{owed > 0.01 ? <>{t('Falta pagar', 'Still to pay')} <b>{money(owed, isEn)}</b></> : t('Tudo pago', 'Fully paid')}</p>
                        </div>
                        <Link href={tripHref(next, isEn)} className={`${base.solid} ${s.go}`}>{owed > 0.01 ? t('Ver e pagar', 'View and pay') : t('Ver a viagem', 'View trip')}</Link>
                    </div>
                </section>
            )}
            {list(t('Também vais a', 'Also coming up'), later)}
            {list(t('Anteriores', 'Past'), past)}
        </>
    );
}
