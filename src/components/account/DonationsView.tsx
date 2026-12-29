"use client";

import Link from 'next/link';
import { ChevronRight, Heart } from 'lucide-react';
import { MONTHLY_PATH } from '../../lib/donation-monthly';
import base from '../booking/booking.module.css';
import { Empty } from './AccountFrame';
import { longDate, methodName, money } from './format';
import s from './area.module.css';

export type Donation = {
    id: string;
    amount_cents: number | null;
    created_at: string;
    description: string | null;
    status: string | null;
    method: string | null;
};

const STATUS: Record<string, [string, string]> = {
    pending: ['À espera do pagamento', 'Awaiting payment'],
    pending_verification: ['Por confirmar', 'To be confirmed'],
    canceled: ['Cancelado', 'Cancelled'],
    refunded: ['Devolvido', 'Refunded'],
};

export function DonationsView({ isEn, donations, monthly }: { isEn: boolean; donations: Donation[]; monthly: boolean }) {
    const t = (pt: string, en: string) => (isEn ? en : pt);
    const given = donations.filter((donation) => donation.status === 'succeeded');
    const manage = monthly && (
        <Link href={MONTHLY_PATH[isEn ? 'en' : 'pt']}>
            <div><b>{t('Donativo mensal', 'Monthly donation')}</b><small>{t('Mudar ou cancelar', 'Change or cancel')}</small></div>
            <ChevronRight size={20} className={s.quiet} />
        </Link>
    );

    if (!donations.length) {
        return (
            <>
                <Empty
                    icon={Heart}
                    title={t('Ainda não fizeste donativos', 'You have not donated yet')}
                    text={t('Quando fizeres um donativo com este email, aparece aqui.', 'Donations made with this email will appear here.')}
                    href={t('/donations', '/en/donations')}
                    action={t('Fazer um donativo', 'Make a donation')}
                />
                {manage && <div className={`${s.rows} ${s.narrow}`}>{manage}</div>}
            </>
        );
    }

    return (
        <div className={s.narrow}>
            {given.length > 0 && (
                <p className={s.total}>
                    <strong>{money(given.reduce((sum, donation) => sum + (donation.amount_cents || 0), 0) / 100, isEn)}</strong>
                    {given.length === 1 ? t('num donativo', 'in one donation') : t(`em ${given.length} donativos`, `in ${given.length} donations`)}
                </p>
            )}
            <Link href={t('/donations', '/en/donations')} className={base.solid}>{t('Fazer outro donativo', 'Donate again')}</Link>
            <div className={`${s.rows} mt-7`}>
                {manage}
                {donations.map((donation) => {
                    // «stripe_card» também foi gravado em pagamentos que não eram de cartão.
                    const method = donation.method === 'stripe_card' ? null : methodName({ method: donation.method }, isEn);
                    const status = STATUS[donation.status || ''];
                    const house = /casa do apostolado/i.test(donation.description || '');
                    return (
                        <div key={donation.id}>
                            <div>
                                <b>{longDate(donation.created_at, isEn)}</b>
                                <small>{[house && t('Casa do Apostolado', 'House of the Apostolate'), method].filter(Boolean).join(' · ')}</small>
                                {status && <small className={donation.status?.startsWith('pending') ? s.waiting : undefined}>{status[isEn ? 1 : 0]}</small>}
                            </div>
                            <span className={donation.status === 'succeeded' ? base.money : s.quiet}>{money((donation.amount_cents || 0) / 100, isEn)}</span>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}
