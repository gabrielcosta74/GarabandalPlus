'use client';

import { useEffect, useRef, useState } from 'react';
import { CONTAINER } from '../../home/ui';
import type { DonationCopy } from './content';
import styles from './landing.module.css';

const VIDEO_SRC = 'https://pntzzuxzjnzksubbjfvj.supabase.co/storage/v1/object/public/site-content/Obra%20Urgente%20em%20Garabandal_%20Ajude-nos%20a%20Construir!-2-2-2.mp4';
const PILL = 'flex h-16 cursor-pointer items-center justify-center rounded-full transition-[background-color,transform] duration-200 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white active:scale-[0.98]';

/**
 * O apelo, em ecrã cheio: um plano lento e mudo do telhado em ruína, tirado do
 * próprio vídeo. Carregar abre o vídeo completo, com som, e no fim pede a doação.
 */
export default function HouseFilm({ copy, onDonate }: { copy: DonationCopy; onDonate: () => void }) {
    const loop = useRef<HTMLVideoElement>(null);
    const theatre = useRef<HTMLDialogElement>(null);
    const film = useRef<HTMLVideoElement>(null);
    const donateNext = useRef(false);
    const [open, setOpen] = useState(false);
    const [ended, setEnded] = useState(false);

    // O plano de fundo só é pedido, e só corre, quando está à vista.
    useEffect(() => {
        const node = loop.current;
        if (!node || open || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        const observer = new IntersectionObserver(([entry]) => {
            if (entry.isIntersecting) node.play().catch(() => { /* fica a fotografia */ });
            else node.pause();
        }, { rootMargin: '200px 0px' });
        observer.observe(node);
        return () => { observer.disconnect(); node.pause(); };
    }, [open]);

    useEffect(() => {
        if (!open) return;
        const { body } = document;
        const overflow = body.style.overflow;
        body.style.overflow = 'hidden';
        return () => { body.style.overflow = overflow; };
    }, [open]);

    // Chamado dentro do toque, para o telemóvel deixar tocar com som.
    // O ficheiro tem 47 MB: só é pedido aqui.
    const play = () => {
        const node = film.current;
        if (!node) return;
        if (!node.src) node.src = VIDEO_SRC;
        node.currentTime = 0;
        setEnded(false);
        setOpen(true);
        if (!theatre.current?.open) theatre.current?.showModal();
        node.play().catch(() => { /* os controlos nativos ficam disponíveis */ });
    };
    const close = () => theatre.current?.close();

    return (
        <section aria-labelledby="donation-film" className={styles.film}>
            <video ref={loop} muted loop playsInline preload="none" poster="/images/donations/casa-apelo.webp" tabIndex={-1} aria-hidden className={styles.filmLoop}>
                <source src="/videos/casa-apelo-720.mp4" type="video/mp4" media="(max-width: 767px)" />
                <source src="/videos/casa-apelo.mp4" type="video/mp4" />
            </video>
            <div className={styles.filmShade} aria-hidden />
            <div className={`${CONTAINER} relative pb-[10.5rem] lg:pb-24`}>
                <h2 id="donation-film" className="max-w-[15ch] text-[clamp(2.625rem,1.6rem+4.4vw,5.5rem)] font-semibold leading-[1.02] tracking-[-0.045em] text-balance">{copy.film.title}</h2>
                <p className="mt-5 max-w-[34rem] text-xl font-medium leading-relaxed text-pretty lg:mt-7 lg:text-2xl lg:leading-relaxed">{copy.film.text}</p>
                <button type="button" onClick={play} className={`${PILL} mt-8 w-full gap-4 bg-white pl-3 pr-8 text-ink hover:bg-white/90 sm:w-auto lg:mt-10`}>
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand text-white">
                        <svg viewBox="0 0 24 24" className="ml-0.5 h-5 w-5" fill="currentColor" aria-hidden><path d="M7 4.5v15l12.5-7.5z" /></svg>
                    </span>
                    <span className="text-lg font-semibold tracking-[-0.015em]">{copy.film.play}</span>
                    <span className="text-base tabular-nums text-muted">1:58</span>
                </button>
                {copy.film.note && <p className="mt-4 text-[15px]">{copy.film.note}</p>}
            </div>

            <dialog
                ref={theatre}
                aria-label={copy.film.play}
                className={styles.theatre}
                onClose={() => {
                    film.current?.pause();
                    setOpen(false);
                    // Só depois de fechar: cada janela guarda e repõe o deslizar da página.
                    if (donateNext.current) onDonate();
                    donateNext.current = false;
                }}
            >
                <video ref={film} controls={!ended} playsInline preload="none" onPlay={() => setEnded(false)} onEnded={() => setEnded(true)} className="h-full w-full object-contain" />
                {ended && (
                    <div className={styles.filmEnd}>
                        <p className="max-w-[12ch] text-[clamp(2.75rem,1.8rem+4vw,5rem)] font-semibold leading-[1.02] tracking-[-0.045em] text-balance">{copy.film.endTitle}</p>
                        <p className="mt-5 max-w-[28rem] text-lg leading-relaxed text-pretty">{copy.film.endText}</p>
                        <button type="button" onClick={() => { donateNext.current = true; close(); }} className={`${PILL} mt-9 w-full max-w-sm bg-brand hover:bg-brand-700`}>
                            <span className="text-lg font-semibold tracking-[-0.015em]">{copy.give.button}</span>
                        </button>
                        <button type="button" onClick={play} className="mt-3 min-h-12 cursor-pointer px-4 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-white">
                            <span className="text-base font-semibold">{copy.film.again}</span>
                        </button>
                    </div>
                )}
                <button type="button" aria-label={copy.film.close} onClick={close} className={styles.theatreClose}>
                    <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><path d="M6 6l12 12M18 6L6 18" /></svg>
                </button>
            </dialog>
        </section>
    );
}
