import Link from 'next/link';
import { siteTranslations, type SiteLanguage } from '../../i18n';
import { CATEGORIES, localePrefix } from '../../lib/cms/categories';
import { LIBRARY_THEMES, THEME_PHOTOS, localSlug, type Cover } from '../../lib/library/curation';
import { GUTTER } from '../library/LibraryCards';
import { HomeTile } from './HomeTile';
import { H2_CLASS, OUTLINE_BUTTON, TEXT_LINK } from './homeStyles';

const CHURCH: Cover = { src: '/images/igrejagarabandal.webp', focus: '60% 40%' };
const INLINE = 'underline decoration-ink/25 underline-offset-4 hover:decoration-ink';

/** Logo a seguir à abertura: o que é Garabandal, em poucas linhas, e os seis temas à vista de uma só vez. */
export default function HomeGarabandal({ locale }: { locale: SiteLanguage }) {
  const isEn = locale === 'en';
  const t = siteTranslations[locale];
  const article = (slug: string) => `${localePrefix(locale)}/${localSlug(slug, locale)}`;
  const themes = [
    ...LIBRARY_THEMES.map((theme) => ({
      key: theme as string,
      href: `${localePrefix(locale)}/${CATEGORIES[theme][locale].slug}`,
      label: CATEGORIES[theme][locale].label,
      cover: THEME_PHOTOS[theme],
    })),
    { key: 'igreja', href: article('a-posicao-da-igreja'), label: { pt: 'A posição da Igreja', en: 'The Church’s position', es: 'La postura de la Iglesia' }[locale], cover: CHURCH },
  ];

  return (
    <section aria-labelledby="home-what-heading" className="relative z-10 -mt-7 rounded-t-[1.75rem] bg-white pb-14 pt-12 text-ink lg:pb-24 lg:pt-20">
      <div className={GUTTER}>
        <div className="lg:grid lg:grid-cols-[5fr_6fr] lg:items-start lg:gap-16">
          <h2 id="home-what-heading" className={H2_CLASS}>{{ pt: 'O que é Garabandal?', en: 'What is Garabandal?', es: '¿Qué es Garabandal?' }[locale]}</h2>
          <div className="mt-4 lg:mt-1">
            <p className="text-lg leading-relaxed text-ink/80 lg:text-xl lg:leading-relaxed">
              {locale === 'es' ? (
                <>
                  Entre 1961 y 1965, <Link href={article('as-quatro-videntes')} className={INLINE}>cuatro niñas</Link> de <Link href={article('locais-a-visitar')} className={INLINE}>San Sebastián de Garabandal</Link>, en Cantabria, relataron que se les aparecía la Virgen del Carmen. Conchita, Mari Loli, Jacinta y Mari Cruz dieron a conocer <Link href={article('as-mensagens')} className={INLINE}>dos mensajes</Link> que invitan a la conversión, la oración, la penitencia y el amor a la Eucaristía.
                </>
              ) : isEn ? (
                <>
                  Between 1961 and 1965, Our Lady of Mount Carmel appeared to <Link href={article('as-quatro-videntes')} className={INLINE}>four girls</Link>, Conchita, Mari Loli, Jacinta and Mari Cruz, in <Link href={article('locais-a-visitar')} className={INLINE}>San Sebastián de Garabandal</Link>, a village in northern Spain. Her <Link href={article('as-mensagens')} className={INLINE}>two public messages</Link> ask for conversion, prayer, penance and love for the Eucharist.
                </>
              ) : (
                <>
                  Entre 1961 e 1965, Nossa Senhora do Carmo apareceu a <Link href={article('as-quatro-videntes')} className={INLINE}>quatro meninas</Link>, Conchita, Mari Loli, Jacinta e Mari Cruz, em <Link href={article('locais-a-visitar')} className={INLINE}>San Sebastián de Garabandal</Link>, uma aldeia no norte de Espanha. As <Link href={article('as-mensagens')} className={INLINE}>duas mensagens públicas</Link> pedem conversão, oração, penitência e amor à Eucaristia.
                </>
              )}
            </p>
            <Link href={article('a-historia-de-garabandal')} className={`${TEXT_LINK} mt-2`}>{{ pt: 'Ler a história', en: 'Read the story', es: 'Leer la historia' }[locale]}</Link>
          </div>
        </div>

        <nav aria-label={{ pt: 'Temas de Garabandal', en: 'Garabandal themes', es: 'Temas de Garabandal' }[locale]} className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:mt-12 lg:grid-cols-6 lg:gap-4">
          {themes.map((theme) => (
            <HomeTile key={theme.key} href={theme.href} area={`theme_${theme.key}`} label={theme.label} cover={theme.cover} className="aspect-square lg:aspect-[4/5]" sizes="(max-width: 639px) 50vw, (max-width: 1023px) 33vw, 220px" />
          ))}
        </nav>
        <div className="mt-4 lg:mt-8 lg:flex lg:justify-center">
          <Link href={t.urls.library} className={`${OUTLINE_BUTTON} max-lg:w-full`}><span>{{ pt: 'Ver tudo e pesquisar', en: 'See everything and search', es: 'Ver todo y buscar' }[locale]}</span></Link>
        </div>
      </div>
    </section>
  );
}
