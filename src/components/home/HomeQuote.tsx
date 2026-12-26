import Image from 'next/image';
import { localePrefix } from '../../lib/cms/categories';
import { GUTTER } from '../library/LibraryCards';
import { LibraryLink } from '../library/LibraryLink';
import { TEXT_LINK } from './homeStyles';

/**
 * ⚠️ REVER: citação já usada na página anterior, ainda por confirmar com a
 * equipa do Apostolado (texto exato e fonte).
 */
export default function HomeQuote({ locale }: { locale: 'pt' | 'en' }) {
  const isEn = locale === 'en';
  return (
    <section aria-label={isEn ? 'Saint Padre Pio on Garabandal' : 'São Padre Pio sobre Garabandal'} className="bg-white pt-14 text-ink lg:pt-24">
      <figure className={`${GUTTER} flex items-start gap-5 lg:items-center lg:gap-14`}>
        <span className="relative aspect-[3/4] w-[5.75rem] shrink-0 overflow-hidden rounded-2xl bg-line lg:w-56 lg:rounded-3xl">
          <Image src="/images/garabandal/testemunhos.webp" alt="" fill sizes="(max-width: 1023px) 92px, 224px" className="object-cover object-[50%_20%]" />
        </span>
        <div className="min-w-0 max-w-[46rem]">
          <blockquote className="text-[1.4375rem] font-medium leading-[1.28] tracking-[-0.022em] text-pretty lg:text-[2.5rem] lg:leading-[1.18]">
            {isEn ? '“Yes, it is true that Our Lady is appearing at Garabandal.”' : '«Sim, é verdade que Nossa Senhora está a aparecer em Garabandal.»'}
          </blockquote>
          <figcaption className="mt-2 text-[17px] text-muted lg:mt-5 lg:text-xl">{isEn ? 'Saint Padre Pio' : 'São Padre Pio'}</figcaption>
          <LibraryLink href={`${localePrefix(locale)}/o-padre-pio`} area="quote" event="home_clicked" className={TEXT_LINK}>{isEn ? 'Padre Pio and Garabandal' : 'O Padre Pio e Garabandal'}</LibraryLink>
        </div>
      </figure>
    </section>
  );
}
