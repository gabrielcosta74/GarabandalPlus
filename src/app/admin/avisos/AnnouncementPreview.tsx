"use client";

import { Fragment } from 'react';
import { X } from 'lucide-react';
import { tripDates, type AnnouncementInput, type AnnouncementLanguage, type AnnouncementPilgrimage, type AnnouncementProduct } from '../../../lib/app-announcements';
import styles from './AnnouncementPreview.module.css';

const WORDS = {
    pt: { reserve: 'Reservar lugar', waitlist: 'Entrar na lista de espera', book: 'Ver o livro', spots: 'lugares livres', spot: 'lugar livre', last: 'últimos lugares', lastOne: 'último lugar', full: 'Esgotada', until: 'Até', locale: 'pt-BR' },
    en: { reserve: 'Reserve a place', waitlist: 'Join the waiting list', book: 'See the book', spots: 'places left', spot: 'place left', last: 'last places', lastOne: 'last place', full: 'Full', until: 'Until', locale: 'en-US' },
    es: { reserve: 'Reservar plaza', waitlist: 'Entrar en la lista de espera', book: 'Ver el libro', spots: 'plazas libres', spot: 'plaza libre', last: 'últimas plazas', lastOne: 'última plaza', full: 'Completa', until: 'Hasta el', locale: 'es-ES' },
} as const;

const VILLAGE = '/images/app-avisos/aldeia.jpg';

function Message({ after, room, text }: { after: boolean; room: boolean; text: string }) {
    return <>{text.trim().split(/\n\s*\n/).filter(Boolean).map((paragraph, index) => (
        <p key={index} className={[styles.message, (index > 0 || after) && styles.after, room && !index && styles.room].filter(Boolean).join(' ')}>
            {paragraph.trim().split(/\*([^*\n]+)\*/g).map((part, position) => position % 2 ? <strong key={position}>{part}</strong> : <Fragment key={position}>{part}</Fragment>)}
        </p>
    ))}</>;
}

/** Como o aviso fica no telemóvel. As medidas e os textos fixos são os da app. */
export default function AnnouncementPreview({ data, language, pilgrimage, product }: {
    data: AnnouncementInput;
    language: AnnouncementLanguage;
    pilgrimage: AnnouncementPilgrimage | null;
    product: AnnouncementProduct | null;
}) {
    const own = data.texts[language];
    // Sem tradução, a app mostra o português.
    const text = own.title || own.message || own.button ? own : data.texts.pt;
    const words = WORDS[language];
    const money = (value: number) => new Intl.NumberFormat(words.locale, { style: 'currency', currency: product?.currency ?? 'EUR' }).format(value);
    const button = data.buttonAction !== 'none' && text.button ? text.button : null;

    if (data.kind === 'special') return (
        <Phone>
            <div className={`${styles.card} ${styles.special}`}>
                {data.photos[0] ? <img alt="" className={styles.photo} src={data.photos[0].url} style={{ objectPosition: data.photos[0].position }} /> : null}
                <div className={styles.shade} />
                <Close />
                <div className={styles.specialCopy}>
                    <p className={styles.title}>{text.title || 'Título'}</p>
                    {text.message ? <p className={styles.detail}>{text.message}</p> : null}
                    <div className={styles.button}>{button || 'Botão'}</div>
                </div>
            </div>
        </Phone>
    );

    const waitlist = Boolean(pilgrimage && (pilgrimage.free === 0 || pilgrimage.status === 'waitlist'));
    const free = pilgrimage?.free ?? 0;
    const label = data.kind === 'pilgrimage' ? (waitlist ? words.waitlist : text.button || words.reserve)
        : data.kind === 'book' ? text.button || words.book : button;
    const media = data.kind !== 'message' || data.photos.length > 0;
    const copy = data.kind !== 'message' || data.signature || text.title || text.message;
    const single = data.photos[0];
    const height = single ? Math.max(180, Math.min(copy ? 372 : 616, (372 * single.height) / single.width)) : 300;

    return (
        <Phone>
            <div className={`${styles.card} ${data.theme === 'light' ? styles.light : ''}`}>
                <Close plain={!media || data.kind === 'book'} />
                <div className={styles.scroll}>
                    {data.kind === 'book' ? <div className={styles.stage}>{product?.image ? <img alt="" src={product.image} /> : null}</div> : null}
                    {data.kind === 'pilgrimage' ? <img alt="" className={styles.photo} src={single?.url ?? VILLAGE} style={{ height: 300, objectPosition: single?.position ?? 'center' }} /> : null}
                    {data.kind === 'message' && data.photos.length === 1 ? <img alt="" className={styles.photo} src={single.url} style={{ height, objectPosition: single.position }} /> : null}
                    {data.kind === 'message' && data.photos.length > 1 ? (
                        <div className={styles.photos}>{data.photos.map((photo) => <img alt="" className={styles.photo} key={photo.url} src={photo.url} style={{ height: 300, objectPosition: photo.position }} />)}</div>
                    ) : null}
                    {copy ? (
                        <div className={`${styles.copy} ${media ? '' : styles.copyAlone}`}>
                            {data.kind === 'message' ? <>
                                {data.signature ? <div className={`${styles.who} ${media ? '' : styles.room}`}><img alt="" src="/images/app-avisos/icone.png" />Apostolado de Garabandal</div> : null}
                                {text.title ? <p className={`${styles.title} ${!media && !data.signature ? styles.room : ''}`}>{text.title}</p> : null}
                                {text.message ? <Message after={Boolean(text.title)} room={!media && !data.signature && !text.title} text={text.message} /> : null}
                            </> : null}
                            {data.kind === 'pilgrimage' ? <>
                                <p className={styles.title}>{text.title || pilgrimage?.title || 'Escolha a peregrinação'}</p>
                                {pilgrimage ? <>
                                    <p className={styles.detail}>{tripDates(pilgrimage.startDate, pilgrimage.endDate, language)}</p>
                                    <div className={styles.figure}>{waitlist ? <b>{words.full}</b> : <><b>{free}</b>{free === 1 ? words.lastOne : free <= 5 ? words.last : words.spots}</>}</div>
                                    <div className={styles.bar}><i style={{ width: `${waitlist || !pilgrimage.total ? 100 : ((pilgrimage.total - free) / pilgrimage.total) * 100}%` }} /></div>
                                </> : null}
                            </> : null}
                            {data.kind === 'book' ? <>
                                <p className={styles.title}>{text.title || product?.name || 'Escolha o livro'}</p>
                                <p className={styles.detail}>{words.until} {new Intl.DateTimeFormat(words.locale, { day: 'numeric', month: 'long' }).format(new Date(Date.parse(data.endsAt) - 60_000))}</p>
                                {product ? <div className={styles.figure}><b>{money(product.price)}</b>{data.previousPrice ? <s>{money(data.previousPrice)}</s> : null}</div> : null}
                            </> : null}
                        </div>
                    ) : media ? null : <div className={styles.nothing}>Escreva um texto ou junte uma fotografia</div>}
                </div>
                {label ? <div className={styles.footer}><div className={styles.button}>{label}</div></div> : copy ? <div className={styles.footerEmpty} /> : null}
            </div>
        </Phone>
    );
}

function Phone({ children }: { children: React.ReactNode }) {
    return <div aria-label="Pré-visualização do aviso" className={styles.phone} role="group"><span className={styles.island} />{children}</div>;
}

const Close = ({ plain = false }: { plain?: boolean }) => <span aria-hidden="true" className={`${styles.close} ${plain ? styles.closePlain : ''}`}><X size={18} strokeWidth={2.4} /></span>;
