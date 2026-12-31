"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { Toaster, toast } from 'sonner';
import { Keyboard, Loader2, Menu, RefreshCw, X } from 'lucide-react';
import AdminSidebar from '../../../components/admin/AdminSidebar';
import { useAdminNotifications } from '../../../context/AdminNotificationContext';
import { Photos, usePhotos } from './_components/Avatar';
import Composer from './_components/Composer';
import FolderSidebar from './_components/FolderSidebar';
import FolderTabs from './_components/FolderTabs';
import MailList, { ListSkeleton, who } from './_components/MailList';
import MailReader, { MoveMenu } from './_components/MailReader';
import {
    NotConfigured, SessionExpired, accessToken, api, errorMessage, fullAddress, headerAddress, isDemo, post,
    type Address, type Draft, type Folder, type Message, type Op, type Summary,
} from './_components/mail-api';
import { clearAutosave, loadAutosave, loadBranded, loadSender, loadSignatureSettings, saveAutosave } from './_components/email-html';
import { EMPTY_DESIGN, buildEmail, buildEmailText } from './_components/email-template';
import { formatFullDate } from './_components/dates';
import { BUTTON, FIELD, FONT, ICON, LINK, PRIMARY, cx } from './_components/mail-style';

const escapeHtml = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const textLines = (text: string) =>
    (text || '').trim().split('\n').map((line) => `<p>${escapeHtml(line) || '<br>'}</p>`).join('');

/** Mensagem original por baixo da resposta (fica fora do editor, como no Gmail). */
const quoteOf = (msg: Message, kind: 'reply' | 'forward') => {
    if (kind === 'forward') {
        const header = [
            ['De', msg.from.map(fullAddress).join(', ')],
            ['Data', formatFullDate(msg.date)],
            ['Assunto', msg.subject],
            ['Para', msg.to.map(fullAddress).join(', ')],
        ].map(([k, v]) => `<p>${k}: ${escapeHtml(v)}</p>`).join('');
        return `<p>---------- Mensagem reencaminhada ----------</p>${header}<p><br></p>${textLines(msg.text)}`;
    }
    return `<p>No dia ${escapeHtml(formatFullDate(msg.date))}, ${escapeHtml(who(msg.from))} escreveu:</p><blockquote>${textLines(msg.text)}</blockquote>`;
};

const prefixed = (prefix: string, subject: string) =>
    new RegExp(`^${prefix}:`, 'i').test(subject) ? subject : `${prefix}: ${subject}`;

const newDraft = (mode: Draft['mode']): Draft => ({ mode, to: [], cc: [], bcc: [], subject: '', html: '<p></p>' });

const UNDO_MS = 5000;

const isTyping = (target: EventTarget | null) => {
    const el = target as HTMLElement | null;
    return !!el && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName));
};

const SHORTCUTS: [string, string][] = [
    ['j / ↓', 'Mensagem seguinte'], ['k / ↑', 'Mensagem anterior'], ['r', 'Responder'], ['a', 'Responder a todos'],
    ['f', 'Reencaminhar'], ['s', 'Estrela'], ['u', 'Marcar como não lida'], ['#  ou  Delete', 'Apagar'],
    ['c', 'Escrever'], ['/', 'Procurar'], ['Esc', 'Fechar'], ['⌘/Ctrl + Enter', 'Enviar (ao escrever)'],
];

const FOLDERS_KEY = 'mbx:folders';

/**
 * Caixa geral (geral@…) em ecrã inteiro: ler, responder, escrever e enviar a
 * grupos (inscritos de peregrinações, membros). O email continua alojado no
 * fornecedor; isto é só um cliente IMAP/SMTP.
 */
export default function AdminEmailPage() {
    const [address, setAddress] = useState<string | null>(null);
    const [notConfigured, setNotConfigured] = useState<string | null>(null);
    const [sessionExpired, setSessionExpired] = useState(false);
    const [folders, setFolders] = useState<Folder[]>([]);
    const [folder, setFolder] = useState('INBOX');
    const [items, setItems] = useState<Summary[]>([]);
    const [total, setTotal] = useState(0);
    const [pagesLoaded, setPagesLoaded] = useState(0);
    const [listLoading, setListLoading] = useState(true);
    const [query, setQuery] = useState('');
    const [search, setSearch] = useState('');
    const [unseenOnly, setUnseenOnly] = useState(false);
    const [selected, setSelected] = useState<Set<number>>(new Set());
    const [openUid, setOpenUid] = useState<number | null>(null);
    const [message, setMessage] = useState<Message | null>(null);
    const [draft, setDraft] = useState<Draft | null>(null);
    const [composerKey, setComposerKey] = useState(0);
    const [draftRestored, setDraftRestored] = useState(false);
    const pendingSends = useRef(0);
    const folderRef = useRef(folder);
    folderRef.current = folder;
    const [helpOpen, setHelpOpen] = useState(false);
    const people = useMemo(() => [...items.flatMap((m) => [...m.from.slice(0, 1), ...m.to.slice(0, 1)]), ...(message?.from || [])], [items, message]);
    const photos = usePhotos(people);

    const searchInput = useRef<HTMLInputElement>(null);
    const listRef = useRef<HTMLDivElement>(null);
    const sentinel = useRef<HTMLDivElement>(null);
    const listRequest = useRef(0);
    const messageRequest = useRef(0);

    const handleError = useCallback((error: unknown) => {
        if (error instanceof NotConfigured) setNotConfigured(error.message);
        else if (error instanceof SessionExpired) setSessionExpired(true);
        else toast.error(errorMessage(error));
    }, []);

    const currentFolder = folders.find((f) => f.path === folder);
    const isSentFolder = currentFolder?.specialUse === '\\Sent' || currentFolder?.specialUse === '\\Drafts';
    const inboxUnseen = folders.find((f) => f.specialUse === '\\Inbox' || f.path === 'INBOX')?.unseen ?? 0;

    useEffect(() => {
        document.title = `${inboxUnseen ? `(${inboxUnseen}) ` : ''}Email geral · Admin`;
    }, [inboxUnseen]);

    // O número no menu acompanha logo o que se lê aqui.
    const { setUnreadEmails } = useAdminNotifications();
    const counted = useRef(false);
    useEffect(() => {
        if (counted.current && !isDemo()) setUnreadEmails(inboxUnseen);
    }, [inboxUnseen, setUnreadEmails]);

    const loadFolders = useCallback(async () => {
        try {
            const data = await api({ view: 'folders' });
            setAddress(data.address);
            setFolders(data.folders);
            counted.current = true;
            if (!isDemo()) localStorage.setItem(FOLDERS_KEY, JSON.stringify({ address: data.address, folders: data.folders }));
        } catch (error) {
            handleError(error);
        }
    }, [handleError]);

    /** Página 1 substitui (mantendo as mais antigas já carregadas); as outras acrescentam. */
    const loadPage = useCallback(async (page: number, mode: 'reset' | 'append' | 'refresh') => {
        const request = ++listRequest.current;
        if (mode !== 'refresh') setListLoading(true);
        try {
            const data = await api({ view: 'messages', folder, page, q: search, unseen: unseenOnly ? 1 : 0 });
            if (request !== listRequest.current) return;
            const incoming: Summary[] = data.messages;
            setTotal(data.total);
            if (mode === 'reset') {
                setItems(incoming);
                setPagesLoaded(1);
            } else if (mode === 'append') {
                setItems((prev) => [...prev, ...incoming.filter((m) => !prev.some((p) => p.uid === m.uid))]);
                setPagesLoaded(page);
            } else {
                // Pela data e não pelo uid: os emails migrados têm uids fora de ordem.
                const oldest = incoming[incoming.length - 1]?.date ?? '';
                const fresh = new Set(incoming.map((m) => m.uid));
                setItems((prev) => [...incoming, ...prev.filter((m) => !fresh.has(m.uid) && (m.date ?? '') <= oldest)]);
            }
        } catch (error) {
            if (request === listRequest.current) handleError(error);
        } finally {
            if (request === listRequest.current) setListLoading(false);
        }
    }, [folder, search, unseenOnly, handleError]);

    useEffect(() => {
        if (notConfigured || sessionExpired) return;
        setSelected(new Set());
        listRef.current?.scrollTo({ top: 0 });
        loadPage(1, 'reset');
    }, [loadPage, notConfigured, sessionExpired]);

    // Depois das mensagens, que são o que se quer ver primeiro.
    // Contar as pastas demora uns segundos: entretanto mostram-se as da última visita.
    useEffect(() => {
        try {
            const last = isDemo() ? null : JSON.parse(localStorage.getItem(FOLDERS_KEY) || 'null');
            if (Array.isArray(last?.folders)) {
                setAddress((prev) => prev ?? last.address);
                setFolders((prev) => (prev.length ? prev : last.folders));
            }
        } catch { /* cópia estragada: fica à espera do servidor */ }
        loadFolders();
    }, [loadFolders]);

    // Novas mensagens e contadores sem recarregar a página.
    useEffect(() => {
        const timer = setInterval(() => {
            if (document.visibilityState !== 'visible' || notConfigured || sessionExpired) return;
            loadFolders();
            loadPage(1, 'refresh');
        }, 45_000);
        return () => clearInterval(timer);
    }, [loadFolders, loadPage, notConfigured, sessionExpired]);

    // Scroll infinito: quando o fim da lista aparece, vem a página seguinte.
    const hasMore = items.length < total;
    useEffect(() => {
        const node = sentinel.current;
        if (!node || !hasMore) return;
        const observer = new IntersectionObserver((entries) => {
            if (entries[0]?.isIntersecting && !listLoading) loadPage(pagesLoaded + 1, 'append');
        }, { root: listRef.current, rootMargin: '400px' });
        observer.observe(node);
        return () => observer.disconnect();
    }, [hasMore, listLoading, loadPage, pagesLoaded]);

    const patchItems = (uids: number[], patch: Partial<Summary>) =>
        setItems((prev) => prev.map((m) => (uids.includes(m.uid) ? { ...m, ...patch } : m)));

    const adjustUnseen = (delta: number) =>
        setFolders((prev) => prev.map((f) => (f.path === folder ? { ...f, unseen: Math.max(0, f.unseen + delta) } : f)));

    const closeMessage = () => {
        messageRequest.current += 1;
        setOpenUid(null);
        setMessage(null);
    };

    const openMessage = useCallback(async (uid: number) => {
        const request = ++messageRequest.current;
        setOpenUid(uid);
        setMessage(null);
        const summary = items.find((m) => m.uid === uid);
        if (summary && !summary.seen) {
            patchItems([uid], { seen: true });
            adjustUnseen(-1);
        }
        try {
            const data: Message = await api({ view: 'message', folder, uid });
            if (request === messageRequest.current) setMessage(data);
        } catch (error) {
            if (request === messageRequest.current) {
                handleError(error);
                setOpenUid(null);
            }
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [items, folder, handleError]);

    // /admin/email?uid=… (aviso de email novo): abre essa mensagem assim que a lista chega.
    const linked = useRef<number | null>(null);
    useEffect(() => {
        const url = new URL(window.location.href);
        const uid = Number(url.searchParams.get('uid'));
        if (!uid) return;
        linked.current = uid;
        url.searchParams.delete('uid');
        window.history.replaceState(window.history.state, '', url);
    }, []);
    useEffect(() => {
        if (listLoading || !linked.current) return;
        openMessage(linked.current);
        linked.current = null;
    }, [listLoading, openMessage]);

    const changeFolder = (path: string) => {
        setFolder(path);
        setQuery('');
        setSearch('');
        closeMessage();
    };

    /** Ações em uma ou várias mensagens, refletidas logo no ecrã. */
    const act = async (op: Op, uids: number[], destination?: string) => {
        if (!uids.length) return;
        const affected = items.filter((m) => uids.includes(m.uid));
        const removes = op === 'trash' || op === 'move';
        const openIndex = openUid ? items.findIndex((m) => m.uid === openUid) : -1;

        if (removes) {
            setItems((prev) => prev.filter((m) => !uids.includes(m.uid)));
            setTotal((t) => Math.max(0, t - uids.length));
            adjustUnseen(-affected.filter((m) => !m.seen).length);
        } else if (op === 'seen' || op === 'unseen') {
            const changing = affected.filter((m) => m.seen !== (op === 'seen'));
            patchItems(uids, { seen: op === 'seen' });
            adjustUnseen(op === 'seen' ? -changing.length : changing.length);
        } else {
            patchItems(uids, { flagged: op === 'flag' });
            if (message && uids.includes(message.uid)) setMessage({ ...message, flagged: op === 'flag' });
        }
        setSelected(new Set());

        if (openUid && uids.includes(openUid)) {
            if (removes) {
                // Como no Outlook: a seguinte abre logo, para despachar a caixa.
                const rest = items.filter((m) => !uids.includes(m.uid));
                const next = rest[Math.min(openIndex, rest.length - 1)];
                if (next) openMessage(next.uid);
                else closeMessage();
            } else if (op === 'unseen') {
                closeMessage();
            }
        }

        try {
            await post({ action: 'update', folder, uids, op, destination });
            if (removes) toast.success(op === 'trash' ? (uids.length > 1 ? `${uids.length} apagadas.` : 'Apagada.') : 'Movida.');
            if (removes) loadFolders();
        } catch (error) {
            handleError(error);
            loadPage(1, 'reset');
            loadFolders();
        }
    };

    const openDraft = (next: Draft, restored = false) => {
        setDraftRestored(restored);
        setComposerKey((k) => k + 1);
        setDraft(next);
    };

    /** Escrever: se ficou um rascunho por enviar, volta a abrir esse. */
    const compose = (mode: Draft['mode']) => {
        const saved = loadAutosave();
        if (saved && saved.draft.mode === mode && !saved.draft.inReplyTo) openDraft({ ...newDraft(mode), ...saved.draft }, true);
        else openDraft(newDraft(mode));
    };

    // Avisar antes de fechar o separador com um envio ainda por sair.
    useEffect(() => {
        const onBeforeUnload = (event: BeforeUnloadEvent) => {
            if (!pendingSends.current) return;
            event.preventDefault();
            event.returnValue = '';
        };
        window.addEventListener('beforeunload', onBeforeUnload);
        return () => window.removeEventListener('beforeunload', onBeforeUnload);
    }, []);

    /** Fecha logo o compositor e só envia ao fim de 5 s — dá para anular, como no Gmail. */
    const queueSend = (sending: Draft) => {
        setDraft(null);
        clearAutosave();
        pendingSends.current += 1;
        let cancelled = false;
        const label = sending.mode === 'group' ? 'ao grupo' : `para ${sending.to.map((a) => a.name || a.address).join(', ')}`;
        const id = toast(`A enviar ${label}…`, {
            duration: UNDO_MS,
            action: {
                label: 'Anular',
                onClick: () => {
                    cancelled = true;
                    pendingSends.current -= 1;
                    openDraft(sending);
                },
            },
        });

        setTimeout(async () => {
            if (cancelled) return;
            toast.loading(`A enviar ${label}…`, { id, action: undefined, duration: Infinity });
            const parts = {
                subject: sending.subject,
                body: sending.html,
                quote: sending.quote,
                signature: loadSignatureSettings(sending.sender ?? loadSender()),
                from: address,
                branded: sending.branded ?? loadBranded(),
                design: { ...EMPTY_DESIGN, ...sending.design },
            };
            const common = {
                subject: sending.subject.trim(),
                html: buildEmail(parts),
                text: buildEmailText(parts),
                attachments: (sending.files || []).map(({ filename, contentType, content }) => ({ filename, contentType, content })),
            };
            try {
                if (sending.mode === 'group') {
                    const result = await post({ action: 'group', groupId: sending.groupId, ...common });
                    if (result.queued) toast.success(`A enviar a ${result.count} pessoas em segundo plano. Leva uns minutos; a cópia aparece nos Enviados no fim.`, { id, duration: 8000 });
                    else if (result.failed?.length) toast.warning(`Enviado a ${result.sent}; falhou para ${result.failed.length}.`, { id, duration: 8000 });
                    else toast.success(`Enviado a ${result.sent} pessoas.`, { id, duration: 4000 });
                } else {
                    await post({
                        action: 'send',
                        to: sending.to.map(headerAddress),
                        cc: sending.cc.map(headerAddress),
                        bcc: sending.bcc.map(headerAddress),
                        ...common,
                        inReplyTo: sending.inReplyTo,
                        references: sending.references,
                        answered: sending.answered,
                    });
                    toast.success('Mensagem enviada.', { id, duration: 3000 });
                }
                if (sending.answered && sending.answered.folder === folderRef.current) patchItems([sending.answered.uid], { answered: true });
                loadFolders();
            } catch (error) {
                saveAutosave(sending);
                toast.error(`Não foi enviada: ${errorMessage(error)}`, {
                    id, duration: 15000, action: { label: 'Abrir', onClick: () => openDraft(sending) },
                });
            } finally {
                pendingSends.current -= 1;
            }
        }, UNDO_MS);
    };

    const reply = useCallback((kind: 'reply' | 'all' | 'forward') => {
        if (!message) return;
        const own = (address || '').toLowerCase();
        const replyTo = message.replyTo.length ? message.replyTo : message.from;
        const others = [...message.to, ...message.cc].filter((a) => a.address.toLowerCase() !== own && !replyTo.some((r) => r.address === a.address));
        openDraft({
            mode: 'single',
            to: kind === 'forward' ? [] : replyTo,
            cc: kind === 'all' ? others : [],
            bcc: [],
            subject: prefixed(kind === 'forward' ? 'Fwd' : 'Re', message.subject),
            html: '<p></p>',
            quote: quoteOf(message, kind === 'forward' ? 'forward' : 'reply'),
            inReplyTo: kind === 'forward' ? null : message.messageId,
            references: kind === 'forward' ? [] : [...message.references, ...(message.messageId ? [message.messageId] : [])],
            answered: kind === 'forward' ? null : { folder, uid: message.uid },
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [message, address, folder]);

    const downloadAttachment = async (index: number, filename: string) => {
        if (!message) return;
        if (isDemo()) return;
        const loading = toast.loading(`A descarregar ${filename}…`);
        try {
            const token = await accessToken();
            const res = await fetch(`/api/admin/mailbox?${new URLSearchParams({ view: 'attachment', folder, uid: String(message.uid), index: String(index) })}`, {
                headers: { Authorization: `Bearer ${token}` },
            });
            if (!res.ok) throw new Error('Não foi possível descarregar o anexo.');
            const url = URL.createObjectURL(await res.blob());
            const link = document.createElement('a');
            link.href = url;
            link.download = filename;
            link.click();
            setTimeout(() => URL.revokeObjectURL(url), 10_000);
            toast.dismiss(loading);
        } catch (error) {
            toast.dismiss(loading);
            handleError(error);
        }
    };

    // Atalhos de teclado (fora dos campos de texto e com o compositor fechado).
    useEffect(() => {
        const onKey = (event: KeyboardEvent) => {
            if (draft || event.metaKey || event.ctrlKey || event.altKey || isTyping(event.target)) return;
            const index = openUid ? items.findIndex((m) => m.uid === openUid) : -1;
            const go = (delta: number) => {
                const next = items[index === -1 ? 0 : index + delta];
                if (next) {
                    openMessage(next.uid);
                    document.querySelector(`[data-uid="${next.uid}"]`)?.scrollIntoView({ block: 'nearest' });
                }
            };
            const handlers: Record<string, () => void> = {
                j: () => go(1), ArrowDown: () => go(1), k: () => go(-1), ArrowUp: () => go(-1),
                r: () => reply('reply'), a: () => reply('all'), f: () => reply('forward'),
                s: () => message && act(message.flagged ? 'unflag' : 'flag', [message.uid]),
                u: () => message && act('unseen', [message.uid]),
                '#': () => message && act('trash', [message.uid]),
                Delete: () => message && act('trash', [message.uid]),
                c: () => compose('single'),
                '/': () => searchInput.current?.focus(),
                '?': () => setHelpOpen((v) => !v),
                Escape: () => { if (helpOpen) setHelpOpen(false); else if (selected.size) setSelected(new Set()); else closeMessage(); },
            };
            const handler = handlers[event.key];
            if (handler) {
                event.preventDefault();
                // O «/» também abre a pesquisa do menu lateral: aqui ganha a do email.
                if (event.key === '/') event.stopImmediatePropagation();
                handler();
            }
        };
        window.addEventListener('keydown', onKey, true);
        return () => window.removeEventListener('keydown', onKey, true);
    });

    const toggleSelected = (uid: number) =>
        setSelected((prev) => {
            const next = new Set(prev);
            if (next.has(uid)) next.delete(uid); else next.add(uid);
            return next;
        });

    const selectedUids = [...selected];
    const selectedItems = items.filter((m) => selected.has(m.uid));
    const moveTargets = folders.filter((f) => f.path !== folder && f.specialUse !== '\\Drafts');
    const inTrash = currentFolder?.specialUse === '\\Trash';

    const confirmTrash = (count: number) => !inTrash || window.confirm(count > 1 ? `Apagar ${count} mensagens de vez?` : 'Apagar esta mensagem de vez?');

    // Sugestões imediatas no "Para": quem já aparece nas mensagens carregadas.
    const recentAddresses = useMemo(() => {
        const own = (address || '').toLowerCase();
        const seen = new Map<string, Address>();
        for (const m of items) {
            for (const a of [...m.from, ...m.to]) {
                const key = a.address.toLowerCase();
                if (key && key !== own && !seen.has(key)) seen.set(key, a);
            }
        }
        return [...seen.values()].slice(0, 300);
    }, [items, address]);

    // Fecha-se o painel ao procurar ou mudar de pasta; aqui só muda a largura da lista.
    const reading = openUid !== null;
    const filtered = !!search || unseenOnly;

    if (sessionExpired || notConfigured) {
        return (
            <Frame>
                <div className="grid flex-1 place-items-center p-6 text-center">
                    {sessionExpired ? (
                        <div>
                            <p className="text-lg font-semibold">A sessão acabou</p>
                            <p className="mt-1 text-muted">Entra outra vez para ver o email.</p>
                            <Link href="/admin" className={cx(PRIMARY, 'mt-5')}>Entrar</Link>
                        </div>
                    ) : <NotConfiguredCard message={notConfigured!} />}
                </div>
            </Frame>
        );
    }

    return (
        <Frame>
            <FolderSidebar address={address && (isDemo() ? `${address} (exemplo)` : address)} folders={folders} current={folder} onChange={changeFolder}
                onCompose={() => compose('single')} onComposeGroup={() => compose('group')} />

            <div className="flex min-w-0 flex-1 flex-col">
            <header className={cx('flex shrink-0 flex-wrap items-center justify-between gap-x-6 gap-y-3 px-5 pt-5 md:px-8 md:pt-7', reading && 'max-xl:hidden')}>
                <div className="flex min-w-0 items-center gap-2 max-md:w-full">
                    <MenuButton />
                    <h2 className="min-w-0 truncate text-[22px] font-bold leading-tight tracking-[-0.02em] max-md:flex-1 max-md:text-[28px]">
                        <span className="md:hidden">Email</span>
                        <span className="max-md:hidden">{currentFolder?.name || 'Caixa de entrada'}</span>
                        {total > 0 && <span className="ml-2.5 text-[15px] font-medium tracking-normal text-muted max-md:hidden">{total.toLocaleString('pt-PT')}</span>}
                    </h2>
                    <button type="button" className={cx(PRIMARY, 'md:hidden')} onClick={() => compose('single')}>Escrever</button>
                </div>
                <form role="search" onSubmit={(e) => { e.preventDefault(); closeMessage(); setSearch(query.trim()); }} className="relative min-w-0 max-md:w-full md:w-[320px]">
                    <input ref={searchInput} type="text" aria-label="Procurar no email" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Nome, email ou assunto"
                        className={cx(FIELD, 'w-full pr-10 placeholder:text-muted')} />
                    {(query || search) && (
                        <button type="button" aria-label="Limpar pesquisa" onClick={() => { setQuery(''); setSearch(''); }} className="absolute right-1.5 top-1.5 flex h-8 w-8 cursor-pointer items-center justify-center text-muted hover:text-ink"><X className="h-4 w-4" /></button>
                    )}
                </form>
            </header>

            <div className={cx('mt-3 shrink-0 border-b border-line px-5 md:px-8', reading && 'max-xl:hidden')}>
                <div className="border-b border-line md:hidden"><FolderTabs folders={folders} current={folder} onChange={changeFolder} /></div>
                <div className="flex h-12 items-center gap-0.5 -ml-3">
                    {selected.size > 0 ? (
                        <>
                            <span className="ml-3 mr-2 font-semibold">{selected.size} {selected.size === 1 ? 'selecionada' : 'selecionadas'}</span>
                            <button type="button" className={TEXT_ACTION} onClick={() => act('seen', selectedUids)}>Lida</button>
                            <button type="button" className={TEXT_ACTION} onClick={() => act('unseen', selectedUids)}>Por ler</button>
                            <button type="button" className={cx(TEXT_ACTION, 'max-sm:hidden')} onClick={() => act(selectedItems.every((m) => m.flagged) ? 'unflag' : 'flag', selectedUids)}>Estrela</button>
                            {moveTargets.length > 0 && <MoveMenu folders={moveTargets} onMove={(path) => act('move', selectedUids, path)} />}
                            <button type="button" className={cx(TEXT_ACTION, 'hover:text-red-700')} onClick={() => confirmTrash(selected.size) && act('trash', selectedUids)}>Apagar</button>
                            <button type="button" className={ICON} title="Limpar seleção" aria-label="Limpar seleção" onClick={() => setSelected(new Set())}><X className="h-[18px] w-[18px]" strokeWidth={1.75} /></button>
                        </>
                    ) : (
                        <>
                            <button type="button" aria-pressed={unseenOnly} onClick={() => setUnseenOnly((v) => !v)} className={cx(TEXT_ACTION, unseenOnly && 'bg-paper text-ink')}>Só por ler</button>
                            {items.some((m) => !m.seen) && <button type="button" className={cx(TEXT_ACTION, 'max-sm:hidden')} onClick={() => act('seen', items.filter((m) => !m.seen).map((m) => m.uid))}>Marcar tudo como lido</button>}
                            <button type="button" className={ICON} title="Atualizar" aria-label="Atualizar" onClick={() => { loadPage(1, 'refresh'); loadFolders(); }}><RefreshCw className={cx('h-[18px] w-[18px]', listLoading && 'animate-spin motion-reduce:animate-none')} strokeWidth={1.75} /></button>
                            <button type="button" className={cx(ICON, 'max-md:hidden')} title="Atalhos de teclado (?)" aria-label="Atalhos de teclado" onClick={() => setHelpOpen(true)}><Keyboard className="h-[18px] w-[18px]" strokeWidth={1.75} /></button>
                        </>
                    )}
                </div>
            </div>

            <Photos.Provider value={photos}>
            <div className="flex min-h-0 flex-1">
                <div ref={listRef} className={cx('min-h-0 min-w-0 overflow-y-auto overscroll-contain', reading ? 'w-[380px] shrink-0 border-r border-line max-xl:hidden 2xl:w-[420px]' : 'flex-1')}>
                    {listLoading && items.length === 0 ? <ListSkeleton /> : items.length === 0 ? (
                        <div className="px-6 py-24 text-center">
                            <p className="text-lg font-semibold">{search ? 'Nada corresponde ao que procuras' : unseenOnly ? 'Está tudo lido' : 'Esta pasta está vazia'}</p>
                            {filtered && <button type="button" onClick={() => { setQuery(''); setSearch(''); setUnseenOnly(false); }} className={cx(BUTTON, 'mt-5')}>Ver todas</button>}
                        </div>
                    ) : (
                        <>
                            {search && <p className={cx('pt-5 text-muted', reading ? 'px-5' : 'px-5 md:px-8')}>{total.toLocaleString('pt-PT')} {total === 1 ? 'resultado' : 'resultados'} para «{search}»</p>}
                            <MailList items={items} outgoing={isSentFolder} narrow={reading} openUid={openUid} selected={selected}
                                onOpen={openMessage} onSelect={toggleSelected} onStar={(m) => act(m.flagged ? 'unflag' : 'flag', [m.uid])} />
                            {hasMore ? (
                                <div ref={sentinel} className="flex h-20 items-center justify-center text-muted">
                                    {listLoading ? <Loader2 className="h-5 w-5 animate-spin" aria-label="A carregar mais" /> : <button type="button" className={LINK} onClick={() => loadPage(pagesLoaded + 1, 'append')}>Ver mais</button>}
                                </div>
                            ) : <div className="h-12" />}
                        </>
                    )}
                </div>
                {reading && (
                    <MailReader message={message} moveTargets={moveTargets} inTrash={inTrash} onClose={closeMessage} onReply={reply} onDownload={downloadAttachment}
                        onAct={(op, destination) => { if (message && (op !== 'trash' || confirmTrash(1))) act(op, [message.uid], destination); }} />
                )}
            </div>

            </Photos.Provider>
            </div>

            {draft && (
                <Composer key={composerKey} draft={draft} from={address} recent={recentAddresses} restored={draftRestored}
                    onClose={() => setDraft(null)} onSend={queueSend} onError={handleError} />
            )}
            {helpOpen && <Shortcuts onClose={() => setHelpOpen(false)} />}
        </Frame>
    );
}

const TEXT_ACTION = 'inline-flex h-10 shrink-0 cursor-pointer items-center whitespace-nowrap rounded-[10px] px-3 text-[15px]! font-semibold! text-muted outline-none transition-colors hover:text-ink focus-visible:ring-2 focus-visible:ring-brand';

const MenuContext = createContext<() => void>(() => {});

function MenuButton() {
    const open = useContext(MenuContext);
    return <button type="button" onClick={open} aria-label="Abrir menu" className={cx(ICON, '-ml-2.5 md:hidden')}><Menu className="h-5 w-5" /></button>;
}

/** O menu do admin e a página em branco ao lado, a toda a altura. */
function Frame({ children }: { children: ReactNode }) {
    const [menuOpen, setMenuOpen] = useState(false);
    const openMenu = useCallback(() => setMenuOpen(true), []);
    const closeMenu = useCallback(() => setMenuOpen(false), []);
    return (
        <div className="flex h-dvh bg-white">
            <AdminSidebar open={menuOpen} onClose={closeMenu} />
            <main className={`${FONT} flex min-w-0 flex-1 text-[15px] leading-[1.45] text-ink tabular-nums`}>
                <MenuContext.Provider value={openMenu}>{children}</MenuContext.Provider>
            </main>
            <Toaster position="bottom-center" toastOptions={{ style: { background: '#0f1b33', border: 0, borderRadius: 10, color: '#fff', fontFamily: 'var(--font-admin-sans)', fontSize: 15 } }} />
        </div>
    );
}

function Shortcuts({ onClose }: { onClose: () => void }) {
    return (
        <div className="fixed inset-0 z-[60] grid place-items-center bg-ink/30 p-5" onClick={onClose}>
            <div role="dialog" aria-label="Atalhos de teclado" className="w-full max-w-[440px] rounded-2xl bg-white p-7 shadow-[0_18px_50px_rgba(15,27,51,0.14)]" onClick={(e) => e.stopPropagation()}>
                <h2 className="text-xl font-bold tracking-[-0.02em]">Atalhos de teclado</h2>
                <dl className="mt-3">
                    {SHORTCUTS.map(([key, label]) => <div key={key} className="flex justify-between gap-5 py-1.5"><dt className="text-muted">{label}</dt><dd className="font-semibold">{key}</dd></div>)}
                </dl>
                <button type="button" onClick={onClose} className={cx(BUTTON, 'mt-5 w-full')}>Fechar</button>
            </div>
        </div>
    );
}

function NotConfiguredCard({ message }: { message: string }) {
    return (
        <div className="max-w-[560px] text-left">
            <h1 className="text-[28px] font-bold leading-tight tracking-[-0.025em]">O email não está ligado</h1>
            <p className="mt-2 text-muted">{message}</p>
            <p className="mt-6">No Railway, confirma estas definições:</p>
            <pre className="mt-3 overflow-x-auto rounded-[10px] bg-paper p-4 text-sm leading-relaxed">{`MAILBOX_USER=geral@apostoladodegarabandal.com
MAILBOX_PASSWORD=palavra-passe de aplicação do Zoho
MAILBOX_IMAP_HOST=imappro.zoho.eu
MAILBOX_SMTP_HOST=smtppro.zoho.eu`}</pre>
        </div>
    );
}
