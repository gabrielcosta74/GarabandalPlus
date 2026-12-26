import Image from 'next/image';
import type { Cover } from '../../lib/library/curation';
import { cn } from '../../lib/utils';
import { LibraryLink } from '../library/LibraryLink';

/** Quadrado com fotografia e o nome em baixo. `note` só aparece onde há espaço. */
export function HomeTile({ href, area, label, note, cover, sizes, className }: {
  href: string; area: string; label: string; note?: string; cover: Cover; sizes: string; className?: string;
}) {
  return (
    <LibraryLink
      href={href}
      area={area}
      event="home_clicked"
      className={cn('group relative isolate flex items-end overflow-hidden rounded-[1.25rem] bg-ink p-3.5 text-white outline-none transition-transform duration-200 focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 motion-safe:active:scale-[0.98] lg:rounded-3xl lg:p-5', className)}
    >
      <Image src={cover.src} alt="" fill sizes={sizes} style={{ objectPosition: cover.focus }} className="-z-20 object-cover transition-transform duration-700 ease-out group-hover:scale-[1.04] motion-reduce:transition-none" />
      <span aria-hidden="true" className="absolute inset-0 -z-10 bg-[linear-gradient(to_top,rgb(6_7_9/0.9),rgb(6_7_9/0.45)_34%,transparent_72%)]" />
      <span className="block min-w-0">
        <span className="block text-[1.1875rem] font-semibold leading-[1.15] tracking-[-0.02em] text-balance max-[359px]:text-[1.0625rem] lg:text-[1.375rem]">{label}</span>
        {note && <span className="mt-1.5 hidden text-base leading-snug text-white/80 sm:block">{note}</span>}
      </span>
    </LibraryLink>
  );
}
