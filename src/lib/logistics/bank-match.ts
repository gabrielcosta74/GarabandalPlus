import { normalizeForMatch } from '../ledger/classify';

/**
 * Que saídas do banco pagaram os custos de uma viagem.
 *
 * O extrato quase nunca diz o hotel («ORD.PAG. SEPA 7425…»), mas a nota ou o
 * comprovativo guardado na Contabilidade diz: «pagamento hotel Napoles -
 * peregrinação Abril 2027», «CP_hotel_Meridiana_perugia_abr27.pdf».
 */
export type BankOut = {
    id: string;
    date: string;
    /** Sempre positivo. */
    amount: number;
    who: string | null;
    note: string | null;
    files: string[];
    /** Pela ordem de `files`, para os poder abrir. */
    fileIds?: string[];
    raw: string;
};
export type LinkedPayment = {
    id: string;
    date: string;
    amount: number;
    stayId: string | null;
    costId: string | null;
};
export type CostHint = { key: string; text: string; left: number };
export type TripDates = { title: string; start: string | null };
export type Match = {
    payment: BankOut;
    /** Chave do custo, ou null quando é da viagem mas ainda não há custo para ele. */
    line: string | null;
    /** `sure` pode ligar-se de uma vez; `check` pede que alguém confirme. */
    level: 'sure' | 'check' | 'none';
    reason: string | null;
    /** De onde vem a dúvida: a viagem, o valor, ou um custo que ainda não existe. */
    doubt: 'trip' | 'amount' | 'new' | null;
    /** O que se leu no pagamento para o associar a este custo e a esta viagem. */
    why: string[];
    /** Outros custos da viagem que também podiam ser, do mais provável para o menos. */
    also: string[];
};

const MONTHS = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'];
const MONTH_NAMES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
/** Palavras que aparecem em qualquer viagem e por isso não dizem nada. */
const COMMON = new Set((
    'HOTEL HOTELS HOSTAL RESTAURANTE RESTAURANTES ALMOCO JANTAR AUTOCARRO AUTOCARROS LUGARES TRANSPORTE TRANSPORTES '
    + 'LIMITADA GRUPO PAGAMENTO PAGAMENTOS RESERVA PEREGRINACAO DESPESA CAMINHO AEROPORTO CIRCULACAO COMPRA PARA PELO PELA '
    + 'AEREO AEREA AEREOS VOOS BILHETE BILHETES SACERDOTE SACERDOTES REFEICAO REFEICOES BEBIDAS EXTRA SINAL SALDO GUIA SEGURO '
    + 'VISITA MUSEU CENTRO ESCOLHER SANTA SANTO SANTUARIO FATURA COMPROVATIVO EXCEL VIAGEM GARABANDAL'
).split(' '));

const plain = (value: string) => normalizeForMatch(value.replace(/_/g, ' ')).replace(/[^A-Z0-9]+/g, ' ').trim();
const wordsOf = (value: string) => plain(value).split(' ').filter(word => word.length >= 4 && !COMMON.has(word) && !/^\d+$/.test(word));

/** «abr27», «Abril 2027», «outubro de 26» como 2027-04, 2026-10… */
export function monthsIn(text: string): string[] {
    const found = plain(text).matchAll(/\b(JAN|FEV|MAR|ABR|MAI|JUN|JUL|AGO|SET|OUT|NOV|DEZ)[A-Z]* ?(?:DE )?(20[2-4]\d|[2-4]\d)\b/g);
    return [...new Set([...found].map(([, month, year]) =>
        `${year.length === 2 ? `20${year}` : year}-${String(MONTHS.indexOf(month) + 1).padStart(2, '0')}`))];
}
export const monthLabel = (period: string) => `${MONTH_NAMES[Number(period.slice(5, 7)) - 1]} ${period.slice(0, 4)}`;

/** Uma letra trocada, a mais ou a menos: «romez3» por «Roma Z3». */
function almost(a: string, b: string): boolean {
    if (a === b) return true;
    if (Math.min(a.length, b.length) < 6 || Math.abs(a.length - b.length) > 1) return false;
    let i = 0;
    while (i < a.length && a[i] === b[i]) i++;
    const [x, y] = [a.slice(i), b.slice(i)];
    return x.slice(1) === y.slice(1) || x.slice(1) === y || x === y.slice(1);
}

/** O que o admin escreveu sobre o pagamento, sem o que é igual em todos. */
export function saidOf(payment: Pick<BankOut, 'who' | 'note' | 'files' | 'raw'>): string {
    const note = (payment.note || '')
        .replace(/^Excel:\s*/i, '')
        .split(' · ')[0]
        .replace(/^Dess?pesa\s*[-.]?\s*/i, '')
        .replace(/\s+/g, ' ')
        .trim();
    const file = (payment.files[0] || '')
        .replace(/\.[a-z0-9]{2,5}$/i, '')
        .replace(/^(CP|PF|FT|FR)[ _-]+/i, '')
        .replace(/_+/g, ' ')
        .trim();
    const text = note || file || payment.who || payment.raw.replace(/^COMPRA\s+/i, '').replace(/\s*\d{8,}\s*/g, ' ').trim() || 'Pagamento';
    return text[0].toUpperCase() + text.slice(1);
}

const quoted = (words: string[]) =>
    words.map(word => `«${word}»`).join(', ').replace(/, (?=[^,]*$)/, ' e ');

/** As palavras do pagamento que o ligam ao custo e à viagem, e onde estão escritas. */
function reasonsFor(payment: BankOut, wanted: string[], place: Set<string>, months: string[], mine: string | null): string[] {
    const seen = new Set<string>();
    const inText = (text: string | null, test: (word: string) => boolean) =>
        (text || '').split(/[^\p{L}\p{N}]+/u).filter(raw => {
            const word = plain(raw);
            if (word.length < 4 || seen.has(word) || !test(word)) return false;
            seen.add(word);
            return true;
        });
    const hit = (word: string) => wanted.some(other => almost(word, other));
    const why = ([
        ['A nota diz', payment.note],
        ['O comprovativo diz', payment.files.join(' ')],
        ['O banco diz', `${payment.who || ''} ${payment.raw}`],
    ] as const).flatMap(([where, text]) => {
        const words = inText(text, hit);
        return words.length ? [`${where} ${quoted(words)}`] : [];
    });
    if (mine && months.includes(mine)) why.push(`Diz ${monthLabel(mine)}, o mês desta viagem`);
    else {
        const words = inText([payment.note, ...payment.files].join(' '), word => place.has(word));
        if (words.length) why.push(`Fala de ${quoted(words)}, o destino desta viagem`);
    }
    return why;
}

const daysFrom = (a: string, b: string) => Math.round((Date.parse(`${b.slice(0, 10)}T00:00:00Z`) - Date.parse(`${a.slice(0, 10)}T00:00:00Z`)) / 86_400_000);

/**
 * O que cada pagamento parece ser, do mais certo para o menos. Um pagamento
 * que diz ser de outra viagem nunca é sugerido, mesmo com o mesmo fornecedor.
 */
export function matchPayments(payments: BankOut[], costs: CostHint[], trip: TripDates, others: TripDates[]): Match[] {
    const mine = trip.start?.slice(0, 7) ?? null;
    const place = new Set(wordsOf(trip.title).filter(word => !MONTHS.some(month => MONTH_NAMES.some(name => plain(name) === word && word.startsWith(month)))));
    const hints = costs.map(cost => {
        const all = plain(cost.text).split(' ');
        const joined = all.slice(1).map((word, i) => all[i] + word).filter(word => word.length >= 6 && /\d/.test(word));
        return { ...cost, words: [...new Set(wordsOf(cost.text))].filter(word => !place.has(word)), joined };
    });
    const rank = { sure: 0, check: 1, none: 2 };
    return payments.map((payment): Match => {
        const text = [payment.who, payment.note, ...payment.files, payment.raw].filter(Boolean).join(' ');
        const words = wordsOf(text);
        const months = monthsIn([payment.note, ...payment.files].filter(Boolean).join(' '));
        if (mine && months.length && !months.includes(mine))
            return { payment, line: null, level: 'none', reason: `Diz ${monthLabel(months[0])}`, doubt: 'trip', why: [], also: [] };
        const said = (!!mine && months.includes(mine)) || words.some(word => place.has(word));
        const ranked = hints
            .map(hint => ({
                hint,
                score: hint.words.filter(word => words.some(other => almost(word, other))).length
                    + hint.joined.filter(word => words.some(other => almost(word, other))).length,
            }))
            .filter(({ score }) => score)
            // Dois custos do mesmo fornecedor: o que ainda tem lugar para este valor.
            .sort((a, b) => b.score - a.score
                || Number(b.hint.left >= payment.amount) - Number(a.hint.left >= payment.amount)
                || b.hint.left - a.hint.left)
            .map(({ hint }) => hint);
        const [best, ...rest] = ranked;
        const why = reasonsFor(payment, best ? [...best.words, ...best.joined] : [], place, months, mine);
        const also = rest.map(hint => hint.key);
        if (!best) return {
            payment, line: null, level: said ? 'check' : 'none', reason: said ? 'Ainda não está nos custos' : null,
            doubt: said ? 'new' : null, why, also,
        };
        // Só o nome do fornecedor, em cima da partida de outra viagem: pode ser dela.
        const near = said ? undefined : others.find(other => {
            const days = other.start ? daysFrom(payment.date, other.start) : null;
            return days !== null && days >= -15 && days <= 45;
        });
        if (!near && best.left + 0.01 < payment.amount)
            return { payment, line: best.key, level: 'check', reason: 'Veja se o valor está certo', doubt: 'amount', why, also };
        return near
            ? { payment, line: best.key, level: 'check', reason: `Pode ser da viagem de ${monthLabel(near.start!)}`, doubt: 'trip', why, also }
            : { payment, line: best.key, level: 'sure', reason: null, doubt: null, why, also };
    }).sort((a, b) => rank[a.level] - rank[b.level] || b.payment.date.localeCompare(a.payment.date));
}
