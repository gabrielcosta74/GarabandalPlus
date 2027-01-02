'use client';

import { useEffect, useRef, type PointerEvent } from 'react';
import Image from 'next/image';
import HouseViewer from './HouseViewer';
import { animate, motion, useInView, useMotionValue, useReducedMotion, useTransform } from 'framer-motion';
import type { DonationCopy } from './content';

/**
 * Antes/depois da casa. O divisor abre na percentagem já angariada: a parte
 * direita, restaurada, ocupa exatamente essa fração da imagem.
 */
export default function HouseComparison({ percent, copy }: { percent: number; copy: DonationCopy }) {
    const frame = useRef<HTMLDivElement>(null);
    const range = useRef<HTMLInputElement>(null);
    const touched = useRef(false);
    const dragging = useRef(false);
    const inView = useInView(frame, { once: true, amount: 0.45 });
    const reduceMotion = useReducedMotion();
    const target = 100 - percent;

    const split = useMotionValue(100);
    const left = useTransform(split, (v) => `${v}%`);
    const clipPath = useTransform(split, (v) => `inset(0 0 0 ${v}%)`);
    const todayOpacity = useTransform(split, [10, 22], [0, 1]);
    const projectOpacity = useTransform(split, [78, 90], [1, 0]);

    useEffect(() => {
        if (!inView || touched.current) return;
        if (reduceMotion) {
            split.set(target);
            return;
        }
        const controls = animate(split, target, { duration: 1.8, ease: [0.22, 1, 0.36, 1], delay: 0.15 });
        return () => controls.stop();
    }, [inView, reduceMotion, split, target]);

    useEffect(() => split.on('change', (v) => {
        if (range.current) range.current.value = String(Math.round(v));
    }), [split]);

    const moveTo = (clientX: number) => {
        const rect = frame.current?.getBoundingClientRect();
        if (!rect) return;
        touched.current = true;
        split.stop();
        split.set(Math.min(100, Math.max(0, ((clientX - rect.left) / rect.width) * 100)));
    };

    const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
        if (event.button !== 0) return;
        dragging.current = true;
        event.currentTarget.setPointerCapture(event.pointerId);
        // No toque espera pelo movimento, para não saltar quando se está só a fazer scroll.
        if (event.pointerType === 'mouse') moveTo(event.clientX);
    };
    const stop = () => { dragging.current = false; };

    return (
        <figure id="casa" className="scroll-mt-24">
            <div
                ref={frame}
                onPointerDown={onPointerDown}
                onPointerMove={(event) => { if (dragging.current) moveTo(event.clientX); }}
                onPointerUp={stop}
                onPointerCancel={stop}
                className="relative aspect-[6/5] touch-pan-y cursor-ew-resize select-none overflow-hidden rounded-3xl bg-line has-focus-visible:outline-2 has-focus-visible:outline-offset-4 has-focus-visible:outline-brand sm:aspect-[16/10]"
            >
                <Image src="/images/donations/casa-atual-3470.webp" alt={copy.progress.today} fill draggable={false} sizes="(min-width: 1200px) 1120px, (min-width: 640px) 100vw, 150vw" className="pointer-events-none object-cover object-[17%_center]" />
                <motion.div style={{ clipPath }} className="pointer-events-none absolute inset-0">
                    <Image src="/images/donations/casa-prevista-3470.webp" alt={copy.progress.project} fill draggable={false} sizes="(min-width: 1200px) 1120px, (min-width: 640px) 100vw, 150vw" className="object-cover object-[17%_center]" />
                </motion.div>

                <motion.span style={{ opacity: todayOpacity }} className="pointer-events-none absolute left-4 top-4 rounded-full bg-white px-4 py-2 text-sm font-semibold text-ink sm:left-6 sm:top-6">{copy.progress.today}</motion.span>
                <motion.span style={{ opacity: projectOpacity }} className="pointer-events-none absolute right-4 top-4 rounded-full bg-white px-4 py-2 text-sm font-semibold text-ink sm:right-6 sm:top-6">{copy.progress.project}</motion.span>

                <motion.div style={{ left }} className="pointer-events-none absolute inset-y-0 w-0">
                    <div className="absolute inset-y-0 -left-px w-0.5 bg-white" />
                    <div className="absolute top-1/2 flex h-14 w-14 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white shadow-[0_8px_24px_-6px_rgba(15,27,51,0.5)]">
                        <svg viewBox="0 0 24 24" className="h-6 w-6 text-ink" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                            <path d="M9 7l-5 5 5 5M15 7l5 5-5 5" />
                        </svg>
                    </div>
                </motion.div>

                <input
                    ref={range}
                    type="range"
                    min={0}
                    max={100}
                    step={1}
                    defaultValue={target}
                    aria-label={copy.progress.slider}
                    onChange={(event) => {
                        touched.current = true;
                        split.stop();
                        split.set(Number(event.target.value));
                    }}
                    className="sr-only"
                />
            </div>
            <figcaption className="mt-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="max-w-2xl text-sm leading-relaxed text-muted">{copy.progress.note}</p>
                <HouseViewer copy={copy.model} />
            </figcaption>
        </figure>
    );
}
