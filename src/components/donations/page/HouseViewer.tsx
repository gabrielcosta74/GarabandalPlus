'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { Box, DoorOpen, ChevronLeft, ChevronRight, Minus, Plus, X } from 'lucide-react';
import type { DonationCopy } from './content';
import type { HouseView } from './houseRenderer';
import styles from './houseViewer.module.css';

const views: Record<'front' | 'patio' | 'balcony', HouseView> = {
    front: { angle: 0.09, elevation: 0.24, zoom: 1, centre: [6.83, -1.7, 2.98] },
    patio: { angle: 0.54, elevation: 0.85, zoom: 1.49, centre: [5.4, -3.2, 1.85] },
    balcony: { angle: -0.31, elevation: 0.13, zoom: 2.45, centre: [6.9, -0.7, 3.5] },
};
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
type Copy = DonationCopy['model'];

const rooms = ['sala', 'cozinha', 'quarto', 'banho', 'chale', 'quarto-rc', 'arrumos'];
const photos = [3470, 3466, 3468, 3469, 3479, 3485];
type Mode = 'exterior' | 'interior' | 'photos';

export default function HouseViewer({ copy }: { copy: Copy }) {
    const dialog = useRef<HTMLDialogElement>(null);
    const [open, setOpen] = useState(false);
    const [mode, setMode] = useState<Mode>('exterior');
    const [room, setRoom] = useState(0);
    const [photo, setPhoto] = useState(0);

    useEffect(() => {
        if (!open) return;
        const previous = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        return () => { document.body.style.overflow = previous; };
    }, [open]);

    function openVisit(section: Mode) {
        setMode(section);
        dialog.current?.showModal();
        setOpen(true);
    }

    return (
        <>
            <div className="flex shrink-0 flex-wrap items-center justify-center gap-2 text-sm sm:text-base">
                <button type="button" aria-haspopup="dialog"
                    className="inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-full bg-brand/10 px-4 font-semibold text-brand hover:bg-brand/15"
                    onClick={() => openVisit('interior')}>
                    <DoorOpen size={19} aria-hidden />{copy.interior}
                </button>
                <button type="button" aria-haspopup="dialog"
                    className="inline-flex min-h-12 shrink-0 cursor-pointer items-center justify-center gap-2.5 rounded-full bg-brand px-4 font-semibold text-white hover:bg-brand-700 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand"
                    onClick={() => openVisit('exterior')}>
                    <Box size={20} aria-hidden />{copy.open}
                </button>
            </div>
            <dialog ref={dialog} aria-label={copy.title} className={styles.dialog}
                onClose={() => setOpen(false)}
                onClick={event => { if (event.target === dialog.current) dialog.current.close(); }}>
                <div className={styles.panel}>
                    <header className="flex items-center justify-between gap-3 px-5 pt-4 sm:px-7 sm:pt-6">
                        <div>
                            <h3 className="text-xl font-semibold tracking-tight sm:text-2xl">{copy.title}</h3>
                            <p className="text-sm text-muted">{mode === 'exterior' ? copy.note : mode === 'photos' ? copy.photoNote : copy.insideNote}</p>
                        </div>
                        <button className={styles.circle} type="button" aria-label={copy.close} onClick={() => dialog.current?.close()}><X size={21} /></button>
                    </header>
                    <div className={styles.modes}>
                        {(['exterior', 'interior', 'photos'] as const).map(item => (
                            <button type="button" className={styles.preset} key={item}
                                aria-pressed={mode === item} onClick={() => setMode(item)}>{copy[item]}</button>
                        ))}
                    </div>
                    {open && mode === 'photos' && (
                        <>
                            <Photo key={photo} index={photo} copy={copy} />
                            <footer className={styles.footer}>
                                <Picker copy={copy} title={copy.choosePhoto} items={copy.pictures} index={photo} select={setPhoto} />
                            </footer>
                        </>
                    )}
                    {open && mode !== 'photos' && (
                        <InteractiveHouse key={mode} copy={copy}
                            room={mode === 'interior' ? rooms[room] : undefined}
                            picker={mode === 'interior' && (
                                <Picker copy={copy} title={copy.room} items={copy.rooms} index={room} select={setRoom} />
                            )} />
                    )}
                </div>
            </dialog>
        </>
    );
}

function Photo({ copy, index }: { copy: Copy; index: number }) {
    const [failed, setFailed] = useState(false);
    return (
        <div className={styles.stage}>
            {failed ? <p role="status">{copy.photoError}</p> :
                <Image src={`/images/donations/casa-atual-${photos[index]}.webp`} alt={copy.descriptions[index]}
                    fill unoptimized className="object-contain" onError={() => setFailed(true)} />}
        </div>
    );
}

function Picker({ copy, title, items, index, select }: {
    copy: Copy; title: string; items: string[]; index: number; select: (value: number) => void;
}) {
    return (
        <div className={styles.picker}>
            <button type="button" className={styles.circle} aria-label={copy.previous}
                onClick={() => select((index + items.length - 1) % items.length)}><ChevronLeft size={20} /></button>
            <select className={styles.select} aria-label={title} value={index} onChange={event => select(Number(event.target.value))}>
                {items.map((item, i) => <option key={item} value={i}>{i + 1}. {item}</option>)}
            </select>
            <button type="button" className={styles.circle} aria-label={copy.next}
                onClick={() => select((index + 1) % items.length)}><ChevronRight size={20} /></button>
        </div>
    );
}

function InteractiveHouse({ copy, room, picker }: { copy: Copy; room?: string; picker: React.ReactNode }) {
    const panorama = room ? `/images/donations/casa-360-${room}.webp` : undefined;
    const canvas = useRef<HTMLCanvasElement>(null);
    const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');
    const [selected, setSelected] = useState<keyof typeof views | null>('front');
    const view = useRef(views.front);
    const redraw = useRef<() => void>(() => {});
    const pointers = useRef(new Map<number, { x: number; y: number }>());

    const update = (patch: Partial<HouseView>, preset: keyof typeof views | null = null) => {
        view.current = { ...view.current, ...patch };
        setSelected(preset);
        redraw.current();
    };
    const zoom = (factor: number) => update({ zoom: clamp(view.current.zoom * factor, 0.72, 3.4) });
    const rotate = (dx: number, dy: number) => update({
        angle: panorama ? view.current.angle - dx : clamp(view.current.angle - dx, -1.35, 1.35),
        elevation: clamp(view.current.elevation + dy, panorama ? -1.5 : 0.045, panorama ? 1.5 : 1.29),
    });

    useEffect(() => {
        const node = canvas.current!;
        setStatus('loading');
        pointers.current.clear();
        if (panorama) {
            view.current = { ...views.front, angle: room === 'banho' ? -0.94 : room === 'cozinha' ? -0.35 : 0, elevation: -0.13, zoom: 1 };
        }
        const controller = new AbortController();
        const { signal } = controller;
        let frame = 0;
        const observer = new ResizeObserver(() => redraw.current());
        const fail = () => {
            if (!signal.aborted) setStatus('failed');
            controller.abort();
        };
        node.addEventListener('webglcontextlost', fail, { signal });
        const start = async () => {
            const createRenderer = panorama
                ? (await import('./panoramaRenderer')).createPanorama
                : (await import('./houseRenderer')).createRenderer;
            if (signal.aborted) return;
            const draw = await createRenderer(node, signal, panorama ?? '');
            if (signal.aborted) return;
            redraw.current = () => {
                if (!frame) frame = requestAnimationFrame(() => { frame = 0; draw(view.current); });
            };
            observer.observe(node);
            draw(view.current);
            setStatus('ready');
        };
        start().catch(fail);
        return () => {
            controller.abort();
            observer.disconnect();
            cancelAnimationFrame(frame);
            redraw.current = () => {};
        };
    }, [panorama, room]);

    const span = () => {
        const [p, q] = pointers.current.values();
        return Math.max(1, Math.hypot(p.x - q.x, p.y - q.y));
    };

    return (
        <>
            <div className={styles.stage}>
                <canvas ref={canvas} className={styles.canvas} style={{ visibility: status === 'ready' ? 'visible' : 'hidden' }} tabIndex={status === 'ready' ? 0 : -1}
                    aria-label={copy.controls}
                    onPointerDown={event => {
                        if (event.button !== 0 || pointers.current.size >= 2) return;
                        event.currentTarget.setPointerCapture(event.pointerId);
                        pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
                    }}
                    onPointerMove={event => {
                        const last = pointers.current.get(event.pointerId);
                        if (!last) return;
                        const distance = pointers.current.size === 2 ? span() : 0;
                        pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
                        if (distance) zoom(span() / distance);
                        else rotate((event.clientX - last.x) * 0.007, (event.clientY - last.y) * 0.006);
                    }}
                    onPointerUp={event => pointers.current.delete(event.pointerId)}
                    onPointerCancel={event => pointers.current.delete(event.pointerId)}
                    onLostPointerCapture={event => pointers.current.delete(event.pointerId)}
                    onWheel={event => zoom(Math.exp(clamp(-event.deltaY * 0.002, -0.32, 0.32)))}
                    onKeyDown={event => {
                        switch (event.key) {
                            case 'ArrowLeft': rotate(-0.15, 0); break;
                            case 'ArrowRight': rotate(0.15, 0); break;
                            case 'ArrowUp': rotate(0, 0.1); break;
                            case 'ArrowDown': rotate(0, -0.1); break;
                            case '+': case '=': zoom(1.2); break;
                            case '-': zoom(1 / 1.2); break;
                            default: return;
                        }
                        event.preventDefault();
                    }} />
                {status === 'loading' && <p role="status" className="absolute inset-0 grid place-items-center text-muted">{copy.loading}</p>}
                {status === 'failed' && (panorama
                    ? <div role="img" aria-label={copy.rooms[rooms.indexOf(room ?? '')]} className={styles.still}
                        style={{ backgroundImage: `url(/images/donations/casa-fixa-${room}.webp)` }} />
                    : <div role="img" aria-label={copy.front} className={styles.poster} />)}
            </div>
            <footer className={styles.footer}>
                {(status === 'ready' || panorama) && (
                    <div className={styles.controls}>
                        {picker || <div className="flex items-center rounded-full bg-white p-1 shadow-sm">
                            {(['front', 'patio', 'balcony'] as const).map(key => (
                                <button key={key} type="button" className={styles.preset}
                                    aria-pressed={selected === key} onClick={() => update(views[key], key)}>
                                    {copy[key]}
                                </button>
                            ))}
                        </div>}
                        {status === 'ready' && <div className={styles.zoom}>
                            <button type="button" className={styles.circle} aria-label={copy.zoomOut} onClick={() => zoom(1 / 1.25)}><Minus size={19} /></button>
                            <button type="button" className={styles.circle} aria-label={copy.zoomIn} onClick={() => zoom(1.25)}><Plus size={19} /></button>
                        </div>}
                    </div>
                )}
                <p role="status" className="text-center text-sm text-muted">{status === 'failed' ? (panorama ? copy.roomFallback : copy.fallback) : status === 'ready' ? copy.hint : ''}</p>
            </footer>
        </>
    );
}
