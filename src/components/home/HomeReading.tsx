import Image from 'next/image';
import { siteTranslations, type SiteLanguage } from '../../i18n';
import type { LibraryCardItem } from '../../lib/library/data';
import { GUTTER, minutesLabel } from '../library/LibraryCards';
import { LibraryLink } from '../library/LibraryLink';
import { LibraryRail } from '../library/LibraryRail';

/** Uma só fila de leitura: artigos escolhidos, à vez com os mais recentes. */
export default function HomeReading({ items, locale }: { items: LibraryCardItem[]; locale: SiteLanguage }) {
  if (!items.length) return null;

  return (
    <div className="relative z-10 -mt-7 rounded-t-[1.75rem] bg-white pb-14 text-ink lg:pb-24">
      <LibraryRail
        id="para-ler"
        title={{ pt: 'Para ler', en: 'To read', es: 'Para leer' }[locale]}
        gutter={GUTTER}
        tone="light"
        guide="line"
        event="home_clicked"
        allHref={siteTranslations[locale].urls.library}
        labels={{ all: { pt: 'Ver todos', en: 'See all', es: 'Ver todo' }[locale], previous: { pt: 'Anteriores', en: 'Previous', es: 'Anteriores' }[locale], next: { pt: 'Seguintes', en: 'Next', es: 'Siguientes' }[locale] }}
      >
        {items.map((item) => (
          <LibraryLink key={item.href} href={item.href} area="reading" event="home_clicked" className="group block w-[10.75rem] shrink-0 snap-start rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand lg:w-[15rem]">
            <span className="relative block aspect-[3/4] overflow-hidden rounded-2xl bg-line">
              <Image src={item.cover.src} alt="" fill sizes="(max-width: 1023px) 172px, 240px" style={{ objectPosition: item.cover.focus }} className="object-cover transition-transform duration-700 ease-out group-hover:scale-[1.03] motion-reduce:transition-none" />
            </span>
            <span className="mt-3 line-clamp-4 text-[17px] font-semibold leading-snug tracking-[-0.01em] text-pretty underline-offset-4 group-hover:underline lg:text-lg lg:leading-snug">{item.title}</span>
            {item.minutes !== null && <span className="mt-1 block text-base text-muted">{minutesLabel(item.minutes, locale)}</span>}
          </LibraryLink>
        ))}
      </LibraryRail>
    </div>
  );
}
