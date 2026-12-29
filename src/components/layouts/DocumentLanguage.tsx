'use client';

import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { getPublicLocaleFromPathname } from '../../lib/locale-routing';

const language = { pt: 'pt-BR', en: 'en', es: 'es-ES', fr: 'fr', it: 'it' };

// usePathname participates in the initial HTML render and in client navigation.
// Do not read request headers in the server layout: that opts every page out of ISR.
export default function DocumentLanguage({ children }: { children: ReactNode }) {
  const locale = getPublicLocaleFromPathname(usePathname());
  return <html lang={language[locale]} suppressHydrationWarning>{children}</html>;
}
