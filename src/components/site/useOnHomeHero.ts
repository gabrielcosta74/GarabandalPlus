'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';

/** Diz se o hero da página inicial ainda ocupa o fundo do ecrã. */
export function useOnHomeHero() {
    const pathname = usePathname();
    const isHome = pathname === '/' || pathname === '/en' || pathname === '/es';
    const [past, setPast] = useState(false);

    useEffect(() => {
        if (!isHome) return;
        const update = () => setPast(window.scrollY > 40);
        update();
        window.addEventListener('scroll', update, { passive: true });
        return () => window.removeEventListener('scroll', update);
    }, [isHome]);

    return isHome && !past;
}
