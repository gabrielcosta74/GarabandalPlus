'use client';

import { createContext, useContext, ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { getPublicLocaleFromPathname } from '../lib/locale-routing';
import { es, type LocaleCode, getTranslations, type Translations } from '../i18n';

interface LocaleContextValue {
  locale: LocaleCode;
  t: Translations;
}

const LocaleContext = createContext<LocaleContextValue>({
  locale: 'pt',
  t: getTranslations('pt'),
});

export function LocaleProvider({
  locale,
  children,
}: {
  locale: LocaleCode;
  children: ReactNode;
}) {
  return (
    <LocaleContext.Provider value={{ locale, t: getTranslations(locale) }}>
      {children}
    </LocaleContext.Provider>
  );
}

export function useLocale(): LocaleContextValue {
  return useContext(LocaleContext);
}

/** Public navigation is also available in Spanish. Transactional consumers
 * retain the narrower locale contract until their forms and APIs support it. */
export function useSiteLocale() {
  const base = useLocale();
  const locale = getPublicLocaleFromPathname(usePathname());
  return locale === 'es' ? { locale, t: es } as const : base;
}
