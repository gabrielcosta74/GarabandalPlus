'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '../../lib/utils';
import { LibraryLink } from './LibraryLink';

const ARROW = 'flex h-11 w-11 items-center justify-center rounded-full border transition-colors disabled:hover:bg-transparent';
const TONE = {
  dark: {
    arrow: 'border-white/25 text-white hover:bg-white/10 disabled:border-white/10 disabled:text-white/30',
    solid: 'border-white bg-white text-ink hover:bg-white/85',
    track: 'bg-white/20',
    bar: 'bg-white',
    all: 'text-white/85 decoration-white/35 hover:text-white hover:decoration-white',
  },
  light: {
    arrow: 'border-ink/20 text-ink hover:bg-ink/5 disabled:border-ink/10 disabled:text-ink/25',
    solid: 'border-ink bg-ink text-white hover:bg-ink/85',
    track: 'bg-ink/10',
    bar: 'bg-ink',
    all: 'text-ink decoration-ink/30 hover:decoration-ink',
  },
};

/** Fila de capas. Desliza com o dedo; no computador tem setas, que só aparecem quando há mais para ver. */
export function LibraryRail({ id, title, gutter, allHref, allExternal = false, labels, scene = false, tone = 'dark', compact = false, guide, event, className, children }: {
  id: string;
  title: string;
  gutter: string;
  allHref?: string;
  /** «Ver todos» fora do site, num separador novo. */
  allExternal?: boolean;
  labels: { all: string; previous: string; next: string };
  /** Sobre uma `LibraryScene`: deixa ver a fotografia antes do título. */
  scene?: boolean;
  tone?: keyof typeof TONE;
  /** Fila dentro de outra secção: título pequeno e sem espaço por cima. */
  compact?: boolean;
  /** Mostrar no telemóvel que a fila continua: uma linha de progresso ou, com `arrows`, também as setas. */
  guide?: 'line' | 'arrows';
  event?: 'library_clicked' | 'home_clicked';
  className?: string;
  children: ReactNode;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLSpanElement>(null);
  const [edges, setEdges] = useState({ start: true, end: true });

  const measure = useCallback(() => {
    const el = scroller.current;
    if (!el) return;
    const start = el.scrollLeft < 8;
    const end = el.scrollLeft + el.clientWidth > el.scrollWidth - 8;
    if (bar.current && el.scrollWidth > el.clientWidth) {
      const shown = el.clientWidth / el.scrollWidth;
      bar.current.style.width = `${shown * 100}%`;
      bar.current.style.left = `${Math.min(1 - shown, Math.max(0, el.scrollLeft / el.scrollWidth)) * 100}%`;
    }
    setEdges((current) => (current.start === start && current.end === end ? current : { start, end }));
  }, []);

  useEffect(() => {
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [measure]);

  const more = !(edges.start && edges.end);
  const Heading = compact ? 'h3' : 'h2';
  const move = (direction: 1 | -1) => {
    const el = scroller.current;
    if (!el) return;
    const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollBy({ left: direction * el.clientWidth * 0.75, behavior: smooth ? 'smooth' : 'auto' });
  };

  return (
    <section aria-labelledby={`fila-${id}`} className={cn(scene ? 'pt-60 lg:pt-80' : !compact && 'pt-11 lg:pt-16', className)}>
      <div className={cn('mb-3 flex min-h-11 items-center justify-between gap-4 lg:mb-5', gutter)}>
        <Heading id={`fila-${id}`} className={cn('font-semibold tracking-[-0.025em]', compact ? 'text-xl leading-tight lg:text-2xl' : tone === 'light' ? 'text-[1.75rem] leading-[1.1] lg:text-[2.5rem]' : scene ? 'text-[1.875rem] leading-[1.12] text-balance [text-shadow:0_2px_20px_rgb(0_0_0/0.5)] lg:text-[2.75rem]' : 'text-2xl leading-tight lg:text-[1.875rem] lg:leading-tight')}>{title}</Heading>
        <div className="flex shrink-0 items-center gap-5">
          {allHref && (
            <LibraryLink href={allHref} area={`all_${id}`} event={event} {...(allExternal && { target: '_blank', rel: 'noopener noreferrer' })} aria-label={`${labels.all}: ${title}`} className={cn('flex h-11 items-center text-[17px] font-medium underline underline-offset-[5px]', TONE[tone].all)}>
              {labels.all}
            </LibraryLink>
          )}
          {more && (
            <div className={cn('gap-2', guide === 'arrows' ? 'flex' : 'hidden lg:flex')}>
              <button type="button" onClick={() => move(-1)} disabled={edges.start} aria-label={`${labels.previous}: ${title}`} className={cn(ARROW, TONE[tone].arrow)}><ChevronLeft size={22} aria-hidden="true" /></button>
              <button type="button" onClick={() => move(1)} disabled={edges.end} aria-label={`${labels.next}: ${title}`} className={cn(ARROW, guide === 'arrows' && !edges.end ? TONE[tone].solid : TONE[tone].arrow)}><ChevronRight size={22} aria-hidden="true" /></button>
            </div>
          )}
        </div>
      </div>
      <div ref={scroller} onScroll={measure} className={cn('no-scrollbar flex snap-x snap-proximity scroll-px-5 items-start gap-3.5 overflow-x-auto py-1 lg:scroll-px-[max(2.5rem,calc(50vw-41.5rem))] lg:gap-5', guide && !edges.end && 'max-lg:[mask-image:linear-gradient(to_right,black_82%,rgb(0_0_0/0.25))]', gutter)}>
        {children}
      </div>
      {guide && (
        <div aria-hidden="true" className={cn('mt-4 lg:hidden', gutter, !more && 'hidden')}>
          <span className={cn('relative block h-1 overflow-hidden rounded-full', TONE[tone].track)}>
            <span ref={bar} className={cn('absolute inset-y-0 left-0 rounded-full', TONE[tone].bar)} />
          </span>
        </div>
      )}
    </section>
  );
}
