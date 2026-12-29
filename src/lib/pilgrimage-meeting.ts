import { richTextToPlain } from './rich-text';

export type MeetingPoint = { place: string; time: string | null; note: string | null };

const MONTHS = 'janeiro|fevereiro|março|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro|january|february|march|april|may|june|july|august|september|october|november|december';
const CONNECTOR = '(?:(?:às|ás|as|at|pelas|@)\\s+)?';
// Sem «lookbehind»: os iPhones com iOS anterior ao 16.4 não o conhecem e a página não abria.
const TIME = new RegExp(`(^|[^\\d.:])${CONNECTOR}(\\d{1,2})(?:\\s*[:h]\\s*([0-5]\\d)(?!\\d)\\s*h?(?![\\p{L}])|\\.([0-5]\\d)(?=\\s*[ap]m\\b)|\\s*(?:horas|h)(?![\\p{L}])|(?=\\s*[ap]m\\b))(\\s*(?:[ap]m\\b|da manhã|da tarde|da noite|horas))?`, 'giu');
const DAY = new RegExp(`(^|[^\\d\\p{L}])(?:(?:no|do|on)\\s+)?(?:dia\\s+)?(\\d{1,2})\\s+(?:de\\s+)?(?:${MONTHS})(?:\\s+(?:de\\s+)?\\d{4})?`, 'iu');

/**
 * O admin escreve o ponto de encontro à mão («Aeroporto de Lisboa, 8 de abril às 09:00h»).
 * Tira a hora para fora do texto e o dia, que já aparece ao lado. Na dúvida (duas horas,
 * ou outro dia que não o da viagem) deixa o texto como está, para nunca mostrar uma hora errada.
 */
export function readMeetingPoint(value: string | null | undefined, tripDay?: number): MeetingPoint | null {
    const text = richTextToPlain(value)
        .replace(/^\s*(?:in[ií]cio|fim) da peregrina[cç][aã]o\s*:?|^\s*(?:start|end) of the pilgrimage\s*:?/iu, '')
        .trim();
    if (!text) return null;

    let rest = text;
    let time: string | null = null;
    const times = [...text.matchAll(TIME)];
    if (times.length === 1) {
        const [whole, before, hour, minutes, dotted, suffix = ''] = times[0];
        const late = /pm|tarde|noite/i.test(suffix);
        const hours = Number(hour) % 12 === 0 && /[ap]m/i.test(suffix) ? (late ? 12 : 0) : Number(hour) + (late && Number(hour) < 12 ? 12 : 0);
        if (hours < 24) {
            time = `${String(hours).padStart(2, '0')}:${minutes ?? dotted ?? '00'}`;
            rest = rest.replace(whole, `${before} `);
        }
    }
    const day = rest.match(DAY);
    if (day && (tripDay === undefined || Number(day[2]) === tripDay)) rest = rest.replace(day[0], `${day[1]} `);

    const [place, ...notes] = rest
        .replace(/(\p{L}{3}|[\s,;])\.\s+(?=\p{Lu})/gu, '$1\n')
        .split('\n')
        .map((part) => part.replace(/\s{2,}/g, ' ').replace(/\s+([,;.])/g, '$1').replace(/^[\s,;.–—-]+|[\s,;.–—-]+$/g, ''))
        .filter(Boolean);
    return { place: place || text, time, note: notes.join('. ') || null };
}
