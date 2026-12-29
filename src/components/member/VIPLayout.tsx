import { useSiteLocale } from '../../contexts/LocaleContext';
import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { AlertTriangle } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useLocale } from '../../contexts/LocaleContext';
import { isActiveMember } from '../../lib/store-discounts';
import { QuotaWarning } from '../membership/QuotaWarning';

type VIPLayoutProps = {
    children: React.ReactNode;
    allowPublic?: boolean;
    requireMember?: boolean;
    className?: string;
    showQuotaWarning?: boolean;
};

export default function VIPLayout({ children, allowPublic, requireMember = true, className, showQuotaWarning = true }: VIPLayoutProps) {
    const isSpanishUI = useSiteLocale().locale === 'es';
    const router = useRouter();
    const pathname = usePathname();
    const { locale } = useLocale();
    const [ready, setReady] = useState(false);
    const { user, memberData, loading } = useAuth();
    const isEn = locale === 'en' || (pathname === '/en' || pathname?.startsWith('/en/'));
    const localePrefix = isSpanishUI ? '/es' : isEn ? '/en' : '';
    const loginPath = `${localePrefix}/login`;
    const quotaPath = `${localePrefix}/member/quota`;
    const joinPath = isSpanishUI ? '/es/hazte-miembro' : isEn ? '/en/become-member' : '/tornar-membro';

    useEffect(() => {
        if (allowPublic && !ready) {
            setReady(true);
        }

        if (loading) return;

        if (!user) {
            if (!allowPublic) {
                const next = pathname ? `?next=${encodeURIComponent(pathname)}` : '';
                router.replace(`${loginPath}${next}`);
            }
            return;
        }

        // Access Control Logic
        const isQuotaPage = pathname === quotaPath;

        const isActive = isActiveMember(memberData);
        if (!allowPublic && requireMember && !isActive) {
            // If revoked/expired/suspended, allow access only to quota page to pay
            if (isQuotaPage) {
                if (!ready) setReady(true);
                return;
            }

            if (memberData?.numero_socio) {
                // Has been a member -> Redirect to Pay Quota
                router.replace(quotaPath);
            } else {
                // Never was a member -> Redirect to Signup
                router.replace(joinPath);
            }
            return;
        }

        if (!ready) setReady(true);
    }, [allowPublic, joinPath, loading, loginPath, memberData, pathname, quotaPath, ready, router, user]);

    // Quem traz o seu próprio fundo não pode piscar a escuro enquanto carrega.
    if (!ready && className) return <div className={className} />;

    if (!ready) {
        return (
            <div className="min-h-screen bg-slate-950 flex items-center justify-center">
                <div className="text-white">{isSpanishUI ? "Cargando..." : isEn ? 'Loading...' : 'Carregando...'}</div>
            </div>
        );
    }

    const isActive = isActiveMember(memberData);
    const isOverdue = !isActive && !!memberData?.numero_socio;
    const isQuotaPage = pathname === quotaPath;

    return (
        <div className={className ?? "min-h-screen bg-slate-950 pt-24 pb-12 px-4 md:px-8"}>
            {showQuotaWarning && <QuotaWarning memberData={memberData} className="mb-6" />}
            {children}
        </div>
    );
}
