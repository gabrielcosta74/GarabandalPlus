import { ImapFlow, type ListResponse, type MessageAddressObject } from 'imapflow';
import { simpleParser, type AddressObject } from 'mailparser';
import nodemailer from 'nodemailer';
import { Resend } from 'resend';
import MailComposer from 'nodemailer/lib/mail-composer';
import DOMPurify from 'isomorphic-dompurify';
import { AUTOMATIC_HEADERS, folderPath, folderUse, isAutomatic, searchAttributes, searchWords, uidRanges } from './mailbox-imap';
import type { MailNews, NewMail } from './admin-dashboard/mail-alerts';

/**
 * Caixa de correio geral (geral@…) vista do admin.
 *
 * O email continua alojado onde está (hoje no Zoho Mail); o admin é só um
 * cliente IMAP/SMTP. Trocar de fornecedor = trocar os envs.
 *
 * A ligação IMAP fica aberta entre pedidos (o login custa ~600 ms, o resto
 * dos comandos 50–200 ms) e fecha sozinha ao fim de uns minutos parada. O
 * Railway é um processo contínuo, por isso o estado em memória aguenta.
 */

const config = () => {
    const user = process.env.MAILBOX_USER?.trim();
    const password = process.env.MAILBOX_PASSWORD;
    if (!user || !password) return null;
    return {
        user,
        password,
        fromName: process.env.MAILBOX_FROM_NAME?.trim() || 'Apostolado de Garabandal',
        imapHost: process.env.MAILBOX_IMAP_HOST?.trim() || 'imappro.zoho.eu',
        imapPort: Number(process.env.MAILBOX_IMAP_PORT || 993),
        smtpHost: process.env.MAILBOX_SMTP_HOST?.trim() || 'smtppro.zoho.eu',
        smtpPort: Number(process.env.MAILBOX_SMTP_PORT || 465),
    };
};

export class MailboxNotConfiguredError extends Error {
    constructor() {
        super('A caixa de email não está configurada (MAILBOX_USER / MAILBOX_PASSWORD).');
    }
}

const requireConfig = () => {
    const cfg = config();
    if (!cfg) throw new MailboxNotConfiguredError();
    return cfg;
};

export const mailboxAddress = () => config()?.user ?? null;
export const mailboxFrom = () => {
    const cfg = requireConfig();
    return { name: cfg.fromName, address: cfg.user };
};

const IDLE_CLOSE_MS = 5 * 60_000;

type Pool = {
    key: string | null;
    client: ImapFlow | null;
    connecting: Promise<ImapFlow> | null;
    idleTimer: ReturnType<typeof setTimeout> | null;
};

// Em globalThis para sobreviver ao HMR do next dev sem abrir ligações a mais.
const globalPool = globalThis as typeof globalThis & { __mailboxPool?: Pool };
const pool: Pool = (globalPool.__mailboxPool ??= { key: null, client: null, connecting: null, idleTimer: null });

const dropClient = (client: ImapFlow | null) => {
    if (!client) return;
    if (pool.client === client) pool.client = null;
    client.logout().catch(() => client.close());
};

async function getClient(): Promise<ImapFlow> {
    const cfg = requireConfig();
    const key = `${cfg.user}@${cfg.imapHost}:${cfg.imapPort}:${cfg.password.length}`;
    if (pool.key !== key) {
        // Mudaram as credenciais: a ligação antiga já não serve.
        dropClient(pool.client);
        pool.key = key;
    }
    if (pool.client?.usable) return pool.client;
    if (!pool.connecting) {
        pool.connecting = (async () => {
            const client = new ImapFlow({
                host: cfg.imapHost,
                port: cfg.imapPort,
                secure: cfg.imapPort === 993,
                auth: { user: cfg.user, pass: cfg.password },
                logger: false,
                connectionTimeout: 15_000,
                greetingTimeout: 15_000,
            });
            client.on('error', (error) => console.warn('[mailbox] ligação IMAP', error?.message));
            client.on('close', () => { if (pool.client === client) pool.client = null; });
            await client.connect();
            pool.client = client;
            return client;
        })().finally(() => { pool.connecting = null; });
    }
    return pool.connecting;
}

const scheduleIdleClose = () => {
    if (pool.idleTimer) clearTimeout(pool.idleTimer);
    pool.idleTimer = setTimeout(() => dropClient(pool.client), IDLE_CLOSE_MS);
    pool.idleTimer.unref?.();
};

const OPERATION_TIMEOUT_MS = 45_000;

class ImapTimeoutError extends Error {
    constructor() {
        super('A caixa de email não respondeu a tempo. Tente de novo.');
    }
}

async function withImap<T>(fn: (client: ImapFlow) => Promise<T>): Promise<T> {
    for (let attempt = 0; ; attempt += 1) {
        const client = await getClient();
        let timer: ReturnType<typeof setTimeout> | undefined;
        try {
            // Uma ligação que morreu em silêncio (rede, NAT) não dá erro, fica
            // à espera para sempre: ao fim do limite deita-se fora e volta-se a ligar.
            return await Promise.race([
                fn(client),
                new Promise<never>((_, reject) => {
                    timer = setTimeout(() => reject(new ImapTimeoutError()), OPERATION_TIMEOUT_MS);
                }),
            ]);
        } catch (error) {
            const timedOut = error instanceof ImapTimeoutError;
            if (timedOut || !client.usable) dropClient(client);
            // Ligação caiu a meio (timeout do servidor, rede): tentar uma vez de novo.
            if (attempt === 0 && !timedOut && !client.usable) continue;
            throw error;
        } finally {
            clearTimeout(timer);
            scheduleIdleClose();
        }
    }
}

/* ------------------------- Cache das mensagens abertas ------------------------- */

// Fonte das últimas mensagens abertas: reabrir e descarregar anexos não volta
// ao servidor. A chave leva o UIDVALIDITY, que muda se a pasta for recriada.
// Pequena: o servidor corre com --max-old-space-size=384.
const SOURCE_CACHE_BYTES = 12 * 1024 * 1024;
const SOURCE_CACHE_MAX_ITEM = 3 * 1024 * 1024;
const globalCache = globalThis as typeof globalThis & { __mailboxSources?: Map<string, Buffer> };
const sources: Map<string, Buffer> = (globalCache.__mailboxSources ??= new Map());

const remember = (key: string, source: Buffer) => {
    sources.delete(key);
    // Mensagens com anexos grandes não ficam em memória.
    if (source.length > SOURCE_CACHE_MAX_ITEM) return;
    sources.set(key, source);
    let total = 0;
    for (const buf of sources.values()) total += buf.length;
    for (const [oldKey, buf] of sources) {
        if (total <= SOURCE_CACHE_BYTES || oldKey === key) break;
        sources.delete(oldKey);
        total -= buf.length;
    }
};

/* --------------------------------- Pastas --------------------------------- */

export type MailFolder = {
    path: string;
    name: string;
    specialUse: string | null;
    total: number;
    unseen: number;
};

const FOLDER_ORDER = ['\\Inbox', '\\Drafts', '\\Sent', '\\Junk', '\\Archive', '\\Trash'];
const FOLDER_LABELS: Record<string, string> = {
    '\\Inbox': 'Caixa de entrada',
    '\\Drafts': 'Rascunhos',
    '\\Sent': 'Enviados',
    '\\Junk': 'Spam',
    '\\Archive': 'Arquivo',
    '\\Trash': 'Lixo',
};

const folderRank = (folder: MailFolder) => {
    const index = folder.specialUse ? FOLDER_ORDER.indexOf(folder.specialUse) : -1;
    return index === -1 ? FOLDER_ORDER.length : index;
};

const toFolder = (entry: ListResponse, _index: number, all: ListResponse[]): MailFolder => {
    const specialUse = folderUse(entry, all);
    return {
        path: folderPath(entry),
        name: (specialUse && FOLDER_LABELS[specialUse]) || entry.name,
        specialUse,
        total: entry.status?.messages ?? 0,
        unseen: entry.status?.unseen ?? 0,
    };
};

// O Zoho demora ~160 ms por pasta a contar. A entrada e o spam contam-se
// sempre; as outras guardam-se uns minutos (e são esquecidas quando o site mexe
// nelas). Pasta a pasta, para as mensagens não ficarem à espera de todas.
const COUNT_KEEP_MS = 10 * 60_000;
const folderCounts = new Map<string, { at: number; messages: number; unseen: number }>();
const forgetCounts = (...paths: (string | null | undefined)[]) => paths.forEach((path) => path && folderCounts.delete(path));

// Pedidos ao mesmo tempo (dois separadores, atualização automática) partilham a contagem.
let countingFolders: Promise<MailFolder[]> | null = null;
export const listFolders = (): Promise<MailFolder[]> =>
    (countingFolders ??= readFolders().finally(() => { countingFolders = null; }));

async function readFolders(): Promise<MailFolder[]> {
    return withImap(async (client) => {
        const all = await client.list();
        const entries = all.filter((entry) => !entry.flags.has('\\Noselect'));
        const counted: ListResponse[] = [];
        for (const entry of entries) {
            const path = folderPath(entry);
            const use = folderUse(entry, all);
            const known = folderCounts.get(path);
            let count = known;
            if (!known || use === '\\Inbox' || use === '\\Junk' || Date.now() - known.at > COUNT_KEEP_MS) {
                const status = await client.status(path, { messages: true, unseen: true });
                count = { at: Date.now(), messages: status?.messages ?? 0, unseen: status?.unseen ?? 0 };
                folderCounts.set(path, count);
            }
            counted.push({ ...entry, status: { path, messages: count!.messages, unseen: count!.unseen } });
        }
        return counted
            .map(toFolder)
            .sort((a, b) => folderRank(a) - folderRank(b) || a.name.localeCompare(b.name, 'pt'));
    });
}

const findSpecialFolder = async (client: ImapFlow, specialUse: string) => {
    const entries = await client.list();
    return entries.find((entry) => folderUse(entry, entries) === specialUse)?.path ?? null;
};

/* -------------------------------- Mensagens -------------------------------- */

export type MailAddress = { name: string; address: string };

export type MailSummary = {
    uid: number;
    subject: string;
    from: MailAddress[];
    to: MailAddress[];
    date: string | null;
    seen: boolean;
    flagged: boolean;
    answered: boolean;
    hasAttachments: boolean;
    size: number;
};

const toAddresses = (list?: MessageAddressObject[]): MailAddress[] =>
    (list || [])
        .filter((item) => item.address)
        .map((item) => ({ name: item.name || '', address: item.address || '' }));

const parsedAddresses = (value?: AddressObject | AddressObject[]): MailAddress[] =>
    (Array.isArray(value) ? value : value ? [value] : [])
        .flatMap((group) => group.value)
        .filter((item) => item.address)
        .map((item) => ({ name: item.name || '', address: item.address || '' }));

type BodyNode = { disposition?: string; type?: string; childNodes?: BodyNode[] };
const hasAttachment = (node?: BodyNode): boolean =>
    !!node && (node.disposition === 'attachment' || (node.childNodes || []).some(hasAttachment));

export const PAGE_SIZE = 40;

// Data de chegada de cada mensagem, por pasta. A posição na caixa não serve de
// ordem: os emails trazidos da caixa antiga entraram misturados com os novos.
const globalDates = globalThis as typeof globalThis & { __mailboxDates?: Map<string, Map<number, number>> };
const folderDates: Map<string, Map<number, number>> = (globalDates.__mailboxDates ??= new Map());
const MAX_DATED_FOLDERS = 8;

/** Ordena do mais recente para o mais antigo; só pede as datas que ainda não tem. */
const newestFirst = async (client: ImapFlow, folder: string, uids: number[]) => {
    const key = `${pool.key}:${folder}:${client.mailbox ? client.mailbox.uidValidity : ''}`;
    const dates = folderDates.get(key) ?? new Map<number, number>();
    folderDates.delete(key);
    folderDates.set(key, dates);
    for (const old of folderDates.keys()) {
        if (folderDates.size <= MAX_DATED_FOLDERS) break;
        folderDates.delete(old);
    }

    const missing = uids.filter((uid) => !dates.has(uid));
    if (missing.length) {
        const ranges = uidRanges(missing);
        // Uma lista demasiado comprida é recusada: aí vêm as datas da pasta toda.
        for await (const msg of client.fetch(ranges.length > 6000 ? '1:*' : ranges, { uid: true, internalDate: true }, { uid: true })) {
            dates.set(msg.uid, msg.internalDate ? new Date(msg.internalDate).getTime() : 0);
        }
    }
    return [...uids].sort((a, b) => (dates.get(b) ?? 0) - (dates.get(a) ?? 0) || b - a);
};

type SearchReply = { attributes?: { value?: unknown }[] };
type RawClient = {
    exec(command: string, attributes: unknown[], options: { untagged: Record<string, (reply: SearchReply) => Promise<void>> }): Promise<{ next: () => void }>;
};

/** Pesquisa por texto, com acentos e partes de palavras (ver mailbox-imap.ts). */
const searchText = async (client: ImapFlow, query: string, unseenOnly: boolean) => {
    const uids = new Set<number>();
    const response = await (client as unknown as RawClient).exec('UID SEARCH', searchAttributes(query, unseenOnly), {
        untagged: {
            SEARCH: async (reply) => {
                for (const item of reply.attributes || []) {
                    const uid = Number(item.value);
                    if (uid) uids.add(uid);
                }
            },
        },
    });
    response.next();
    return [...uids];
};

/** A primeira página sai dos últimos dias, para não ler as datas da pasta toda. */
const RECENT_DAYS = 45;

export async function listMessages(folder: string, options: { page?: number; query?: string; unseenOnly?: boolean } = {}) {
    const page = Math.max(1, options.page || 1);
    const query = options.query?.trim();

    return withImap(async (client) => {
        const lock = await client.getMailboxLock(folder);
        try {
            const search = async (criteria: MailSearch) => (await client.search(criteria, { uid: true })) || [];
            let uids: number[] = [];
            let total: number | null = null;
            if (query && searchWords(query).length) {
                uids = await searchText(client, query, !!options.unseenOnly);
            } else if (options.unseenOnly) {
                uids = await search({ seen: false });
            } else {
                if (page === 1) {
                    uids = await search({ since: new Date(Date.now() - RECENT_DAYS * 86_400_000) });
                    total = client.mailbox ? client.mailbox.exists : 0;
                }
                if (total === null || (uids.length < PAGE_SIZE && uids.length < total)) {
                    uids = await search({ all: true });
                    total = uids.length;
                }
            }
            total ??= uids.length;
            const wanted = (await newestFirst(client, folder, uids)).slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

            const messages: MailSummary[] = [];
            if (wanted.length) {
                for await (const msg of client.fetch(uidRanges(wanted), { uid: true, envelope: true, flags: true, bodyStructure: true, size: true, internalDate: true }, { uid: true })) {
                    const flags = msg.flags || new Set<string>();
                    // A mesma data por que a lista está ordenada.
                    const date = msg.internalDate || msg.envelope?.date;
                    messages.push({
                        uid: msg.uid,
                        subject: msg.envelope?.subject || '(sem assunto)',
                        from: toAddresses(msg.envelope?.from),
                        to: toAddresses(msg.envelope?.to),
                        date: date ? new Date(date).toISOString() : null,
                        seen: flags.has('\\Seen'),
                        flagged: flags.has('\\Flagged'),
                        answered: flags.has('\\Answered'),
                        hasAttachments: hasAttachment(msg.bodyStructure as BodyNode | undefined),
                        size: msg.size || 0,
                    });
                }
            }
            const position = new Map(wanted.map((uid, index) => [uid, index]));
            messages.sort((a, b) => (position.get(a.uid) ?? 0) - (position.get(b.uid) ?? 0));
            return { messages, total, page, pageSize: PAGE_SIZE };
        } finally {
            lock.release();
        }
    });
}

/* ------------------------------ Emails novos ------------------------------ */

const NEWS_DAYS = 2;
const NEWS_LIMIT = 30;
const NEWS_KEEP_MS = 45_000;
// Login recusado: insistir a cada minuto arriscava um bloqueio da caixa.
const NEWS_REFUSED_MS = 10 * 60_000;
let news: { until: number; result: Promise<MailNews> } | null = null;
const forgetNews = (folder: string) => { if (folder === 'INBOX') news = null; };

/** Por ler na entrada. Partilhado por todos os separadores do admin abertos. */
export function inboxNews(): Promise<MailNews> {
    if (news && Date.now() < news.until) return news.result;
    const entry = { until: Date.now() + NEWS_KEEP_MS, result: readNews() };
    entry.result.catch((error) => {
        if ((error as { authenticationFailed?: boolean })?.authenticationFailed) entry.until = Date.now() + NEWS_REFUSED_MS;
    });
    news = entry;
    return entry.result;
}

async function readNews(): Promise<MailNews> {
    return withImap(async (client) => {
        const lock = await client.getMailboxLock('INBOX');
        try {
            const at = new Date().toISOString();
            const unseen = (await client.search({ seen: false }, { uid: true })) || [];
            const recent = unseen.length
                ? (await client.search({ seen: false, since: new Date(Date.now() - NEWS_DAYS * 86_400_000) }, { uid: true })) || []
                : [];
            const messages: NewMail[] = [];
            const wanted = recent.sort((a, b) => b - a).slice(0, NEWS_LIMIT);
            if (wanted.length) {
                // Só o cabeçalho: não marca nada como lido.
                for await (const msg of client.fetch(uidRanges(wanted), { uid: true, envelope: true, internalDate: true, headers: AUTOMATIC_HEADERS }, { uid: true })) {
                    const [from] = toAddresses(msg.envelope?.from);
                    if (!from || from.address.toLowerCase() === mailboxAddress()?.toLowerCase()) continue;
                    if (isAutomatic(from.address, msg.headers?.toString() || '')) continue;
                    messages.push({
                        uid: msg.uid,
                        ...from,
                        subject: msg.envelope?.subject || '(sem assunto)',
                        date: new Date(msg.internalDate || msg.envelope?.date || at).toISOString(),
                    });
                }
            }
            messages.sort((a, b) => b.date.localeCompare(a.date));
            return { at, unseen: unseen.length, messages };
        } finally {
            lock.release();
        }
    });
}

export type MailAttachment = { index: number; filename: string; contentType: string; size: number };

export type MailMessage = MailSummary & {
    cc: MailAddress[];
    replyTo: MailAddress[];
    messageId: string | null;
    references: string[];
    html: string;
    text: string;
    attachments: MailAttachment[];
};

const sanitizeHtml = (html: string) =>
    DOMPurify.sanitize(html, {
        WHOLE_DOCUMENT: true,
        FORBID_TAGS: ['script', 'iframe', 'object', 'embed', 'form', 'base', 'meta'],
        FORBID_ATTR: ['onerror', 'onload', 'onclick', 'onmouseover'],
    });

const escapeHtml = (value: string) =>
    value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/**
 * Fonte da mensagem (da cache ou do servidor) e as flags atuais. Com
 * markSeen, marca-a como lida no mesmo passo.
 */
const loadSource = async (folder: string, uid: number, markSeen: boolean) =>
    withImap(async (client) => {
        const lock = await client.getMailboxLock(folder);
        try {
            const key = `${folder}:${client.mailbox ? client.mailbox.uidValidity : ''}:${uid}`;
            const cached = sources.get(key);
            const msg = await client.fetchOne(String(uid), { uid: true, flags: true, size: true, ...(cached ? {} : { source: true }) }, { uid: true });
            if (!msg || (!cached && !msg.source)) throw new Error('Mensagem não encontrada.');
            const source = cached || msg.source!;
            remember(key, source);
            const flags = new Set(msg.flags || []);
            if (markSeen && !flags.has('\\Seen')) {
                await client.messageFlagsAdd(String(uid), ['\\Seen'], { uid: true });
                flags.add('\\Seen');
            }
            return { source, flags, size: msg.size || source.length };
        } finally {
            lock.release();
        }
    });

/** Abre uma mensagem e marca-a como lida. */
export async function getMessage(folder: string, uid: number): Promise<MailMessage> {
    const { source, flags, size } = await loadSource(folder, uid, true);
    forgetNews(folder);
    // Fora do lock: enquanto se interpreta esta, a ligação já serve outros pedidos.
    const parsed = await simpleParser(source);

    const visible = parsed.attachments.filter((att) => att.contentDisposition !== 'inline' || !att.cid);
    const html = parsed.html
        ? sanitizeHtml(parsed.html)
        : `<pre style="white-space:pre-wrap;font:14px/1.5 system-ui,sans-serif;margin:0">${escapeHtml(parsed.text || '')}</pre>`;

    return {
        uid,
        subject: parsed.subject || '(sem assunto)',
        from: parsedAddresses(parsed.from),
        to: parsedAddresses(parsed.to),
        cc: parsedAddresses(parsed.cc),
        replyTo: parsedAddresses(parsed.replyTo),
        date: parsed.date ? parsed.date.toISOString() : null,
        seen: true,
        flagged: flags.has('\\Flagged'),
        answered: flags.has('\\Answered'),
        hasAttachments: visible.length > 0,
        size,
        messageId: parsed.messageId || null,
        references: Array.isArray(parsed.references) ? parsed.references : parsed.references ? [parsed.references] : [],
        html,
        text: parsed.text || '',
        attachments: parsed.attachments
            .map((att, index) => ({ att, index }))
            .filter(({ att }) => visible.includes(att))
            .map(({ att, index }) => ({
                index,
                filename: att.filename || `anexo-${index + 1}`,
                contentType: att.contentType,
                size: att.size,
            })),
    };
}

export async function getAttachment(folder: string, uid: number, index: number) {
    const { source } = await loadSource(folder, uid, false);
    const parsed = await simpleParser(source);
    const att = parsed.attachments[index];
    if (!att) throw new Error('Anexo não encontrado.');
    return { filename: att.filename || `anexo-${index + 1}`, contentType: att.contentType, content: att.content };
}

export type MailSearch = Parameters<ImapFlow['search']>[0];

type PdfNode = BodyNode & { dispositionParameters?: Record<string, string>; parameters?: Record<string, string> };
/** Há um PDF em qualquer parte, anexo ou "inline" (alguns fornecedores enviam assim). */
const hasPdf = (node?: PdfNode): boolean => {
    if (!node) return false;
    const name = node.dispositionParameters?.filename || node.parameters?.name || '';
    if (node.type === 'application/pdf' || /\.pdf$/i.test(name)) return true;
    return (node.childNodes as PdfNode[] | undefined || []).some(hasPdf);
};

export type FoundMessage = MailSummary & { hasPdf: boolean; messageId: string | null };

/**
 * Cabeçalhos das mensagens que respondem ao critério, das mais recentes para
 * as mais antigas. Não as marca como lidas. Para tarefas automáticas.
 */
export async function searchMessages(folder: string, criteria: MailSearch, limit = 200): Promise<FoundMessage[]> {
    return withImap(async (client) => {
        const lock = await client.getMailboxLock(folder);
        try {
            const found = await client.search(criteria, { uid: true });
            const uids = (found || []).sort((a, b) => b - a).slice(0, limit);
            const messages: FoundMessage[] = [];
            if (!uids.length) return messages;
            for await (const msg of client.fetch(uids, { uid: true, envelope: true, flags: true, bodyStructure: true, size: true, internalDate: true }, { uid: true })) {
                const flags = msg.flags || new Set<string>();
                const date = msg.envelope?.date || msg.internalDate;
                messages.push({
                    uid: msg.uid,
                    subject: msg.envelope?.subject || '',
                    from: toAddresses(msg.envelope?.from),
                    to: toAddresses(msg.envelope?.to),
                    date: date ? new Date(date).toISOString() : null,
                    seen: flags.has('\\Seen'),
                    flagged: flags.has('\\Flagged'),
                    answered: flags.has('\\Answered'),
                    hasAttachments: hasAttachment(msg.bodyStructure as BodyNode | undefined),
                    messageId: msg.envelope?.messageId || null,
                    hasPdf: hasPdf(msg.bodyStructure as PdfNode | undefined),
                    size: msg.size || 0,
                });
            }
            return messages.sort((a, b) => b.uid - a.uid);
        } finally {
            lock.release();
        }
    });
}

/** Fonte completa (RFC 822) de uma mensagem, sem a marcar como lida. */
export async function getRawMessage(folder: string, uid: number): Promise<Buffer> {
    const { source } = await loadSource(folder, uid, false);
    return source;
}

export type MailAction = 'seen' | 'unseen' | 'flag' | 'unflag' | 'trash' | 'move';

export async function updateMessages(folder: string, uids: number[], action: MailAction, destination?: string) {
    if (!uids.length) return;
    return withImap(async (client) => {
        const lock = await client.getMailboxLock(folder);
        try {
            switch (action) {
                case 'seen': await client.messageFlagsAdd(uids, ['\\Seen'], { uid: true }); break;
                case 'unseen': await client.messageFlagsRemove(uids, ['\\Seen'], { uid: true }); break;
                case 'flag': await client.messageFlagsAdd(uids, ['\\Flagged'], { uid: true }); break;
                case 'unflag': await client.messageFlagsRemove(uids, ['\\Flagged'], { uid: true }); break;
                case 'move':
                    if (!destination) throw new Error('Falta a pasta de destino.');
                    await client.messageMove(uids, destination, { uid: true });
                    break;
                case 'trash': {
                    // Já no lixo: apagar de vez. Noutra pasta: mover para o lixo.
                    const trash = await findSpecialFolder(client, '\\Trash');
                    if (!trash || trash === folder) await client.messageDelete(uids, { uid: true });
                    else await client.messageMove(uids, trash, { uid: true });
                    forgetCounts(trash);
                    break;
                }
            }
            forgetCounts(folder, destination);
            forgetNews(folder);
        } finally {
            lock.release();
        }
    });
}

/* --------------------------------- Enviar --------------------------------- */

export type OutgoingAttachment = { filename: string; contentType?: string; content: Buffer };

type Recipient = string | MailAddress;

export type OutgoingMail = {
    to: Recipient[];
    cc?: Recipient[];
    bcc?: Recipient[];
    subject: string;
    html: string;
    text?: string;
    inReplyTo?: string | null;
    references?: string[];
    attachments?: OutgoingAttachment[];
    /** Pasta + UID da mensagem respondida, para a marcar como respondida. */
    answered?: { folder: string; uid: number } | null;
};

/**
 * A mensagem que sai nunca leva o cabeçalho Bcc; a cópia em Enviados leva
 * (keepBcc), para a equipa saber a quem foi. As duas partilham o Message-ID.
 */
const buildRaw = (mail: OutgoingMail, options: { keepBcc: boolean; messageId: string }) => {
    const from = mailboxFrom();
    const composer = new MailComposer({
        messageId: options.messageId,
        from,
        to: mail.to,
        cc: mail.cc,
        bcc: mail.bcc,
        subject: mail.subject,
        html: mail.html,
        text: mail.text,
        inReplyTo: mail.inReplyTo || undefined,
        references: mail.references?.length ? mail.references : undefined,
        attachments: mail.attachments?.map((att) => ({ filename: att.filename, contentType: att.contentType, content: att.content })),
    });
    const node = composer.compile();
    node.keepBcc = options.keepBcc;
    return node.build();
};

const newMessageId = () => {
    const domain = mailboxFrom().address.split('@')[1] || 'localhost';
    return `<${Date.now().toString(36)}.${Math.random().toString(36).slice(2, 12)}@${domain}>`;
};

const asHeader = (r: Recipient) =>
    (typeof r === 'string' ? r : r.name ? `"${r.name.replace(/["\\]/g, '')}" <${r.address}>` : r.address);

const sendsViaSmtp = () => process.env.MAILBOX_SEND_VIA === 'smtp' || !process.env.RESEND_API_KEY;

/**
 * Envia pelo Resend (HTTPS) por omissão: o Railway bloqueia as portas SMTP de
 * saída (25/465/587) fora do plano Pro, e o SMTP da caixa ficava em timeout
 * em produção. MAILBOX_SEND_VIA=smtp volta ao SMTP da caixa.
 */
async function deliver(mail: OutgoingMail, messageId: string) {
    const cfg = requireConfig();
    const resendKey = process.env.RESEND_API_KEY;

    if (!sendsViaSmtp()) {
        const references = mail.references?.length ? mail.references.join(' ') : undefined;
        const { data, error } = await new Resend(resendKey).emails.send({
            from: `${cfg.fromName} <${cfg.user}>`,
            to: mail.to.map(asHeader),
            cc: mail.cc?.length ? mail.cc.map(asHeader) : undefined,
            bcc: mail.bcc?.length ? mail.bcc.map(asHeader) : undefined,
            subject: mail.subject,
            html: mail.html,
            text: mail.text,
            headers: {
                ...(mail.inReplyTo ? { 'In-Reply-To': mail.inReplyTo } : {}),
                ...(references ? { References: references } : {}),
            },
            attachments: mail.attachments?.map((att) => ({ filename: att.filename, content: att.content, contentType: att.contentType })),
        });
        if (error) throw new Error(`O envio falhou: ${error.message}`);
        return data?.id || messageId;
    }

    const raw = await buildRaw(mail, { keepBcc: false, messageId });
    const transport = nodemailer.createTransport({
        host: cfg.smtpHost,
        port: cfg.smtpPort,
        secure: cfg.smtpPort === 465,
        auth: { user: cfg.user, pass: cfg.password },
        // Sem isto um bloqueio de rede deixava o pedido pendurado minutos.
        connectionTimeout: 10_000,
        greetingTimeout: 10_000,
        socketTimeout: 30_000,
    });
    const recipients = [...mail.to, ...(mail.cc || []), ...(mail.bcc || [])]
        .map((r) => (typeof r === 'string' ? r : r.address));
    const info = await transport.sendMail({ envelope: { from: cfg.user, to: recipients }, raw });
    return info.messageId;
}

/**
 * Envia e guarda uma cópia em Enviados — o Resend não o faz, e sem isto as
 * respostas não apareciam lá. Por SMTP o Zoho pode guardar a sua: aí só se
 * junta a nossa se faltar.
 */
export async function sendMail(mail: OutgoingMail) {
    const messageId = newMessageId();
    const sentId = await deliver(mail, messageId);

    const copy = await buildRaw(mail, { keepBcc: true, messageId });
    await saveCopy(copy, mail.answered, sendsViaSmtp() ? messageId : null).catch((error) => {
        console.warn('[mailbox] enviado, mas não foi possível guardar em Enviados', error);
    });
    return { messageId: sentId };
}

const hasMessage = async (client: ImapFlow, folder: string, messageId: string) => {
    const lock = await client.getMailboxLock(folder);
    try {
        return !!((await client.search({ header: { 'message-id': messageId } }, { uid: true })) || []).length;
    } finally {
        lock.release();
    }
};

/** Guarda uma mensagem já enviada (por SMTP ou pelo Resend) em Enviados. */
export async function saveCopy(raw: Buffer, answered?: { folder: string; uid: number } | null, unlessMessageId?: string | null) {
    // Dar tempo ao servidor para guardar a cópia dele antes de a procurar.
    if (unlessMessageId) await new Promise((resolve) => setTimeout(resolve, 3000));
    return withImap(async (client) => {
        const sent = await findSpecialFolder(client, '\\Sent');
        if (sent && !(unlessMessageId && await hasMessage(client, sent, unlessMessageId))) await client.append(sent, raw, ['\\Seen']);
        forgetCounts(sent);
        if (answered) {
            const lock = await client.getMailboxLock(answered.folder);
            try {
                await client.messageFlagsAdd(String(answered.uid), ['\\Answered'], { uid: true });
            } finally {
                lock.release();
            }
        }
    });
}

export const buildSentCopy = (mail: Omit<OutgoingMail, 'answered'>) => buildRaw(mail, { keepBcc: true, messageId: newMessageId() });
