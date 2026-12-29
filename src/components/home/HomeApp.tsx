import type { SiteLanguage } from '../../i18n';
import Image from 'next/image';
import QRCode from 'qrcode';
import { appShortLink, buildAppLinks } from '../../lib/app-links';
import { GUTTER } from '../library/LibraryCards';
import { LibraryRail } from '../library/LibraryRail';
import StoreBadge from '../promo/StoreBadge';

const SCREENS = [
  { name: 'complete', pt: 'A sua app católica completa', en: 'Your complete Catholic app', es: 'Tu aplicación católica' },
  { name: 'prayers', pt: 'Uma oração para cada momento', en: 'A prayer for every moment', es: 'Una oración para cada momento' },
  { name: 'rosary', pt: 'Contemple cada mistério do terço', en: 'Pray the rosary with meditations', es: 'Medita cada misterio del rosario' },
  { name: 'liturgy', pt: 'As leituras e o Evangelho do dia', en: 'The readings and Gospel of the day', es: 'Las lecturas y el Evangelio del día' },
  { name: 'confession', pt: 'Prepare a sua confissão', en: 'Prepare your confession', es: 'Prepara tu confesión' },
  { name: 'community', pt: 'Reze em comunidade', en: 'Pray in community', es: 'Reza en comunidad' },
  { name: 'catechism', pt: 'Pergunte ao Catecismo', en: 'Ask the Catechism', es: 'Consulta el Catecismo' },
];

/** A app: no telemóvel, os botões das lojas; no computador, um código para abrir no telemóvel. */
export default async function HomeApp({ locale }: { locale: SiteLanguage }) {
  // Ligações sem país: a página é igual para todos e cada loja leva o visitante à sua.
  const appLocale = locale === 'es' ? 'pt' : locale;
  const links = buildAppLinks({ locale: appLocale, source: 'home_band' });
  const qr = await QRCode.toString(appShortLink(appLocale, 'home_qr'), { type: 'svg', margin: 1, color: { dark: '#0F1B33', light: '#FFFFFF' } });
  const storeLink = 'font-semibold text-white underline decoration-white/40 underline-offset-4 hover:decoration-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white';

  return (
    <section aria-labelledby="home-app-heading" className="relative isolate overflow-hidden bg-ink py-14 text-white lg:py-24">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(70%_45%_at_70%_75%,rgb(53_99_233/0.34),transparent_70%),radial-gradient(45%_30%_at_5%_0%,rgb(53_99_233/0.16),transparent_70%)]" />
      <div className={`${GUTTER} lg:flex lg:items-end lg:justify-between lg:gap-16`}>
        <div className="max-w-2xl">
          <p className="text-[17px] font-medium text-white/80 lg:text-xl">{{ pt: 'A app do Apostolado', en: 'The Apostolate app', es: 'La aplicación del Apostolado' }[locale]}</p>
          <h2 id="home-app-heading" className="mt-1 text-[3rem] font-semibold leading-none tracking-[-0.045em] lg:text-[5rem]">Garabandal<span className="text-[#7da8ff]">+</span></h2>
          <p className="mt-4 max-w-lg text-lg leading-relaxed text-white/80 lg:mt-6 lg:text-xl lg:leading-relaxed">
            {{ pt: 'Orações, novenas, a liturgia do dia e uma comunidade de oração, sempre por perto.', en: 'Prayers, novenas, the daily liturgy and a community of prayer, always close to you.', es: 'Oraciones, novenas, la liturgia diaria y una comunidad de oración siempre cerca de ti.' }[locale]}
          </p>
        </div>

        {/* Telemóvel e tablet: direto à loja. */}
        <div className="mt-6 flex flex-col gap-3 sm:flex-row desktop-mouse:hidden">
          <StoreBadge store="app-store" href={links.appStore} locale={appLocale} />
          <StoreBadge store="google-play" href={links.googlePlay} locale={appLocale} variant="outline" />
        </div>

        {/* Computador: o código leva a app para o telemóvel. */}
        <div className="hidden shrink-0 items-center gap-6 desktop-mouse:flex">
          <div
            role="img"
            aria-label={{ pt: 'Código QR para descarregar a app Garabandal+', en: 'QR code to download the Garabandal+ app', es: 'Código QR para descargar la aplicación Garabandal+' }[locale]}
            className="h-36 w-36 shrink-0 overflow-hidden rounded-2xl bg-white p-1 [&>svg]:h-full [&>svg]:w-full"
            dangerouslySetInnerHTML={{ __html: qr }}
          />
          <div className="max-w-[15rem]">
            <p className="text-xl font-semibold tracking-[-0.02em]">{{ pt: 'Abra no telemóvel', en: 'Open on your phone', es: 'Ábrela en el móvil' }[locale]}</p>
            <p className="mt-1 text-[17px] leading-snug text-white/75">{{ pt: 'Aponte a câmara para o código.', en: 'Point your camera at the code.', es: 'Enfoca el código con la cámara.' }[locale]}</p>
            <p className="mt-3 text-base text-white/75">
              <a href={links.appStore} target="_blank" rel="noopener noreferrer" className={storeLink}>App Store</a>
              {{ pt: ' ou ', en: ' or ', es: ' o ' }[locale]}
              <a href={links.googlePlay} target="_blank" rel="noopener noreferrer" className={storeLink}>Google Play</a>
            </p>
          </div>
        </div>
      </div>

      <LibraryRail
        id="app"
        title={{ pt: 'Veja por dentro', en: 'See inside', es: 'Descubre la aplicación' }[locale]}
        gutter={GUTTER}
        compact
        guide="arrows"
        className="mt-8 lg:mt-14"
        labels={{ all: '', previous: { pt: 'Anteriores', en: 'Previous', es: 'Anteriores' }[locale], next: { pt: 'Seguintes', en: 'Next', es: 'Siguientes' }[locale] }}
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
