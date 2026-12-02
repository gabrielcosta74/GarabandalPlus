'use client';

import Image from 'next/image';
import Link from 'next/link';
import { AnimatePresence, motion, useReducedMotion, type PanInfo } from 'framer-motion';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowUpRight, ChevronLeft, X } from 'lucide-react';

/**
 * Full-screen "showroom": one idea per screen, a segmented progress bar on top,
 * one pill button below, swipe and arrow keys between steps. Behind it, a
 * dimmed, tilted collage of real app screens drifts and shifts with each step.
 * Used by the new-member welcome and the pilgrimage registration onboarding.
 */

export type ShowroomAction = {
  label: ReactNode;
  /** Internal route, rendered as a Next link. */
  href?: string;
  /** External URL, opens in a new tab. */
  externalHref?: string;
  onClick?: () => void;
  /** Move to the next step shortly after the action (e.g. after opening a store). */
  advance?: boolean;
  icon?: ReactNode;
};

export type ShowroomStep = {
  id: string;
  kicker: ReactNode;
  title: ReactNode;
  text?: ReactNode;
  hero: ReactNode;
  /** Put the title above the hero, for steps whose hero is a list to read. */
  titleFirst?: boolean;
  /** Defaults to "next step". Required on the last step. */
  primary?: ShowroomAction;
  /** Defaults to an empty spacer, so the layout does not jump between steps. */
  secondary?: ShowroomAction | null;
  /** Small hint between the two buttons. */
  note?: ReactNode;
  footer?: ReactNode;
};

export type ShowroomLabels = {
  next: string;
  back: string;
  progress: (n: number, total: number) => string;
};

type TopAction = { label: string; href?: string; onClick?: () => void; icon?: 'close' };

export const SPRING = { type: 'spring', stiffness: 380, damping: 36, mass: 0.9 } as const;
/** Slide on a spring, fade on a short tween so text never lingers half-visible. */
const FADE_SLIDE = { x: SPRING, opacity: { duration: 0.26, ease: 'easeOut' }, filter: { duration: 0.26, ease: 'easeOut' } } as const;

const FOCUS = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#80c0fc]';
const PRIMARY =
  `flex min-h-14 w-full items-center justify-center gap-2 rounded-full bg-white px-6 text-center text-[16px] font-semibold tracking-[-0.01em] text-[#0b1220] shadow-[0_10px_30px_-10px_rgba(78,164,246,0.55)] transition-[transform,background-color] duration-150 hover:bg-[#eef3ff] active:scale-[0.98] ${FOCUS}`;
const SECONDARY =
  `flex min-h-11 w-full items-center justify-center rounded-full px-4 text-center text-[15px] font-medium text-white/65 transition-colors hover:text-white ${FOCUS}`;
const ICON_BUTTON =
  `grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white/[0.08] text-white/85 backdrop-blur-md transition-colors hover:bg-white/15 ${FOCUS}`;

const APP_SCREENS = [
  'screen-complete',
  'screen-rosary',
  'screen-catechism',
  'screen-liturgy',
  'screen-prayers',
  'screen-confession',
  'screen-community',
].map(name => `/images/app/${name}.webp`);

export function Showroom({
  steps, labels, ariaLabel, topAction, layout = 'fixed', lockScroll = layout === 'fixed', collage = 'app',
}: {
  steps: ShowroomStep[];
  labels: ShowroomLabels;
  ariaLabel: string;
  /** Top-right control: a text link on most steps, a close icon when `icon: 'close'`. */
  topAction: (index: number, isLast: boolean) => TopAction | null;
  /** fixed: covers the viewport; fill: fills its parent (e.g. a dialog panel); page: one screen tall in the flow. */
  layout?: 'fixed' | 'fill' | 'page';
  lockScroll?: boolean;
  /** Background: app screens, or a list of photos (shown as 4:5 tiles). */
  collage?: 'app' | readonly string[];
}) {
  const reduceMotion = !!useReducedMotion();
  const [[rawIndex, direction], setPosition] = useState<[number, number]>([0, 1]);
  const index = Math.min(rawIndex, steps.length - 1);
  const step = steps[index];
  const isLast = index === steps.length - 1;
  const title = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);
  const total = steps.length;

  const go = useCallback((delta: number) => {
    setPosition(([i]) => [Math.max(0, Math.min(total - 1, Math.min(i, total - 1) + delta)), delta]);
    moved.current = true;
  }, [total]);

  useEffect(() => {
    if (moved.current) title.current?.focus({ preventScroll: true });
  }, [index]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.defaultPrevented || event.altKey || event.metaKey || event.ctrlKey) return;
      const target = event.target;
      if (target instanceof Element && target.closest('input, textarea, select, video, [contenteditable="true"]')) return;
      if (event.key === 'ArrowRight') go(1);
      if (event.key === 'ArrowLeft') go(-1);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go]);

  useEffect(() => {
    if (!lockScroll) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = previous; };
  }, [lockScroll]);

  function onDragEnd(_: unknown, info: PanInfo) {
    const swipe = info.offset.x + info.velocity.x * 0.2;
    if (swipe < -70) go(1);
    else if (swipe > 70) go(-1);
  }

  const slide = reduceMotion
    ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 } }
    : {
      initial: (d: number) => ({ opacity: 0, x: d * 48, filter: 'blur(6px)' }),
      animate: { opacity: 1, x: 0, filter: 'blur(0px)' },
      exit: (d: number) => ({ opacity: 0, x: d * -48, filter: 'blur(6px)' }),
    };

  const primary = step.primary ?? { label: labels.next };
  const top = topAction(index, isLast);
  const root = layout === 'fixed' ? 'fixed inset-0 z-[80]' : layout === 'fill' ? 'relative h-full w-full' : 'relative h-[100svh]';

  return (
    <section aria-roledescription="carousel" aria-label={ariaLabel} className={`${root} isolate overflow-hidden bg-[#060a14] text-white`}>
      <ShowroomCollage step={index} reduceMotion={reduceMotion} images={collage === 'app' ? APP_SCREENS : collage} photo={collage !== 'app'} />

      {/* Scrolls only when a very short screen cannot fit a step. */}
      <div className="relative z-10 h-full overflow-y-auto overscroll-contain">
        <div className="mx-auto flex min-h-full w-full max-w-[440px] flex-col px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-[max(0.875rem,env(safe-area-inset-top))]">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => go(-1)}
              aria-label={labels.back}
              tabIndex={index === 0 ? -1 : 0}
              className={`${ICON_BUTTON} transition-opacity ${index === 0 ? 'pointer-events-none opacity-0' : 'opacity-100'}`}
            >
              <ChevronLeft className="h-5 w-5" aria-hidden="true" />
            </button>
            <div
              role="progressbar"
              aria-label={labels.progress(index + 1, total)}
              aria-valuemin={1}
              aria-valuemax={total}
              aria-valuenow={index + 1}
              className="flex flex-1 gap-1.5"
            >
              {steps.map((s, i) => (
                <span key={s.id} className="relative h-[3px] flex-1 overflow-hidden rounded-full bg-white/15">
                  <motion.span
                    className="absolute inset-0 origin-left rounded-full bg-white"
                    initial={false}
                    animate={{ scaleX: i <= index ? 1 : 0 }}
                    transition={reduceMotion ? { duration: 0 } : { duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                  />
                </span>
              ))}
            </div>
            {top ? <TopControl action={top} /> : <span className="h-10 w-10 shrink-0" aria-hidden="true" />}
          </div>

          <motion.div
            className="relative flex flex-1 touch-pan-y flex-col"
            drag={reduceMotion ? false : 'x'}
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={0.18}
            dragDirectionLock
            onDragEnd={onDragEnd}
          >
            <AnimatePresence mode="popLayout" custom={direction} initial={false}>
              <motion.div
                key={step.id}
                custom={direction}
                variants={slide}
                initial="initial"
                animate="animate"
                exit="exit"
                transition={reduceMotion ? { duration: 0.15 } : FADE_SLIDE}
                className="flex w-full flex-1 flex-col"
              >
                <div className={`flex min-h-[200px] flex-1 items-center justify-center ${step.titleFirst ? 'order-last pb-2 pt-5' : 'py-5'}`}>{step.hero}</div>
                <div className={`text-center ${step.titleFirst ? 'pt-6' : ''}`}>
                  <p className="text-[13px] font-semibold uppercase tracking-[0.14em] text-[#80c0fc]">{step.kicker}</p>
                  <h2
                    ref={title}
                    tabIndex={-1}
                    className="mx-auto mt-3 max-w-[18ch] text-balance text-[clamp(28px,8.4vw,36px)] font-semibold leading-[1.08] tracking-[-0.03em] outline-none"
                  >
                    {step.title}
                  </h2>
                  {step.text && (
                    <p className="mx-auto mt-3 max-w-[32ch] text-pretty text-[16px] leading-[1.5] text-white/65">{step.text}</p>
                  )}
                </div>
              </motion.div>
            </AnimatePresence>
          </motion.div>

          <div className="mt-7 space-y-1.5">
            <ActionControl action={primary} className={PRIMARY} onAdvance={() => go(1)} isLast={isLast} />
            {step.note && <p className="pb-1 pt-1.5 text-center text-xs text-white/45">{step.note}</p>}
            {step.secondary
              ? <ActionControl action={step.secondary} className={SECONDARY} onAdvance={() => go(1)} isLast={isLast} />
              : step.secondary === null ? null : <div aria-hidden="true" className="h-11" />}
            {step.footer}
          </div>
        </div>
      </div>
    </section>
  );
}

function TopControl({ action }: { action: TopAction }) {
  const isIcon = action.icon === 'close';
  const className = isIcon
    ? ICON_BUTTON
    : `flex h-10 shrink-0 items-center rounded-full px-2 text-sm font-medium text-white/60 transition-colors hover:text-white ${FOCUS}`;
  const content = isIcon ? <X className="h-5 w-5" aria-hidden="true" /> : action.label;
  if (action.href) {
    return <Link href={action.href} aria-label={isIcon ? action.label : undefined} className={className}>{content}</Link>;
  }
  return (
    <button type="button" onClick={action.onClick} aria-label={isIcon ? action.label : undefined} className={className}>
      {content}
    </button>
  );
}

function ActionControl({ action, className, onAdvance, isLast }: {
  action: ShowroomAction; className: string; onAdvance: () => void; isLast: boolean;
}) {
  const handle = () => {
    action.onClick?.();
    if (action.externalHref) {
      if (action.advance && !isLast) window.setTimeout(onAdvance, 450);
    } else if (!action.href && (action.advance || !action.onClick) && !isLast) {
      onAdvance();
    }
  };

  if (action.externalHref) {
    return (
      <a href={action.externalHref} target="_blank" rel="noopener noreferrer" className={className} onClick={handle}>
        {action.icon}
        {action.label}
        {!action.icon && <ArrowUpRight className="h-[18px] w-[18px]" aria-hidden="true" />}
      </a>
    );
  }
  if (action.href) {
    return <Link href={action.href} className={className} onClick={action.onClick}>{action.icon}{action.label}</Link>;
  }
  return <button type="button" className={className} onClick={handle}>{action.icon}{action.label}</button>;
}

/* -------------------------------------------------------------------------- */
/*                               Shared visuals                               */
/* -------------------------------------------------------------------------- */

export function Glow({ color, children }: { color: string; children: ReactNode }) {
  return (
    <div className="relative grid place-items-center">
      <div aria-hidden="true" className="absolute h-56 w-56 rounded-full blur-3xl" style={{ background: color }} />
      <div className="relative">{children}</div>
    </div>
  );
}

/** Frosted surface used by lists and tiles inside a step. */
export const GLASS = 'rounded-[20px] border border-white/10 bg-[#0d1528]/70 backdrop-blur-xl';

export function useShowroomMotion() {
  return !!useReducedMotion();
}

const COLUMNS = 5;

function ShowroomCollage({ step, reduceMotion, images, photo }: {
  step: number; reduceMotion: boolean; images: readonly string[]; photo: boolean;
}) {
  const perColumn = photo ? 5 : 4;
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
      <motion.div
        className="absolute left-1/2 top-1/2 h-[160svh] w-[215vw] max-w-[1900px] sm:w-[150vw]"
        initial={false}
        animate={{ x: `calc(-50% - ${step * 18}px)`, y: `calc(-50% - ${step * 14}px)` }}
        transition={reduceMotion ? { duration: 0 } : { type: 'spring', stiffness: 60, damping: 20 }}
      >
        <div className={`grid h-full grid-cols-5 gap-4 overflow-hidden ${photo ? 'opacity-[0.5]' : 'opacity-[0.34]'} [transform:perspective(1800px)_rotateX(22deg)_rotateZ(-14deg)] sm:gap-6`}>
          {Array.from({ length: COLUMNS }, (_, col) => {
            const shots = Array.from({ length: perColumn }, (_, k) => images[(col * (photo ? 3 : 2) + k) % images.length]);
            const up = col % 2 === 0;
            return (
              <div key={col} className={col % 2 ? '-mt-40' : ''}>
                <motion.div
                  className="flex flex-col gap-4 will-change-transform sm:gap-6"
                  animate={reduceMotion ? undefined : { y: up ? ['0%', '-50%'] : ['-50%', '0%'] }}
                  transition={{ duration: 80 + col * 6, ease: 'linear', repeat: Infinity }}
                >
                  {[...shots, ...shots].map((src, k) => (
                    <div key={k} className={`relative overflow-hidden rounded-[18px] ring-1 ring-white/10 ${photo ? 'aspect-[4/5]' : 'aspect-[853/1844]'}`}>
                      <Image src={src} alt="" fill sizes="(max-width: 640px) 35vw, 260px" className={`object-cover ${photo ? 'saturate-[0.7]' : ''}`} />
                    </div>
                  ))}
                </motion.div>
              </div>
            );
          })}
        </div>
      </motion.div>
      {/* Photos get a blue duotone so they sit in the same palette as the app screens. */}
      {photo && <div className="absolute inset-0 bg-[#1b3f9e] opacity-50 mix-blend-color" />}
      {/* Low exposure: vignette and a deep fade toward the text. */}
      <div className="absolute inset-0 bg-[radial-gradient(120%_70%_at_50%_30%,rgba(53,99,233,0.18),transparent_60%)]" />
      <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(6,10,20,0.8)_0%,rgba(6,10,20,0.3)_22%,rgba(6,10,20,0.82)_60%,#060a14_78%)]" />
    </div>
  );
}
