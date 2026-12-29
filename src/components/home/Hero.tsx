import Image from 'next/image';
import Link from 'next/link';
import { HERO_CONTENT, HERO_IMAGE_URL } from './constants';
import { siteTranslations, type SiteLanguage } from '../../i18n';
import HeroMemberAction from './HeroMemberAction';
import { HERO_BUTTON } from './heroButton';
import { CONTAINER } from './ui';

const SIZES = '(max-width: 1023px) 120vh, 100vw';
const PICTURE = 'object-cover object-[58%_0%] brightness-[0.66] contrast-[1.08] lg:origin-[50%_12%] lg:scale-[1.02] lg:object-[50%_12%]';

/**
 * Como a abertura de um filme: imagem limpa e com pouca exposição, que se perde
 * no preto onde começa o texto. No telemóvel o texto fica todo em baixo;
 * no computador o título fica em cima à esquerda, os botões em baixo e a imagem à direita.
 */
export default function Hero({ locale }: { locale: SiteLanguage }) {
  const t = siteTranslations[locale];
  const secondary = `${HERO_BUTTON} border border-white/[0.16] bg-white/[0.09] text-white backdrop-blur-md hover:bg-white/15`;

  return (
    <section className="relative isolate flex min-h-svh w-full overflow-hidden bg-[#080808]">
      <div aria-hidden className="absolute inset-0 -z-10">
        <div className="absolute inset-x-0 top-0 h-[82svh] lg:inset-y-0 lg:left-[14%] lg:right-auto lg:h-full lg:w-full">
          {/* A única imagem pré-carregada da página inicial. */}
          <div className="absolute inset-0 overflow-hidden">
            <Image src={HERO_IMAGE_URL} alt="" fill sizes={SIZES} preload className={PICTURE} />
          </div>
          {/* No computador a imagem vai para a direita; a mesma, em espelho, continua a tela até à margem esquerda. */}
          <div className="absolute inset-y-0 left-0.5 w-full origin-left -scale-x-100 overflow-hidden max-lg:hidden">
            <Image src={HERO_IMAGE_URL} alt="" fill sizes={SIZES} className={PICTURE} />
          </div>
          {/* Os pontos intermédios evitam a risca que um degradê de dois pontos deixa. */}
          <div className="absolute inset-x-0 bottom-0 h-[62%] bg-[linear-gradient(to_top,#080808_0%,rgba(8,8,8,0.94)_14%,rgba(8,8,8,0.72)_34%,rgba(8,8,8,0.38)_58%,rgba(8,8,8,0.12)_80%,transparent_100%)] lg:hidden" />
        </div>
        <div className="absolute inset-0 bg-[linear-gradient(to_right,rgba(8,8,8,0.62)_0%,rgba(8,8,8,0.54)_24%,rgba(8,8,8,0.3)_44%,rgba(8,8,8,0.08)_60%,transparent_70%)] max-lg:hidden" />
        <div className="absolute inset-x-0 bottom-0 h-1/2 bg-[linear-gradient(to_top,rgba(8,8,8,0.8)_0%,rgba(8,8,8,0.5)_30%,rgba(8,8,8,0.16)_68%,transparent_100%)] max-lg:hidden" />
        <div className="absolute inset-x-0 top-0 h-40 bg-gradient-to-b from-black/45 to-transparent" />
      </div>

      <div className={`${CONTAINER} flex flex-col justify-end pb-[calc(7rem+env(safe-area-inset-bottom,0px))] pt-[42svh] lg:pb-[clamp(3rem,8vh,5.5rem)] lg:pt-[clamp(8.5rem,19vh,12rem)]`}>
        <div className="w-full lg:flex lg:max-w-[46rem] lg:flex-1 lg:flex-col">
          {/* O texto vem já visível no primeiro HTML: sem animação de entrada,
              para não atrasar o que se vê primeiro no telemóvel. */}
          <h1 className="max-w-[7.5em] text-[clamp(2.5rem,13.2vw,4rem)] font-medium leading-[1.12] tracking-[-0.035em] text-white text-balance lg:text-[clamp(4rem,0.9rem+5vw,6rem)] lg:leading-[1.16]">
            {{ pt: HERO_CONTENT.title, en: 'Garabandal Apostolate', es: 'Apostolado de Garabandal' }[locale]}
          </h1>
          <p className="mt-5 text-[17px] leading-snug text-white/80 text-balance lg:mt-auto lg:pt-16 lg:text-[1.1875rem] lg:text-white/75">
            {{ pt: 'Fé, oração e a Mensagem de Nossa Senhora.', en: 'Faith, prayer and the Message of Our Lady.', es: 'Fe, oración y el mensaje de la Virgen.' }[locale]}
          </p>

          <div className="mt-8 flex flex-wrap gap-2 sm:gap-3 lg:mt-7">
            <HeroMemberAction locale={locale} memberHref={t.urls.member} becomeMemberHref={t.urls.becomeMember} />
            <Link href={t.urls.donations} className={secondary}>{{ pt: 'Doar', en: 'Donate', es: 'Donar' }[locale]}</Link>
            <Link href={t.urls.intentions} className={secondary}>{{ pt: 'Pedir oração', en: 'Ask for prayer', es: 'Pedir oración' }[locale]}</Link>
          </div>
        </div>
      </div>
    </section>
  );
}
