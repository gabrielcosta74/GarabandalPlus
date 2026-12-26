import Image from 'next/image';
import QRCode from 'qrcode';
import { appShortLink, buildAppLinks } from '../../lib/app-links';
import { GUTTER } from '../library/LibraryCards';
import { LibraryRail } from '../library/LibraryRail';
import StoreBadge from '../promo/StoreBadge';

const SCREENS = [
  { name: 'complete', pt: 'A sua app católica completa', en: 'Your complete Catholic app' },
  { name: 'prayers', pt: 'Uma oração para cada momento', en: 'A prayer for every moment' },
  { name: 'rosary', pt: 'Contemple cada mistério do terço', en: 'Pray the rosary with meditations' },
  { name: 'liturgy', pt: 'As leituras e o Evangelho do dia', en: 'The readings and Gospel of the day' },
  { name: 'confession', pt: 'Prepare a sua confissão', en: 'Prepare your confession' },
  { name: 'community', pt: 'Reze em comunidade', en: 'Pray in community' },
  { name: 'catechism', pt: 'Pergunte ao Catecismo', en: 'Ask the Catechism' },
];

/** A app: no telemóvel, os botões das lojas; no computador, um código para abrir no telemóvel. */
export default async function HomeApp({ locale }: { locale: 'pt' | 'en' }) {
  const isEn = locale === 'en';
  // Ligações sem país: a página é igual para todos e cada loja leva o visitante à sua.
  const links = buildAppLinks({ locale, source: 'home_band' });
  const qr = await QRCode.toString(appShortLink(locale, 'home_qr'), { type: 'svg', margin: 1, color: { dark: '#0F1B33', light: '#FFFFFF' } });
  const storeLink = 'font-semibold text-white underline decoration-white/40 underline-offset-4 hover:decoration-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white';

  return (
    <section aria-labelledby="home-app-heading" className="relative isolate overflow-hidden bg-ink py-14 text-white lg:py-24">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(70%_45%_at_70%_75%,rgb(53_99_233/0.34),transparent_70%),radial-gradient(45%_30%_at_5%_0%,rgb(53_99_233/0.16),transparent_70%)]" />
      <div className={`${GUTTER} lg:flex lg:items-end lg:justify-between lg:gap-16`}>
        <div className="max-w-2xl">
          <p className="text-[17px] font-medium text-white/80 lg:text-xl">{isEn ? 'The Apostolate app' : 'A app do Apostolado'}</p>
          <h2 id="home-app-heading" className="mt-1 text-[3rem] font-semibold leading-none tracking-[-0.045em] lg:text-[5rem]">Garabandal<span className="text-[#7da8ff]">+</span></h2>
          <p className="mt-4 max-w-lg text-lg leading-relaxed text-white/80 lg:mt-6 lg:text-xl lg:leading-relaxed">
            {isEn
              ? 'Prayers, novenas, the daily liturgy and a community of prayer, always close to you.'
              : 'Orações, novenas, a liturgia do dia e uma comunidade de oração, sempre por perto.'}
          </p>
        </div>

        {/* Telemóvel e tablet: direto à loja. */}
        <div className="mt-6 flex flex-col gap-3 sm:flex-row desktop-mouse:hidden">
          <StoreBadge store="app-store" href={links.appStore} locale={locale} />
          <StoreBadge store="google-play" href={links.googlePlay} locale={locale} variant="outline" />
        </div>

        {/* Computador: o código leva a app para o telemóvel. */}
        <div className="hidden shrink-0 items-center gap-6 desktop-mouse:flex">
          <div
            role="img"
            aria-label={isEn ? 'QR code to download the Garabandal+ app' : 'Código QR para descarregar a app Garabandal+'}
            className="h-36 w-36 shrink-0 overflow-hidden rounded-2xl bg-white p-1 [&>svg]:h-full [&>svg]:w-full"
            dangerouslySetInnerHTML={{ __html: qr }}
          />
          <div className="max-w-[15rem]">
            <p className="text-xl font-semibold tracking-[-0.02em]">{isEn ? 'Open on your phone' : 'Abra no telemóvel'}</p>
            <p className="mt-1 text-[17px] leading-snug text-white/75">{isEn ? 'Point your camera at the code.' : 'Aponte a câmara para o código.'}</p>
            <p className="mt-3 text-base text-white/75">
              <a href={links.appStore} target="_blank" rel="noopener noreferrer" className={storeLink}>App Store</a>
              {isEn ? ' or ' : ' ou '}
              <a href={links.googlePlay} target="_blank" rel="noopener noreferrer" className={storeLink}>Google Play</a>
            </p>
          </div>
        </div>
      </div>

      <LibraryRail
        id="app"
        title={isEn ? 'See inside' : 'Veja por dentro'}
        gutter={GUTTER}
        compact
        guide="arrows"
        className="mt-8 lg:mt-14"
        labels={{ all: '', previous: isEn ? 'Previous' : 'Anteriores', next: isEn ? 'Next' : 'Seguintes' }}
      >
        {SCREENS.map((screen) => (
          <Image
            key={screen.name}
            src={`/images/app/screen-${screen.name}.webp`}
            alt={`Garabandal+: ${screen[locale]}`}
            width={853}
            height={1844}
            sizes="(max-width: 1023px) 232px, 270px"
            className="h-auto w-[14.5rem] shrink-0 snap-start rounded-3xl lg:w-[16.875rem]"
          />
        ))}
      </LibraryRail>
    </section>
  );
}
