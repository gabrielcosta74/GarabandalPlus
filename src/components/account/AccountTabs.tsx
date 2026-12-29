"use client";

import { useSiteLocale } from '../../contexts/LocaleContext';
import Link from 'next/link';
import { ChevronLeft } from 'lucide-react';
import base from '../booking/booking.module.css';
import { accountAreas } from './areas';
import s from './area.module.css';

/** No computador, os separadores. No telemóvel, o perfil abre as áreas e cada área volta ao perfil. */
export default function AccountTabs({ isEn, path, quota }: { isEn: boolean; path: string | null; quota: boolean }) {
    const isEs = useSiteLocale().locale === 'es';
    const areas = accountAreas(isEn, quota, isEs);
    const home = areas[0].paths[0];
    return (
        <>
            {path !== home && <Link href={home} className={`${base.back} ${s.up}`}><ChevronLeft size={20} />{isEs ? 'Tu cuenta' : isEn ? 'Your account' : 'A tua conta'}</Link>}
            <nav className={s.nav} aria-label={isEs ? 'Cuenta' : isEn ? 'Account' : 'Conta'}>
                {areas.map(({ label, icon: Icon, paths }) => (
                    <Link key={label} href={paths[0]} aria-current={path && paths.includes(path) ? 'page' : undefined}><Icon size={19} aria-hidden />{label}</Link>
                ))}
            </nav>
        </>
    );
}
