/**
 * Diferenças entre servidores IMAP, sem ligação nenhuma (para se poder testar).
 */

type ListedFolder = { path: string; specialUse?: string; flags: Set<string> };

/**
 * Função de cada pasta (Enviados, Spam…). Manda o que o servidor declara; o
 * palpite pelo nome só conta quando nenhuma pasta a declara. No Zoho o spam vai
 * para "Spam" (\Junk), mas há uma "Junk" antiga que ficava com o lugar.
 */
export function folderUse(entry: ListedFolder, all: ListedFolder[]): string | null {
    const use = entry.specialUse;
    const declared = [...entry.flags].find((flag) => ['\\Drafts', '\\Sent', '\\Junk', '\\Archive', '\\Trash'].includes(flag));
    if (declared) return declared;
    if (!use) return null;
    return all.some((other) => other !== entry && other.flags.has(use)) ? null : use;
}

/**
 * A caixa de entrada chama-se sempre INBOX no IMAP; o Zoho lista-a com o nome
 * traduzido ("Caixa de 'A receber'"), mas aceita os dois.
 */
export const folderPath = (entry: ListedFolder) => (entry.specialUse === '\\Inbox' ? 'INBOX' : entry.path);

/**
 * Formas de procurar cada palavra. O Zoho só acerta em palavras inteiras, a não
 * ser com "*" no fim; nos endereços é ao contrário, o "*" não encontra nada.
 */
export function searchWords(query: string): string[][] {
    return query
        .normalize('NFC')
        .replace(/["*\\\r\n]/g, ' ')
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 8)
        .map((word) => (/[@.]/.test(word) ? [word] : [`${word}*`, word]));
}

type SearchToken = { type: 'ATOM'; value: string } | { type: 'LITERAL'; value: Buffer };

/**
 * Critério IMAP: todas as palavras, cada uma no remetente, destinatário ou
 * assunto. As palavras vão como "literal": entre aspas o Zoho devolve zero
 * resultados sempre que há acentos.
 */
export function searchAttributes(query: string, unseenOnly = false): SearchToken[] {
    const atom = (value: string): SearchToken => ({ type: 'ATOM', value });
    const tokens: SearchToken[] = [atom('CHARSET'), atom('UTF-8')];
    if (unseenOnly) tokens.push(atom('UNSEEN'));
    for (const forms of searchWords(query)) {
        const tests = forms.flatMap((form) => ['FROM', 'TO', 'SUBJECT'].map((field) => [atom(field), { type: 'LITERAL', value: Buffer.from(form, 'utf8') } as SearchToken]));
        for (let i = 1; i < tests.length; i += 1) tokens.push(atom('OR'));
        tokens.push(...tests.flat());
    }
    return tokens;
}

/** 1,2,3,7 → "1:3,7" */
export function uidRanges(uids: number[]): string {
    const sorted = [...uids].sort((a, b) => a - b);
    const out: string[] = [];
    for (let i = 0; i < sorted.length; i += 1) {
        const start = sorted[i];
        while (sorted[i + 1] === sorted[i] + 1) i += 1;
        out.push(start === sorted[i] ? `${start}` : `${start}:${sorted[i]}`);
    }
    return out.join(',');
}

/** Cabeçalhos que denunciam um envio automático. */
export const AUTOMATIC_HEADERS = ['list-unsubscribe', 'list-id', 'precedence', 'auto-submitted'];

/**
 * Newsletters, avisos de serviços e os emails do próprio site (que já têm o seu
 * aviso no admin). Contam como por ler, mas não interrompem ninguém.
 */
export function isAutomatic(address: string, headers: string): boolean {
    const user = address.toLowerCase().split('@')[0];
    if (/^(no-?reply|do-?not-?reply|nao-?responder|mailer-daemon|postmaster|notifications?)\b/.test(user)) return true;
    return /^(list-unsubscribe|list-id):/im.test(headers)
        || /^precedence:\s*(bulk|list|junk)/im.test(headers)
        || /^auto-submitted:\s*(?!no\b)\S/im.test(headers);
}
