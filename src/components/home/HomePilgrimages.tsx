import Image from 'next/image';
import { ChevronRight } from 'lucide-react';
import { siteTranslations, type SiteLanguage } from '../../i18n';
import { homePilgrimages, type HomePilgrimage } from '../../lib/home-pilgrimages';
import { GUTTER, NIGHT } from '../library/LibraryCards';
import { LibraryLink } from '../library/LibraryLink';
import { LibraryRail } from '../library/LibraryRail';
import { TEXT_LINK } from './homeStyles';

/** O cartaz de uma peregrinação em grande, inteiro, com os lugares por onde passa, e as outras em linhas pequenas. */
export default function HomePilgrimages({ pilgrimages, locale }: { pilgrimages: HomePilgrimage[]; locale: SiteLanguage }) {
  const picked = homePilgrimages(pilgrimages, locale);
  if (!picked) return null;
  const { featured, others } = picked;
  const isEn = locale === 'en';
  const { pilgrimages: listHref } = siteTranslations[locale].urls;
  const base = listHref;
  const href = `${base}/${featured.slug}`;

  return (
    <section aria-labelledby="home-pilgrimages-heading" className="relative overflow-hidden pb-20 pt-12 text-white lg:pb-28 lg:pt-24" style={{ backgroundColor: NIGHT }}>
      <div className={GUTTER}>
        {/* Uma só peça: o cartaz e tudo o que é preciso para decidir. */}
        <article className="mx-auto max-w-[34rem] overflow-hidden rounded-3xl bg-white text-ink lg:grid lg:max-w-none lg:grid-cols-2 xl:grid-cols-[1fr_38rem] lg:rounded-[2rem]">
          <LibraryLink href={href} area="pilgrimage_poster" event="home_clicked" className="block focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-brand lg:order-2">
            <Image
              src={featured.poster}
              alt={locale === 'es' ? 'Cartel de ' + featured.title : isEn ? `Poster: ${featured.title}` : `Cartaz: ${featured.title}`}
              width={1198}
              height={1313}
              sizes="(max-width: 584px) calc(100vw - 40px), (max-width: 1023px) 544px, 608px"
              className="h-auto w-full bg-paper"
            />
          </LibraryLink>
          <div className="p-5 pt-6 sm:p-8 lg:flex lg:flex-col lg:justify-center lg:p-9 xl:p-16">
            <p className="text-[17px] text-muted lg:text-xl">{{ pt: 'Peregrinação', en: 'Pilgrimage', es: 'Peregrinación' }[locale]}</p>
            <h2 id="home-pilgrimages-heading" className="mt-0.5 text-[2.25rem] font-semibold leading-[1.05] tracking-[-0.035em] text-balance lg:mt-1 lg:text-[2.75rem] xl:text-[4rem] xl:leading-none">{featured.title}</h2>
            {featured.text && <p className="mt-2.5 text-[17px] leading-snug text-ink/75 text-pretty xl:mt-5 xl:text-xl xl:leading-snug">{featured.text}</p>}

            <dl className="mt-5 grid grid-cols-2 border-y border-line xl:mt-9">
              <div className={featured.closes ? 'py-4 pr-4 xl:py-6' : 'col-span-2 py-4 xl:py-6'}>
                <dt className="text-base text-muted">{{ pt: 'Datas', en: 'Dates', es: 'Fechas' }[locale]}</dt>
                <dd className="mt-0.5 text-[17px] font-semibold leading-snug text-balance xl:text-xl xl:leading-snug">{featured.dates}</dd>
              </div>
              {featured.closes && (
                <div className="border-l border-line py-4 pl-4 xl:py-6 xl:pl-8">
                  <dt className="text-base text-muted">{{ pt: 'Inscrições até', en: 'Register by', es: 'Inscripciones hasta el' }[locale]}</dt>
                  <dd className="mt-0.5 text-[17px] font-semibold leading-snug text-balance xl:text-xl xl:leading-snug">{featured.closes}</dd>
                </div>
              )}
            </dl>

            {(featured.urgency ?? featured.availability) && (
              <p className="mt-5 text-[17px] font-semibold leading-snug text-balance text-[#b3311a] xl:mt-9 xl:text-xl">{featured.urgency ?? featured.availability}</p>
            )}
            <LibraryLink href={href} area="pilgrimage_featured" event="home_clicked" className="mt-3 flex min-h-14 w-full items-center justify-center rounded-full bg-brand px-7 text-lg font-semibold tracking-[-0.01em] text-white transition-colors hover:bg-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand xl:mt-4 xl:min-h-16 xl:text-xl">
              <span>{featured.urgency ? ({ pt: 'Garantir o meu lugar', en: 'Secure my place', es: 'Reservar mi plaza' }[locale]) : ({ pt: 'Ver a peregrinação', en: 'See the pilgrimage', es: 'Ver la peregrinación' }[locale])}</span>
            </LibraryLink>
          </div>
        </article>
      </div>

      {featured.stops.length > 0 && (
        <LibraryRail
          id="paragens"
          title={{ pt: 'Por onde passamos', en: 'Where we go', es: 'Lugares que visitaremos' }[locale]}
          gutter={GUTTER}
          compact
          guide="arrows"
          className="mt-10 lg:mt-16"
          labels={{ all: '', previous: { pt: 'Anteriores', en: 'Previous', es: 'Anteriores' }[locale], next: { pt: 'Seguintes', en: 'Next', es: 'Siguientes' }[locale] }}
        >
          {featured.stops.map((stop) => (
            <figure key={stop.photo} className="w-[9.5rem] shrink-0 snap-start lg:w-52">
              <span className="relative block aspect-[4/3] overflow-hidden rounded-[0.875rem] bg-white/10 lg:rounded-2xl">
                <Image src={stop.photo} alt="" fill sizes="(max-width: 1023px) 152px, 208px" className="object-cover" />
              </span>
              <figcaption className="mt-2 text-[17px] font-medium leading-tight lg:text-lg">{stop.name}</figcaption>
            </figure>
          ))}
        </LibraryRail>
      )}

      <div className={`${GUTTER} mt-8 lg:mt-14`}>
        {others.length > 0 && (
          <ul className="border-t border-white/15 lg:grid lg:grid-cols-2 lg:gap-x-12">
            {others.map((item) => (
              <li key={item.id} className="border-b border-white/15">
                <LibraryLink href={`${base}/${item.slug}`} area="pilgrimage_other" event="home_clicked" className="group flex items-center gap-4 py-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
                  <Image src={item.poster} alt="" width={1198} height={1313} sizes="(max-width: 1023px) 104px, 128px" className="h-auto w-[6.5rem] shrink-0 rounded-[0.625rem] lg:w-32" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-lg font-semibold leading-snug underline-offset-4 group-hover:underline">{item.title}</span>
                    <span className="block text-[17px] leading-snug text-white/75">{item.dates}</span>
                    {item.availability && <span className="block text-base leading-snug text-white/75">{item.availability}</span>}
                  </span>
                  <ChevronRight size={24} aria-hidden="true" className="shrink-0 text-white/60" />
                </LibraryLink>
              </li>
            ))}
          </ul>
        )}
        <LibraryLink href={listHref} area="pilgrimage_all" event="home_clicked" className={`${TEXT_LINK} mt-3`}>{{ pt: 'Ver todas as peregrinações', en: 'See all pilgrimages', es: 'Ver todas las peregrinaciones' }[locale]}</LibraryLink>
      </div>
    </section>
  );
}
