'use client';

import { useRef, useState } from 'react';
import { Pause, Play, RotateCcw } from 'lucide-react';
import styles from './success.module.css';

// A imagem final também é a alternativa para movimento reduzido ou leitura bloqueada.
export default function HouseLight({ isEn, spanish, onReplay }: { isEn: boolean; spanish: boolean; onReplay: () => void }) {
    const video = useRef<HTMLVideoElement>(null);
    const [status, setStatus] = useState<'idle' | 'playing' | 'paused' | 'ended' | 'unavailable'>('idle');
    const playing = status === 'playing';
    const ended = status === 'ended';
    const Icon = playing ? Pause : ended ? RotateCcw : Play;
    const label = playing ? (isEn ? 'Pause' : 'Pausar') : ended ? (spanish ? 'Volver a ver' : isEn ? 'Replay' : 'Rever') : (isEn ? 'Play' : 'Reproduzir');

    return (
        <div className={styles.film}>
            <video ref={video} muted autoPlay playsInline disablePictureInPicture aria-hidden="true"
                poster="/images/donations/casa-acesa.webp"
                onPlaying={() => setStatus('playing')}
                onPause={event => setStatus(event.currentTarget.ended ? 'ended' : 'paused')}
                onEnded={() => setStatus('ended')}
                onError={() => setStatus('unavailable')}>
                <source media="(prefers-reduced-motion: no-preference)" src="/videos/casa-agradecimento.mp4"
                    type="video/mp4" onError={() => setStatus('unavailable')} />
            </video>
            {status !== 'unavailable' && (
                <button type="button" className={styles.play} aria-label={label}
                    onClick={() => {
                        const element = video.current;
                        if (!element) return;
                        if (ended) onReplay();
                        if (playing) element.pause();
                        else void element.play().catch(() => setStatus('unavailable'));
                    }}>
                    <Icon size={18} aria-hidden />
                </button>
            )}
        </div>
    );
}
