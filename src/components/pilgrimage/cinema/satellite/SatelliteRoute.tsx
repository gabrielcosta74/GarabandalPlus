"use client";

import { useSiteLocale } from '../../../../contexts/LocaleContext';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Film, FilmState } from './film';
import type { SatelliteRoute as Route } from './routes';
import './satellite.css';

/** Espera que a página acabe de carregar, para o mapa nunca atrasar o hero. */
const whenIdle = (signal: AbortSignal) =>
    new Promise<void>((resolve) => {
        const idle = () => {
            if (signal.aborted) return;
            if ('requestIdleCallback' in window) window.requestIdleCallback(() => resolve(), { timeout: 1500 });
            else setTimeout(resolve, 200);
        };
        if (document.readyState === 'complete') idle();
        else window.addEventListener('load', idle, { once: true, signal });
    });

/**
 * O caminho visto do céu: a câmara segue a estrada de lugar em lugar e mostra uma
 * fotografia à chegada. Tudo cabe num ecrã, por cima da barra de inscrição.
 * Se o aparelho não conseguir mostrar o mapa, chama onFail e a secção volta ao desenho simples.
 */
export default function SatelliteRoute({
    route,
    heading,
    isEn,
    onFail,
}: {
    route: Route;
    heading: ReactNode;
    isEn: boolean;
    onFail: () => void;
}) {
    const isSpanishUI = useSiteLocale().locale === 'es';
    const root = useRef<HTMLDivElement>(null);
    const stage = useRef<HTMLDivElement>(null);
    const canvas = useRef<HTMLCanvasElement>(null);
    const labels = useRef<HTMLDivElement>(null);
    const head = useRef<HTMLDivElement>(null);
    const card = useRef<HTMLDivElement>(null);
    const list = useRef<HTMLOListElement>(null);
    const film = useRef<Film | null>(null);
    const fail = useRef(onFail);
    fail.current = onFail;

    const [ready, setReady] = useState(false);
    const [state, setState] = useState<FilmState>({ status: 'paused', canShowAll: true });
    const [place, setPlace] = useState(-1);
    const [visited, setVisited] = useState(-1);
    /** Lugar no cartão: fica o anterior enquanto o cartão se apaga. */
    const [shown, setShown] = useState<{ index: number; visible: boolean }>({ index: -1, visible: false });

    useEffect(() => {
        const stop = new AbortController();
        const near = new IntersectionObserver(
            ([entry]) => {
                if (!entry.isIntersecting) return;
                near.disconnect();
                void (async () => {
                    try {
                        await whenIdle(stop.signal);
                        const { createSatelliteFilm } = await import('./film');
                        if (stop.signal.aborted) return;
                        film.current = await createSatelliteFilm(
                            {
                                route,
                                isEn,
                                stage: stage.current!,
                                canvas: canvas.current!,
                                labels: labels.current!,
                                heading: head.current!,
                                card: card.current!,
                                onReady: () => setReady(true),
                                onPlace: (index, done) => {
                                    setPlace(index);
                                    setVisited(done);
                                },
                                onState: setState,
                            },
                            stop.signal,
                        );
                    } catch {
                        if (!stop.signal.aborted) fail.current();
                    }
                })();
            },
            { rootMargin: '600px' },
        );
        near.observe(stage.current!);
        return () => {
            stop.abort();
            near.disconnect();
            film.current?.destroy();
            film.current = null;
        };
    }, [route, isEn]);

    // cartão: apaga-se, espera pela fotografia já descodificada e só depois aparece
    useEffect(() => {
        setShown((prev) => ({ ...prev, visible: false }));
        if (place < 0) return;
        let live = true;
        const src = (i: number) => `${route.base}/fotos/${route.places[i].photo}.webp`;
        const photo = new Image();
        photo.src = src(place);
        const fade = new Promise((resolve) => setTimeout(resolve, 240));
        void Promise.all([photo.decode().catch(() => undefined), fade]).then(() => {
            if (!live) return;
            setShown({ index: place, visible: true });
            if (route.places[place + 1]) new Image().src = src(place + 1);
        });
        return () => {
            live = false;
        };
    }, [place, route]);

    // no telemóvel a lista desliza para manter o lugar atual à vista (sem mexer na página)
    useEffect(() => {
        const ol = list.current;
        const li = ol?.children[place] as HTMLElement | undefined;
        if (!ol || !li) return;
        const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        ol.scrollTo({ left: li.offsetLeft - ol.offsetLeft - (ol.clientWidth - li.offsetWidth) / 2, behavior: calm ? 'auto' : 'smooth' });
    }, [place]);

    const now = shown.index >= 0 ? route.places[shown.index] : null;
    const days = now
        ? `${isEn ? (now.days.length > 1 ? 'Days' : 'Day') : now.days.length > 1 ? 'Dias' : 'Dia'} ${now.days.length > 2 ? `${now.days[0]} ${isEn ? 'to' : 'a'} ${now.days[now.days.length - 1]}` : now.days.join(isEn ? ' and ' : ' e ')}`
        : '';
    const mainLabel = {
        playing: isEn ? 'Pause' : 'Pausar',
        paused: isEn ? 'Continue' : 'Continuar',
        ended: isEn ? 'Watch again' : 'Ver de novo',
    }[state.status];

    const goTo = (index: number) => {
        film.current?.goTo(index);
        const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        root.current?.scrollIntoView({ block: 'nearest', behavior: calm ? 'auto' : 'smooth' });
    };

    return (
        <div ref={root} className="pg-sat">
            <div ref={stage} className="pg-sat-stage" data-ready={ready || undefined}>
                <canvas ref={canvas} className="pg-sat-canvas" aria-hidden />
                <div className="pg-sat-edges" aria-hidden />
                <div ref={labels} className="pg-sat-labels" aria-hidden />
                <div ref={head} className="pg-sat-head">{heading}</div>
                <div ref={card} className="pg-sat-card" data-visible={shown.visible || undefined} aria-live={state.status === 'playing' ? 'off' : 'polite'}>
                    <div className="pg-sat-photo">
                        {now && <img key={now.photo} src={`${route.base}/fotos/${now.photo}.webp`} alt={isEn ? now.captionEn : now.caption} width={780} height={520} decoding="async" />}
                    </div>
                    {now && (
                        <div>
                            <p>{days}</p>
                            <h3>{(isEn && now.nameEn) || now.name}</h3>
                            <p>{isEn ? now.captionEn : now.caption}</p>
                        </div>
                    )}
                </div>
                {ready ? (
                    <div className="pg-sat-controls">
                        <button type="button" onClick={() => film.current?.toggle()}>{mainLabel}</button>
                        {state.canShowAll && <button type="button" onClick={() => film.current?.showAll()}>{isSpanishUI ? "Ver todo" : isEn ? 'See the whole route' : 'Ver tudo'}</button>}
                    </div>
                ) : (
                    <p className="pg-sat-loading" role="status">{isSpanishUI ? "Cargando ruta..." : isEn ? 'Loading the route…' : 'A carregar o percurso…'}</p>
                )}
            </div>
            <nav className="pg-sat-places" aria-label={isSpanishUI ? "Lugares de la ruta" : isEn ? 'Places along the route' : 'Lugares do percurso'}>
                <ol ref={list}>
                    {route.places.map((p, i) => (
                        <li key={p.photo}>
                            <button type="button" disabled={!ready} aria-current={i === place ? 'true' : undefined} data-visited={i <= visited || undefined} onClick={() => goTo(i)}>
                                {(isEn && p.nameEn) || p.name}
                            </button>
                        </li>
                    ))}
                </ol>
            </nav>
        </div>
    );
}

/** Créditos exigidos pelas licenças do mapa e das fotografias, recolhidos para não pesar na página. */
export function SatelliteCredits({ route, isEn }: { route: Route; isEn: boolean }) {
    const isSpanishUI = useSiteLocale().locale === 'es';
    return (
        <details className="pg-sat-credits">
            <summary>{isSpanishUI ? "Créditos del mapa y de las fotografías" : isEn ? 'Map and photo credits' : 'Créditos do mapa e das fotografias'}</summary>
            <p>
                {isSpanishUI ? "Imagen satelital: " : isEn ? 'Satellite image: ' : 'Imagem de satélite: '}
                <a href="https://cloudless.eox.at" target="_blank" rel="noopener noreferrer">EOxCloudless</a>, EOX IT Services GmbH{' '}
                {isSpanishUI ? "(contiene datos Copernicus Sentinel 2017 modificados), " : isEn ? '(contains modified Copernicus Sentinel data 2017), ' : '(contém dados Copernicus Sentinel 2017 modificados), '}
                <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a>
                {isSpanishUI ? ", con color y luz alteradas. Relevo: " : isEn ? ', colour and light adjusted. Terrain: ' : ', com cor e luz alteradas. Relevo: '}Terrain Tiles (Mapzen).{' '}
                {isSpanishUI ? "Carreteras: © " : isEn ? 'Roads: © ' : 'Estradas: © '}
                <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>
                {isSpanishUI ? " y colaboradores. Fotografías recortadas: " : isEn ? ' contributors. Cropped photos: ' : ' e colaboradores. Fotografias recortadas: '}
                {route.credits.map((c, i) => (
                    <span key={c.place}>
                        {i > 0 && '; '}
                        <a href={c.href} target="_blank" rel="noopener noreferrer">{c.place}, {c.author}</a> (<a href={c.licenceHref} target="_blank" rel="noopener noreferrer">{c.licence}</a>)
                    </span>
                ))}
                .
            </p>
        </details>
    );
}
