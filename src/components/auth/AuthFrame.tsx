import { useSiteLocale } from '../../contexts/LocaleContext';
import Image from 'next/image';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { ChevronLeft } from 'lucide-react';

/**
 * Moldura de entrar, criar conta e recuperar a password: a paisagem de
 * Garabandal em todo o fundo, nítida no topo e cada vez mais desfocada para
 * baixo, com o formulário num cartão de vidro.
 */
export default function AuthFrame({ locale, back, children }: { locale: 'pt' | 'en'; back?: { href: string; label: string }; children: ReactNode }) {
    const isSpanishUI = useSiteLocale().locale === 'es';
    const isEn = locale === 'en';
    const home = isEn ? '/en' : '/';
    const { href, label } = back ?? { href: home, label: isEn ? 'Back' : 'Voltar' };
    const link = 'inline-flex min-h-11 items-center rounded text-[15px] font-semibold text-white [text-shadow:0_1px_12px_rgba(15,27,51,0.6)] hover:underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white';
    return (
        <main className="home-page relative isolate flex min-h-[100dvh] flex-col text-ink">
            {/* Fixo e à altura maior do ecrã, para não saltar quando a barra do navegador se esconde. */}
            <div aria-hidden className="fixed inset-x-0 top-0 -z-10 h-lvh overflow-hidden bg-ink">
                <Image src="/images/pilgrimages/garabandal-aldeia-1672.webp" alt="" fill preload sizes="(max-aspect-ratio: 1/1) 180vh, 100vw" className="auth-photo object-cover object-[46%_50%]" />
                <div className="absolute inset-0 backdrop-blur-[3px] [mask-image:linear-gradient(to_bottom,transparent_8%,black_30%)]" />
                <div className="absolute inset-0 backdrop-blur-[14px] [mask-image:linear-gradient(to_bottom,transparent_22%,black_65%)]" />
                <div className="absolute inset-0 bg-gradient-to-b from-ink/50 via-ink/5 via-30% to-ink/15" />
            </div>

            <header className="flex items-center justify-between gap-4 px-5 pt-[calc(0.75rem+env(safe-area-inset-top,0px))] sm:px-8 sm:pt-6">
                <Link href={href} className={`${link} -ml-1.5 gap-1`}><ChevronLeft size={20} aria-hidden />{label}</Link>
                <Link href={home} className={`${link} tracking-[-0.01em]`}>{isSpanishUI ? "Apuesto de Garabandal" : isEn ? 'Garabandal Apostolate' : 'Apostolado de Garabandal'}</Link>
            </header>
            <div className="flex flex-1 flex-col items-center px-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] pt-14 max-sm:justify-end sm:justify-center sm:px-8 sm:py-10">
                <div className="w-full max-w-[30rem] rounded-[1.75rem] border border-white/60 bg-white/[0.88] p-5 pt-7 shadow-[0_30px_70px_-24px_rgba(15,27,51,0.6)] backdrop-blur-2xl backdrop-brightness-125 backdrop-saturate-150 sm:p-10">{children}</div>
            </div>
        </main>
    );
}
