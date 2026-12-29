"use client";

import { useEffect, useRef, useState } from 'react';
import { differenceInCalendarDays, format } from 'date-fns';
import { enUS, pt } from 'date-fns/locale';
import { BedDouble, Check, ChevronLeft, ChevronRight, Info, Mail, MapPin, Plane, Utensils, X } from 'lucide-react';
import { WhatsAppIcon } from '../icons/WhatsAppIcon';
import RichText from '../pilgrimage/RichText';
import BookingSheet from './BookingSheet';
import { buildWhatsAppLink } from '../../lib/chat-config';
import { getDietaryInfo } from '../../lib/pilgrimage-dietary';
import { readMeetingPoint } from '../../lib/pilgrimage-meeting';
import { isRichTextEmpty } from '../../lib/rich-text';
import { parseCivilDate } from '../../lib/utils';
import sheet from './sheet.module.css';
import s from './trip.module.css';

export type TripPilgrim = {
    id?: string;
    full_name?: string | null;
    email?: string | null;
    phone?: string | null;
    room_type?: string | null;
    flight_option?: string | null;
    allergies?: string | null;
    dietary_restrictions?: string | null;
    country?: string | null;
};

export type TripItineraryItem = {
    id: string;
    title?: string | null;
    title_en?: string | null;
    description?: string | null;
    description_en?: string | null;
    day_number?: number | null;
    image_url?: string | null;
    images?: string[] | null;
};

export type TripPilgrimage = {
    title?: string | null;
    slug?: string | null;
    start_date?: string | null;
    end_date?: string | null;
    meeting_point_text?: string | null;
    meeting_point_text_en?: string | null;
    meeting_end_text?: string | null;
    meeting_end_text_en?: string | null;
    flight_departure_time?: string | null;
    flight_return_time?: string | null;
    flight_info_text?: string | null;
    flight_info_text_en?: string | null;
    group_flight_details?: string | null;
    group_flight_details_en?: string | null;
    flight_price_from?: number | null;
    itinerary_summary?: string | null;
    itinerary_summary_en?: string | null;
    included_items?: string[] | null;
    included_items_en?: string[] | null;
    not_included_items?: string[] | null;
    not_included_items_en?: string[] | null;
};

type Day = { number: number; date: Date | null; title: string; stops: { id: string; title: string; text: string | null; photos: string[] }[] };

/** O campo na língua da página; se o inglês estiver vazio, fica o português. */
const localized = (ptValue: string | null | undefined, enValue: string | null | undefined, isEn: boolean) => {
    const value = isEn && !isRichTextEmpty(enValue) ? enValue : ptValue;
    return value && !isRichTextEmpty(value) ? value : null;
};

/** Primeiro e último nome. */
export const shortName = (name?: string | null) => {
    const words = (name ?? '').trim().split(/\s+/);
    return words.length > 2 ? `${words[0]} ${words[words.length - 1]}` : words.join(' ');
};

/** O admin às vezes escreve vários itens na mesma linha da lista. */
const readList = (items: string[] | null | undefined) => Array.from(new Set(
    (Array.isArray(items) ? items : [])
        .flatMap((item) => String(item ?? '').split(/[\n;•]+/u))
        .map((item) => item.replace(/^[\s-]+/, '').trim())
        .filter(Boolean),
));

const civilDate = (value?: string | null) => {
    const date = parseCivilDate(value);
    return Number.isNaN(date.getTime()) ? null : date;
};

/** Só vale se for dos dias da viagem: há voos guardados com o ano errado. */
const flightTime = (value: string | null | undefined, near: Date | null) => {
    const date = value ? new Date(value) : null;
    if (!date || !near || Number.isNaN(date.getTime())) return null;
    return Math.abs(differenceInCalendarDays(date, near)) <= 3 ? date : null;
};

const ROOMS: Record<string, [string, string]> = {
    single: ['Individual', 'Single'],
    double: ['Duplo', 'Double'],
    triple: ['Triplo', 'Triple'],
    quadruple: ['Quádruplo', 'Quadruple'],
    family: ['Familiar', 'Family'],
};

const LEAVING = /^(transfer|regresso|partida para o aeroporto|return|departure)/i;

function readDays(items: TripItineraryItem[], start: Date | null, isEn: boolean): Day[] {
    const byDay = new Map<number, TripItineraryItem[]>();
    items.forEach((item) => {
        const number = Number(item.day_number) || 0;
        byDay.set(number, [...(byDay.get(number) ?? []), item]);
    });
    return [...byDay].sort(([a], [b]) => a - b).map(([number, own]) => {
        const stops = own
            .map((item) => ({
                id: item.id,
                title: localized(item.title, item.title_en, isEn)?.trim() ?? '',
                text: localized(item.description, item.description_en, isEn),
                photos: Array.from(new Set([...(Array.isArray(item.images) ? item.images : []), item.image_url].filter((src): src is string => Boolean(src)))),
            }))
            // No último dia, a partida vem depois das visitas.
            .sort((a, b) => Number(LEAVING.test(a.title)) - Number(LEAVING.test(b.title)));
        const date = start && number > 0 ? new Date(start.getFullYear(), start.getMonth(), start.getDate() + number - 1, 12) : null;
        return { number, date, title: stops[0].title || (isEn ? 'Programme' : 'Programa'), stops };
    });
}

const photosOf = (day: Day) => day.stops.flatMap((stop) => stop.photos);

/** A fotografia da viagem: uma que ainda não esteja nos cartões do roteiro, se houver. */
export const tripPhoto = (itinerary: TripItineraryItem[]): string | null => {
    const days = readDays(itinerary, null, false).map(photosOf);
    return days.map((photos) => photos[1]).find(Boolean) ?? days[0]?.[0] ?? null;
};

/** Onde e a que horas o grupo se encontra. */
export const tripMeeting = (pilgrimage: TripPilgrimage, isEn: boolean) => readMeetingPoint(
    localized(pilgrimage.meeting_point_text, pilgrimage.meeting_point_text_en, isEn),
    civilDate(pilgrimage.start_date)?.getDate(),
);

/** Uma fotografia que não abra desaparece, e fica o fundo escuro. */
function Photo({ src, eager }: { src?: string; eager?: boolean }) {
    const [failed, setFailed] = useState<string | null>(null);
    if (!src || failed === src) return null;
    // As fotografias do roteiro vêm de vários sites, fora do que o next/image aceita.
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt="" loading={eager ? 'eager' : 'lazy'} decoding="async" referrerPolicy="no-referrer" draggable={false} onError={() => setFailed(src)} />;
}

export default function TripInfoPanel({ isEn, pilgrimage, pilgrims, itinerary, onDietary }: {
    isEn: boolean;
    pilgrimage: TripPilgrimage;
    pilgrims: TripPilgrim[];
    itinerary: TripItineraryItem[];
    onDietary: () => void;
}) {
    const t = (ptText: string, enText: string) => (isEn ? enText : ptText);
    const locale = isEn ? enUS : pt;
    const [who, setWho] = useState(0);
    const [flightOpen, setFlightOpen] = useState(false);
    const [dayOpen, setDayOpen] = useState(false);
    const [dayIndex, setDayIndex] = useState(0);
    const strip = useRef<HTMLUListElement>(null);
    const dayBody = useRef<HTMLDivElement>(null);

    const start = civilDate(pilgrimage.start_date);
    const end = civilDate(pilgrimage.end_date);
    const total = start && end ? differenceInCalendarDays(end, start) + 1 : null;
    const until = start ? differenceInCalendarDays(start, new Date()) : null;
    const running = until !== null && until <= 0 && total !== null && 1 - until <= total ? 1 - until : null;

    const days = readDays(itinerary, start, isEn);
    const day = days[dayIndex];
    const today = days.find((item) => item.number === running);
    const heroPhoto = today ? photosOf(today)[0] : tripPhoto(itinerary) ?? undefined;
    const route = localized(pilgrimage.itinerary_summary, pilgrimage.itinerary_summary_en, isEn)?.split(/\s+[-–]\s+/).map((place) => place.trim()).join('\u00a0· ');

    const meet = tripMeeting(pilgrimage, isEn);
    const finish = readMeetingPoint(localized(pilgrimage.meeting_end_text, pilgrimage.meeting_end_text_en, isEn), end?.getDate());
    const ends = [
        ...(meet ? [{ key: 'start', label: t('Encontro com o grupo', 'Meet the group'), date: start, ...meet }] : []),
        ...(finish ? [{ key: 'end', label: t('Fim da viagem', 'End of the trip'), date: end, ...finish }] : []),
    ];

    const included = readList(isEn && pilgrimage.included_items_en?.length ? pilgrimage.included_items_en : pilgrimage.included_items);
    const excluded = readList(isEn && pilgrimage.not_included_items_en?.length ? pilgrimage.not_included_items_en : pilgrimage.not_included_items);

    const person = pilgrims[who] ?? pilgrims[0];
    const groupFlight = localized(pilgrimage.group_flight_details, pilgrimage.group_flight_details_en, isEn);
    const ownFlight = localized(pilgrimage.flight_info_text, pilgrimage.flight_info_text_en, isEn);
    const option = String(person?.flight_option || '').toLowerCase();
    const withGroup = option === 'agency';
    const flightText = withGroup ? groupFlight : ownFlight;
    const flightName = withGroup
        ? t('Com a organização', 'With the organisers')
        // Sem opção registada, as indicações para quem compra o voo continuam a servir.
        : option === 'own' || ownFlight ? t('Por tua conta', 'Arranged by you') : t('Sem voo incluído', 'No flight included');
    const legs = withGroup ? [
        { label: t('Ida', 'Outbound'), at: flightTime(pilgrimage.flight_departure_time, start) },
        { label: t('Volta', 'Return'), at: flightTime(pilgrimage.flight_return_time, end) },
    ].filter((leg): leg is { label: string; at: Date } => leg.at !== null) : [];
    const priceFrom = withGroup && Number(pilgrimage.flight_price_from) > 0 ? Number(pilgrimage.flight_price_from) : null;
    const room = person?.room_type ? ROOMS[String(person.room_type).toLowerCase()]?.[isEn ? 1 : 0] ?? person.room_type : null;
    const dietary = person ? getDietaryInfo(person) : null;

    // Durante a viagem, o roteiro abre no dia de hoje.
    const todayIndex = today ? days.indexOf(today) : 0;
    useEffect(() => {
        const list = strip.current;
        const card = list?.children[todayIndex];
        if (list && card && todayIndex > 0) list.scrollLeft += card.getBoundingClientRect().left - list.getBoundingClientRect().left - 20;
    }, [todayIndex]);

    const showDay = (index: number) => {
        setDayIndex(index);
        setDayOpen(true);
        dayBody.current?.parentElement?.scrollTo(0, 0);
    };
    const slide = (direction: 1 | -1) => {
        const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        strip.current?.scrollBy({ left: direction * strip.current.clientWidth * 0.8, behavior: still ? 'auto' : 'smooth' });
    };

    const flightRow = (
        <>
            <Plane size={21} />
            <span><small>{t('Voo', 'Flight')}</small><b>{flightName}</b></span>
        </>
    );
    const hasFlightDetails = Boolean(flightText || legs.length);
    const title = pilgrimage.title?.replace(/\s{2,}/g, ' ').trim();

    return (
        <div className={s.trip}>
            {until !== null && (
                <div className={s.hero}>
                    <Photo src={heroPhoto} eager />
                    <p>
                        {until > 1 && <><span>{t('Faltam', 'Only')}</span><strong>{until} {t('dias', 'days')}</strong>{isEn && <span>to go</span>}</>}
                        {until === 1 && <strong>{t('É amanhã', 'It’s tomorrow')}</strong>}
                        {until === 0 && <><strong>{t('É hoje', 'It’s today')}</strong><span>{t('Boa peregrinação!', 'Have a blessed pilgrimage!')}</span></>}
                        {until < 0 && (running
                            ? <><span>{t(`Dia ${running} de ${total}`, `Day ${running} of ${total}`)}</span><strong data-long="true">{today?.title ?? t('Boa peregrinação', 'Have a blessed pilgrimage')}</strong></>
                            : <strong data-long="true">{t('Esta viagem já terminou', 'This trip has ended')}</strong>)}
                    </p>
                </div>
            )}

            {ends.length === 0 && days.length === 0 && (
                <p className={s.soon}><Info size={21} />{t(
                    'Ainda estamos a fechar os detalhes da viagem. Recebes um email assim que estiverem prontos.',
                    'We are still closing the trip details. You will get an email as soon as they are ready.',
                )}</p>
            )}

            <div className={s.pair}>
                {ends.length > 0 && (
                    <section>
                        <h2>{t('Onde e quando', 'Where and when')}</h2>
                        <ol className={s.ends}>
                            {ends.map((item) => (
                                <li key={item.key}>
                                    {item.date && (
                                        <time dateTime={format(item.date, 'yyyy-MM-dd')} className={s.date}>
                                            <b>{format(item.date, 'd')}</b>{format(item.date, 'MMM', { locale })}
                                        </time>
                                    )}
                                    <div>
                                        <small>{item.label}</small>
                                        <b>{item.place}</b>
                                        {item.note && <p>{item.note}</p>}
                                        {item.key === 'start' && item.time && !withGroup && until !== null && until >= 0 && (
                                            <p>{t('Chega antes desta hora, para não perderes o grupo.', 'Arrive before this time so you don’t miss the group.')}</p>
                                        )}
                                        <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(item.place)}`} target="_blank" rel="noopener noreferrer">
                                            <MapPin size={17} />{t('Ver no mapa', 'See on the map')}
                                        </a>
                                    </div>
                                    {item.time && <strong>{item.time}</strong>}
                                </li>
                            ))}
                        </ol>
                    </section>
                )}

                {(person || ownFlight) && (
                    <section>
                        <h2>{pilgrims.length > 1 ? t('Quem vai', 'Who is going') : t('Os teus dados', 'Your details')}</h2>
                        {pilgrims.length > 1 && (
                            <div className={s.people}>
                                {pilgrims.map((pilgrim, index) => (
                                    <button key={pilgrim.id || index} type="button" aria-pressed={pilgrim === person} onClick={() => setWho(index)}>
                                        {shortName(pilgrim.full_name) || t('Peregrino', 'Pilgrim')}
                                    </button>
                                ))}
                            </div>
                        )}
                        <div className={s.rows}>
                            {hasFlightDetails
                                ? <button type="button" onClick={() => setFlightOpen(true)}>{flightRow}<em>{t('Ver detalhes', 'See details')}</em><ChevronRight size={19} /></button>
                                : <div>{flightRow}</div>}
                            {person && (
                                <>
                                    <div>
                                        <BedDouble size={21} />
                                        <span><small>{t('Quarto', 'Room')}</small><b>{room || t('Por escolher', 'Not chosen yet')}</b></span>
                                    </div>
                                    <button type="button" onClick={onDietary}>
                                        <Utensils size={21} />
                                        <span>
                                            <small>{t('Alergias', 'Allergies')}</small>
                                            <b data-missing={dietary?.status === 'pending' || undefined}>{dietary?.details
                                                || (dietary?.status === 'none' ? t('Nenhuma', 'None') : t('Falta preencher', 'Missing: please fill in'))}</b>
                                        </span>
                                        <ChevronRight size={19} />
                                    </button>
                                </>
                            )}
                        </div>
                    </section>
                )}
            </div>

            {days.length > 0 ? (
                <section>
                    <div className={s.bar}>
                        <h2>{t('Roteiro', 'Itinerary')}</h2>
                        <div className={s.arrows}>
                            <button type="button" onClick={() => slide(-1)} aria-label={t('Dias anteriores', 'Previous days')}><ChevronLeft size={21} /></button>
                            <button type="button" onClick={() => slide(1)} aria-label={t('Dias seguintes', 'Next days')}><ChevronRight size={21} /></button>
                        </div>
                    </div>
                    {route && <p className={s.route}>{route}</p>}
                    <ul className={s.strip} ref={strip}>
                        {days.map((item, index) => (
                            <li key={item.number}>
                                <button type="button" onClick={() => showDay(index)}>
                                    <Photo src={photosOf(item)[0]} />
                                    <span>
                                        <small>
                                            {item.number > 0 && t(`Dia ${item.number}`, `Day ${item.number}`)}
                                            {item.date && ` · ${format(item.date, 'd MMM', { locale })}`}
                                        </small>
                                        <b>{item.title}</b>
                                    </span>
                                </button>
                            </li>
                        ))}
                    </ul>
                </section>
            ) : route && (
                <section>
                    <h2>{t('Roteiro', 'Itinerary')}</h2>
                    <p className={s.route}>{route}</p>
                </section>
            )}

            <div className={s.pair}>
                {included.length + excluded.length > 0 && (
                    <section>
                        <h2>{t('O que está incluído', 'What’s included')}</h2>
                        <ul className={s.list}>
                            {included.map((item) => <li key={item}><Check size={19} />{item}</li>)}
                            {excluded.map((item) => <li key={item} data-out="true"><X size={19} /><span><span className="sr-only">{t('Não incluído: ', 'Not included: ')}</span>{item}</span></li>)}
                        </ul>
                    </section>
                )}
                <section>
                    <h2>{t('Precisas de ajuda?', 'Need help?')}</h2>
                    <p className={s.help}>{t('Dúvidas sobre a viagem, ou algum dado errado? Fala connosco.', 'Questions about the trip, or something wrong in your details? Talk to us.')}</p>
                    <div className={s.contact}>
                        <a
                            href={buildWhatsAppLink(title || undefined, t(
                                `Olá, tenho uma dúvida sobre a logística da ${title || 'minha peregrinação'}.`,
                                `Hello, I have a question about the logistics of ${title || 'my pilgrimage'}.`,
                            ), isEn)}
                            target="_blank"
                            rel="noopener noreferrer"
                        >
                            <WhatsAppIcon className="h-[22px] w-[22px] text-[#1fa855]" />WhatsApp
                        </a>
                        <a href="mailto:geral@apostoladodegarabandal.com"><Mail size={20} />Email</a>
                    </div>
                </section>
            </div>

            <BookingSheet open={flightOpen} onClose={() => setFlightOpen(false)} isEn={isEn} title={t('O teu voo', 'Your flight')} intro={flightName}>
                {legs.length > 0 && (
                    <div className={sheet.facts}>
                        {legs.map((leg) => (
                            <div key={leg.label}>
                                <dl><dt>{leg.label}</dt><dd data-big="true">{format(leg.at, t("d 'de' MMMM, HH:mm", 'd MMMM, HH:mm'), { locale })}</dd></dl>
                            </div>
                        ))}
                    </div>
                )}
                {flightText && <RichText value={flightText} className={`${withGroup ? 'flight-package-rich' : 'flight-guidance-rich'} ${s.text}`} />}
                {priceFrom && (
                    <p className={sheet.note}>{t('Custo estimado do voo: desde ', 'Estimated flight cost: from ')}
                        {new Intl.NumberFormat(isEn ? 'en-GB' : 'pt-PT', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(priceFrom)}
                    </p>
                )}
            </BookingSheet>

            {day && (
                <BookingSheet
                    open={dayOpen}
                    onClose={() => setDayOpen(false)}
                    isEn={isEn}
                    title={day.title}
                    intro={[day.number > 0 && t(`Dia ${day.number}`, `Day ${day.number}`), day.date && format(day.date, t("EEEE, d 'de' MMMM", 'EEEE, d MMMM'), { locale })].filter(Boolean).join(' · ')}
                    foot={days.length > 1 && (
                        <div className={s.turn}>
                            <button type="button" className={sheet.small} disabled={dayIndex === 0} onClick={() => showDay(dayIndex - 1)}><ChevronLeft size={19} />{t('Anterior', 'Previous')}</button>
                            <button type="button" className={sheet.small} disabled={dayIndex === days.length - 1} onClick={() => showDay(dayIndex + 1)}>{t('Seguinte', 'Next')}<ChevronRight size={19} /></button>
                        </div>
                    )}
                >
                    <div ref={dayBody} key={day.number} className={s.day}>
                        {day.stops.map((stop, index) => (
                            <article key={stop.id}>
                                {index > 0 && stop.title && <h3>{stop.title}</h3>}
                                {stop.photos.length > 0 && dayOpen && (
                                    <div className={s.photos} data-one={stop.photos.length === 1 || undefined}>
                                        {stop.photos.map((src) => <span key={src}><Photo src={src} eager /></span>)}
                                    </div>
                                )}
                                {stop.text && <RichText value={stop.text} className={s.text} />}
                            </article>
                        ))}
                    </div>
                </BookingSheet>
            )}
        </div>
    );
}
