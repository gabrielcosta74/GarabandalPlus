import Image from 'next/image';
import type { LibraryCardItem } from '../../lib/library/data';
import type { Cover, LibraryLocale } from '../../lib/library/curation';
import { cn } from '../../lib/utils';
import { LibraryLink } from './LibraryLink';

/** Margem lateral: alinha com a barra do topo no computador. */
export const GUTTER = 'px-5 lg:px-[max(2.5rem,calc(50vw-41.5rem))]';
export const NIGHT = '#0a0b0d';

export const minutesLabel = (minutes: number | null, locale: LibraryLocale) =>
  minutes === null ? null : locale === 'es' ? minutes + ' min de lectura' : locale === 'en' ? `${minutes} min read` : `${minutes} min de leitura`;

const FOCUS_RING = 'outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-4 focus-visible:ring-offset-[#0a0b0d]';

/** Capa ao alto, com o título por baixo; sem capa boa, o título vai por cima de uma fotografia da aldeia. */
export function LibraryCard({ item, area, locale }: { item: LibraryCardItem; area: string; locale: LibraryLocale }) {
  const minutes = minutesLabel(item.minutes, locale);
  return (
    <LibraryLink href={item.href} area={area} className={cn('group block w-[9.75rem] shrink-0 snap-start rounded-2xl text-white lg:w-[12.75rem]', FOCUS_RING)}>
      <span className="relative isolate flex aspect-[2/3] items-end overflow-hidden rounded-2xl bg-[#1b1d23] transition-transform duration-300 active:scale-[0.98] motion-reduce:transition-none">
        <Image
          src={item.cover.src}
          alt=""
          fill
          sizes="(max-width: 1023px) 156px, 208px"
          style={{ objectPosition: item.cover.focus }}
          className="-z-20 object-cover transition-transform duration-700 ease-out group-hover:scale-[1.04] motion-reduce:transition-none"
        />
        {item.titleOnPhoto && (
          <>
            <span aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-t from-black/90 via-black/55 to-black/20" />
            <span className="block p-3.5 text-[19px] font-semibold leading-[1.2] tracking-[-0.02em] [overflow-wrap:break-word] lg:p-4 lg:text-[22px]">{item.title}</span>
          </>
        )}
        <span aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-2xl ring-1 ring-inset ring-white/10" />
      </span>
      {!item.titleOnPhoto && <span className="mt-3 block text-[17px] font-medium leading-snug text-pretty">{item.title}</span>}
      {minutes && <span className={cn('block text-[15px] text-white/65', item.titleOnPhoto ? 'mt-3' : 'mt-1')}>{minutes}</span>}
    </LibraryLink>
  );
}

/** Cartão largo, com o título por cima da fotografia, para os recomendados de um tema. */
export function LibraryWideCard({ href, title, note, cover, area }: { href: string; title: string; note?: string | null; cover: Cover | null; area: string }) {
  return (
    <LibraryLink href={href} area={area} className={cn('group relative isolate flex aspect-[4/5] w-[17rem] shrink-0 snap-start items-end overflow-hidden rounded-3xl bg-[#1b1d23] p-5 text-white lg:aspect-[4/3] lg:w-auto lg:flex-1 lg:p-7', FOCUS_RING)}>
      {cover && <Image src={cover.src} alt="" fill sizes="(max-width: 1023px) 272px, 440px" style={{ objectPosition: cover.focus }} className="-z-20 object-cover transition-transform duration-700 ease-out group-hover:scale-[1.04] motion-reduce:transition-none" />}
      <span aria-hidden="true" className="absolute inset-0 -z-10 bg-[linear-gradient(to_top,rgb(6_7_9/0.94),rgb(6_7_9/0.6)_38%,transparent_75%)]" />
      <span aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-3xl ring-1 ring-inset ring-white/10" />
      <span className="block">
        <h3 className="text-[1.375rem] font-semibold leading-[1.15] tracking-[-0.02em] text-balance lg:text-[1.625rem]">{title}</h3>
        {note && <span className="mt-1.5 block text-base text-white/75">{note}</span>}
      </span>
    </LibraryLink>
  );
}

/** Linha com fotografia pequena, para listas que se leem de cima a baixo. */
export function LibraryRow({ item, area, locale }: { item: LibraryCardItem; area: string; locale: LibraryLocale }) {
  return (
    <LibraryLink href={item.href} area={area} className={cn('group flex items-center gap-4 rounded-2xl py-3 text-white active:opacity-70', FOCUS_RING)}>
      <span className="relative h-[4.75rem] w-[4.75rem] shrink-0 overflow-hidden rounded-xl bg-[#1b1d23] lg:h-[5.5rem] lg:w-[5.5rem]">
        <Image src={item.cover.src} alt="" fill sizes="88px" style={{ objectPosition: item.cover.focus }} className="object-cover" />
        <span aria-hidden="true" className="absolute inset-0 rounded-xl ring-1 ring-inset ring-white/10" />
      </span>
      <span className="min-w-0">
        <span className="block text-lg font-semibold leading-snug text-pretty underline-offset-4 group-hover:underline">{item.title}</span>
        <span className="mt-0.5 block text-base text-white/65">{minutesLabel(item.minutes, locale)}</span>
      </span>
    </LibraryLink>
  );
}

/** Um só artigo em grande, pousado no fundo de uma `LibraryScene`. */
export function LibraryFeature({
  href, eyebrow, title, text, cta, area, hero = false,
}: {
  href: string; eyebrow?: string; title: string; text?: string | null; cta: string; area: string; hero?: boolean;
}) {
  return (
    <LibraryLink
      href={href}
      area={area}
      className={cn('group flex items-end rounded-3xl text-white', hero ? 'min-h-[25rem] lg:min-h-[31rem]' : 'min-h-[25rem] lg:min-h-[27rem]', FOCUS_RING)}
    >
      <span className="block w-full lg:max-w-[36rem]">
        {eyebrow && <span className="mb-2 block text-lg font-semibold text-white/90 [text-shadow:0_1px_12px_rgb(0_0_0/0.6)] lg:mb-3 lg:text-xl">{eyebrow}</span>}
        <h2 className={cn('block font-semibold tracking-[-0.035em] text-balance [text-shadow:0_2px_24px_rgb(0_0_0/0.45)]', hero ? 'text-[2.25rem] leading-[1.04] lg:text-[4rem] lg:leading-[1]' : 'text-[2rem] leading-[1.08] lg:text-[3.25rem] lg:leading-[1.04]')}>{title}</h2>
        {text && <span className="mt-3 line-clamp-3 block text-[17px] leading-snug text-white/90 [text-shadow:0_1px_12px_rgb(0_0_0/0.6)] lg:mt-5 lg:max-w-[29rem] lg:text-xl lg:leading-normal">{text}</span>}
        <span className="mt-5 inline-flex h-[3.25rem] items-center rounded-full bg-white px-7 text-lg font-semibold text-ink transition-colors group-hover:bg-white/90 lg:mt-7">{cta}</span>
      </span>
    </LibraryLink>
  );
}
