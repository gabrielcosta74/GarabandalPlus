import Image from 'next/image';
import { siteTranslations, type SiteLanguage } from '../../i18n';
import type { DonationMeta } from '../../lib/donations';
import { GUTTER } from '../library/LibraryCards';
import { LibraryLink } from '../library/LibraryLink';
import { HomeTile } from './HomeTile';
import { CASA_IMAGE_URL } from './constants';
import { H2_CLASS, LIGHT_BUTTON } from './homeStyles';

/** Rezar, pertencer e ajudar: as três formas de fazer parte, juntas. */
export default function HomeTakePart({ meta, locale }: { meta: DonationMeta; locale: SiteLanguage }) {
  const { urls } = siteTranslations[locale];
  const money = new Intl.NumberFormat({ pt: 'pt-PT', en: 'en-IE', es: 'es-ES' }[locale], { style: 'currency', currency: 'EUR', maximumFractionDigits: 0, useGrouping: 'always' as never });
  const progress = meta.goal <= 0 ? 0 : Math.min(100, Math.round((meta.raised / meta.goal) * 100));

  return (
    <section aria-labelledby="home-join-heading" className="bg-paper py-12 text-ink lg:py-24">
      <div className={GUTTER}>
        <h2 id="home-join-heading" className={H2_CLASS}>{{ pt: 'Fazer parte', en: 'Take part', es: 'Participa' }[locale]}</h2>
        <div className="mt-5 grid grid-cols-2 gap-3 lg:mt-10 lg:grid-cols-4 lg:gap-4">
          <HomeTile
            href={urls.intentions} area="prayer" cover={{ src: '/images/padrerezar.webp', focus: '50% 40%' }}
            label={{ pt: 'Pedir oração', en: 'Ask for prayer', es: 'Pedir oración' }[locale]} note={{ pt: 'Rezamos pelas suas intenções.', en: 'We pray for your intentions.', es: 'Rezamos por tus intenciones.' }[locale]}
            className="aspect-square lg:aspect-auto lg:min-h-[27rem]" sizes="(max-width: 1023px) 50vw, 330px"
          />
          <HomeTile
            href={urls.becomeMember} area="member" cover={{ src: '/images/associacao.webp', focus: '50% 60%' }}
            label={{ pt: 'Ser membro', en: 'Become a member', es: 'Hazte miembro' }[locale]} note={{ pt: 'Uma família espiritual ao serviço da missão.', en: 'A spiritual family for the mission.', es: 'Una familia espiritual al servicio de la misión.' }[locale]}
            className="aspect-square lg:aspect-auto lg:min-h-[27rem]" sizes="(max-width: 1023px) 50vw, 330px"
          />
          <div className="relative isolate col-span-2 flex items-end overflow-hidden rounded-3xl bg-ink p-5 pt-36 text-white lg:p-8">
            <Image src={CASA_IMAGE_URL} alt="" fill sizes="(max-width: 1023px) 100vw, 660px" className="-z-20 object-cover" />
            <span aria-hidden="true" className="absolute inset-0 -z-10 bg-[linear-gradient(to_top,rgb(8_10_14/0.96),rgb(8_10_14/0.82)_48%,rgb(8_10_14/0.15))]" />
            <div className="w-full lg:max-w-[30rem]">
              <h3 className="text-2xl font-semibold leading-tight tracking-[-0.025em] lg:text-[2rem]">{{ pt: 'Casa de Acolhimento', en: 'Welcome House', es: 'Casa de acogida' }[locale]}</h3>
              <p className="mt-1.5 text-[17px] leading-snug text-white/85">{{ pt: 'Uma casa para receber peregrinos perto de Garabandal.', en: 'A house to welcome pilgrims near Garabandal.', es: 'Una casa para acoger a los peregrinos cerca de Garabandal.' }[locale]}</p>
              {meta.goal > 0 && (
                <>
                  <div role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} aria-label={{ pt: 'Valor angariado', en: 'Amount raised', es: 'Importe recaudado' }[locale]} className="mt-5 h-2 overflow-hidden rounded-full bg-white/25">
                    <div style={{ width: `${progress}%` }} className="h-full rounded-full bg-white" />
                  </div>
                  <p className="mt-2 text-[17px] text-white/85"><strong className="font-semibold text-white">{money.format(meta.raised)}</strong> {{ pt: 'de', en: 'of', es: 'de' }[locale]} {money.format(meta.goal)}</p>
                </>
              )}
              <LibraryLink href={urls.donations} area="house" event="home_clicked" className={`${LIGHT_BUTTON} mt-5 max-lg:w-full`}><span>{{ pt: 'Doar para a Casa', en: 'Donate to the House', es: 'Colabora con la casa' }[locale]}</span></LibraryLink>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
