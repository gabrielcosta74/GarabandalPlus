"use client";

import Link from 'next/link';
import { ChevronRight, History } from 'lucide-react';
import { paidQuotas, type QuotaPayment } from '../../lib/quota-view';
import base from '../booking/booking.module.css';
import { Empty } from './AccountFrame';
import { civilDate, longDate, methodName, money } from './format';
import s from './area.module.css';

export type HistoryBooking = { id: string; created_at: string; status: string | null; pilgrimage: { title: string | null; start_date: string | null } | null };

export function HistoryView({ isEn, payments, bookings }: { isEn: boolean; payments: QuotaPayment[]; bookings: HistoryBooking[] }) {
    const t = (pt: string, en: string) => (isEn ? en : pt);
    const quotas = paidQuotas(payments);

    if (!quotas.length && !bookings.length) {
        return (
            <Empty
                icon={History}
                title={t('Ainda não há nada aqui', 'There is nothing here yet')}
                text={t('As quotas que pagares e as peregrinações em que te inscreveres ficam guardadas aqui.', 'The fees you pay and the pilgrimages you join are kept here.')}
                href={t('/peregrinacoes', '/en/pilgrimages')}
                action={t('Ver as peregrinações', 'See the pilgrimages')}
            />
        );
    }

    return (
        <div className={s.narrow}>
            {bookings.length > 0 && (
                <section className={s.section}>
                    <h2>{t('Peregrinações', 'Pilgrimages')}</h2>
                    <div className={s.rows}>
                        {bookings.map((booking) => (
                            <Link key={booking.id} href={t(`/peregrinacoes/inscricao/${booking.id}`, `/en/pilgrimages/registration/${booking.id}`)}>
                                <div>
                                    <b>{booking.pilgrimage?.title || t('Peregrinação', 'Pilgrimage')}</b>
                                    {booking.pilgrimage?.start_date && <small>{t('Partida a', 'Departs on')} {civilDate(booking.pilgrimage.start_date, isEn)}</small>}
                                    <small>{/^cancell?ed$/i.test(booking.status || '') ? t('Cancelada', 'Cancelled') : `${t('Inscrição a', 'Registered on')} ${longDate(booking.created_at, isEn)}`}</small>
                                </div>
                                <ChevronRight size={20} className={s.quiet} />
                            </Link>
                        ))}
                    </div>
                </section>
            )}
            {quotas.length > 0 && (
                <section className={s.section}>
                    <h2>{t('Quotas pagas', 'Fees paid')}</h2>
                    <div className={s.rows}>
                        {quotas.map((quota) => (
                            <div key={quota.id}>
                                <div>
                                    <b>{t('Quota', 'Annual fee')} {quota.year}</b>
                                    <small>{[quota.paidOn && longDate(quota.paidOn.toISOString(), isEn), methodName({ method: quota.method }, isEn)].filter(Boolean).join(' · ')}</small>
                                </div>
                                <span className={base.money}>{money(quota.amount, isEn)}</span>
                            </div>
                        ))}
                    </div>
                </section>
            )}
        </div>
    );
}
