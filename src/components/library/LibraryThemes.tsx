import Image from 'next/image';
import { CATEGORIES, localePrefix, type CategoryKey, type PublicLocale } from '../../lib/cms/categories';
import { LIBRARY_THEMES, THEME_PHOTOS } from '../../lib/library/curation';
import { cn } from '../../lib/utils';
import { GUTTER } from './LibraryCards';
import { LibraryLink } from './LibraryLink';

/** Os cinco temas, com fotografia. Dentro de um tema, mostra os outros. */
export function LibraryThemes({ label, locale, except, className }: { label: string; locale: PublicLocale; except?: CategoryKey; className?: string }) {
  return (
    <nav aria-label={label} className={cn('no-scrollbar flex gap-2.5 overflow-x-auto scroll-px-5 lg:gap-4', GUTTER, className)}>
      {LIBRARY_THEMES.filter((theme) => theme !== except).map((theme) => (
        <LibraryLink
          key={theme}
          href={`${localePrefix(locale)}/${CATEGORIES[theme][locale].slug}`}
          area="theme"
          className="group relative isolate flex h-[4.75rem] w-[8.25rem] shrink-0 items-end overflow-hidden rounded-2xl p-3 outline-none focus-visible:ring-2 focus-visible:ring-white lg:h-28 lg:w-auto lg:flex-1 lg:p-4"
        >
          <Image src={THEME_PHOTOS[theme].src} alt="" fill sizes="(max-width: 1023px) 132px, 330px" style={{ objectPosition: THEME_PHOTOS[theme].focus }} className="-z-20 object-cover transition-transform duration-700 ease-out group-hover:scale-[1.04] motion-reduce:transition-none" />
          <span aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-t from-black/85 via-black/40 to-black/10" />
          <span className="text-[17px] font-semibold leading-none tracking-[-0.015em] lg:text-xl">{CATEGORIES[theme][locale].label}</span>
        </LibraryLink>
      ))}
    </nav>
  );
}
