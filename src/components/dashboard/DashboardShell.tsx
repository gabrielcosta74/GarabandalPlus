"use client";

import { useEffect, type ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '../../contexts/AuthContext';
import { useLocale } from '../../contexts/LocaleContext';
import { readQuota } from '../../lib/quota-view';
import AccountFrame, { Waiting } from '../account/AccountFrame';

/** As páginas da conta: exige sessão e põe os separadores. */
export default function DashboardShell({ title, subtitle, avatar, lead, children }: {
    title: string;
    subtitle?: ReactNode;
    avatar?: ReactNode;
    lead?: ReactNode;
    children: ReactNode;
}) {
    const router = useRouter();
    const pathname = usePathname();
    const { locale } = useLocale();
    const { memberData, isMember, loading, isAuthenticated } = useAuth();
    const isEn = locale === 'en' || pathname === '/en' || !!pathname?.startsWith('/en/');

    useEffect(() => {
        if (!loading && !isAuthenticated) {
            router.replace(`${pathname?.startsWith('/es/') ? '/es' : isEn ? '/en' : ''}/login${pathname ? `?next=${encodeURIComponent(pathname)}` : ''}`);
        }
    }, [isAuthenticated, isEn, loading, pathname, router]);

    if (loading) return <div className="min-h-screen bg-white pt-24"><Waiting isEn={isEn} /></div>;
    if (!isAuthenticated) return null;

    return (
        <AccountFrame
            isEn={isEn}
            path={pathname}
            quota={isMember || !!memberData?.numero_socio}
            member={isMember}
            late={!!memberData && readQuota(memberData).kind === 'late'}
            title={title}
            subtitle={subtitle}
            avatar={avatar}
            lead={lead}
        >
            {children}
        </AccountFrame>
    );
}
