"use client";

import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, FolderInput, Forward, Mail, Paperclip, ReplyAll, Star, Trash2, X } from 'lucide-react';
import { formatSize, fullAddress, type Folder, type Message, type Op } from './mail-api';
import Avatar from './Avatar';
import { formatFullDate } from './dates';
import { BUTTON, ICON, PRIMARY, cx } from './mail-style';

export default function MailReader({ message, moveTargets, inTrash, onClose, onReply, onAct, onDownload }: {
    message: Message | null;
    moveTargets: Folder[];
    inTrash: boolean;
    onClose: () => void;
    onReply: (kind: 'reply' | 'all' | 'forward') => void;
    onAct: (op: Op, destination?: string) => void;
    onDownload: (index: number, filename: string) => void;
}) {
    const sender = message?.from[0];
    return (
        <section aria-label="Mensagem" className="flex min-h-0 min-w-0 flex-1 flex-col bg-white">
            <div className="flex h-16 shrink-0 items-center gap-1 px-3 md:px-6">
                <button type="button" className={cx(ICON, 'xl:hidden')} title="Voltar à lista" aria-label="Voltar à lista" onClick={onClose}><ArrowLeft className="h-5 w-5" /></button>
                <button type="button" className={cx(ICON, 'max-xl:hidden')} title="Fechar (Esc)" aria-label="Fechar" onClick={onClose}><X className="h-5 w-5" strokeWidth={1.75} /></button>
                <span className="flex-1" />
                {message && (
                    <>
                        <button type="button" className={ICON} title={message.flagged ? 'Tirar estrela (s)' : 'Pôr estrela (s)'} aria-label={message.flagged ? 'Tirar estrela' : 'Pôr estrela'} onClick={() => onAct(message.flagged ? 'unflag' : 'flag')}>
                            <Star className={cx('h-[18px] w-[18px]', message.flagged && 'fill-current text-ink')} strokeWidth={1.75} />
                        </button>
                        <button type="button" className={ICON} title="Marcar como não lida (u)" aria-label="Marcar como não lida" onClick={() => onAct('unseen')}><Mail className="h-[18px] w-[18px]" strokeWidth={1.75} /></button>
                        {moveTargets.length > 0 && <MoveMenu folders={moveTargets} onMove={(path) => onAct('move', path)} />}
                        <button type="button" className={cx(ICON, 'hover:text-red-700')} title={inTrash ? 'Apagar de vez' : 'Apagar (#)'} aria-label="Apagar" onClick={() => onAct('trash')}><Trash2 className="h-[18px] w-[18px]" strokeWidth={1.75} /></button>
                    </>
                )}
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
                {!message ? <ReaderSkeleton /> : (
                    <>
                        <header className="px-5 pt-2 md:px-9">
                            <h2 className="text-[26px] font-bold leading-[1.2] tracking-[-0.025em] [overflow-wrap:anywhere]">{message.subject}</h2>
                            <div className="mt-5 flex items-center gap-3.5">
                            <Avatar person={sender} large />
                            <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-0.5">
                                <p className="min-w-0 [overflow-wrap:anywhere]">
                                    <span className="font-semibold">{sender?.name || sender?.address || 'Sem remetente'}</span>
                                    {sender?.name && <span className="ml-2 text-muted">{sender.address}</span>}
                                </p>
                                <time className="text-sm text-muted">{formatFullDate(message.date)}</time>
                            </div>
                            <p className="mt-0.5 text-sm text-muted [overflow-wrap:anywhere]">
                                Para {message.to.map(fullAddress).join(', ') || 'ninguém'}
                                {message.cc.length > 0 && <>, com cópia para {message.cc.map(fullAddress).join(', ')}</>}
                            </p>
                            </div>
                            </div>
                            {message.attachments.length > 0 && (
                                <div className="mt-5 flex flex-wrap gap-2">
                                    {message.attachments.map((att) => (
                                        <button key={att.index} type="button" title="Descarregar" onClick={() => onDownload(att.index, att.filename)} className={cx(BUTTON, 'inline-flex max-w-full items-center gap-2.5')}>
                                            <Paperclip className="h-4 w-4 shrink-0 text-muted" strokeWidth={1.75} aria-hidden />
                                            <span className="max-w-[260px] truncate">{att.filename}</span>
                                            <span className="shrink-0 text-sm font-normal text-muted">{formatSize(att.size)}</span>
                                        </button>
                                    ))}
                                </div>
                            )}
                            <div className="mt-6 border-b border-line" />
                        </header>
                        <MessageBody html={message.html} />
                    </>
                )}
            </div>

            {message && (
                <div className="flex shrink-0 items-center gap-2 border-t border-line px-5 py-3.5 md:px-9">
                    <button type="button" className={PRIMARY} onClick={() => onReply('reply')}>Responder</button>
                    <button type="button" className={cx(BUTTON, 'inline-flex items-center gap-2')} title="Responder a todos" onClick={() => onReply('all')}><ReplyAll className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden /><span className="max-sm:sr-only">Responder a todos</span></button>
                    <button type="button" className={cx(BUTTON, 'inline-flex items-center gap-2')} title="Reencaminhar" onClick={() => onReply('forward')}><Forward className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden /><span className="max-sm:sr-only">Reencaminhar</span></button>
                </div>
            )}
        </section>
    );
}

export function MoveMenu({ folders, onMove }: { folders: Folder[]; onMove: (path: string) => void }) {
    return (
        <label className={ICON} title="Mover para outra pasta">
            <FolderInput className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden />
            <select value="" onChange={(e) => e.target.value && onMove(e.target.value)} aria-label="Mover para" className="absolute inset-0 w-full cursor-pointer opacity-0">
                <option value="">Mover para…</option>
                {folders.map((folder) => <option key={folder.path} value={folder.path}>{folder.name}</option>)}
            </select>
        </label>
    );
}

function ReaderSkeleton() {
    const bar = 'animate-pulse rounded-md bg-paper motion-reduce:animate-none';
    return (
        <div role="status" aria-label="A abrir a mensagem" className="space-y-4 px-5 pt-3 md:px-9">
            <div className={`${bar} h-7 w-3/5`} /><div className={`${bar} h-4 w-2/5`} /><div className={`${bar} mt-8 h-40`} />
        </div>
    );
}

/**
 * O HTML do email num iframe sem scripts (já vem limpo do servidor). Com
 * allow-same-origin dá para medir a altura e deixar a página toda fazer
 * scroll, em vez de uma caixa com scroll dentro de outra.
 */
function MessageBody({ html }: { html: string }) {
    const frame = useRef<HTMLIFrameElement>(null);
    const [height, setHeight] = useState(240);

    const srcDoc = useMemo(() => `<base target="_blank"><style>
        html,body{margin:0}
        body{padding:24px 0 32px;font:15px/1.6 -apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0f1b33;overflow-wrap:anywhere;overflow-x:auto}
        img{max-width:100%;height:auto}
        a{color:#2b51c7}
        blockquote{margin:8px 0;padding-left:14px;border-left:2px solid #e2e7f0;color:#5b6475}
        pre{white-space:pre-wrap}
    </style>${html}`, [html]);

    useEffect(() => {
        const iframe = frame.current;
        if (!iframe) return;
        let observer: ResizeObserver | null = null;
        const measure = () => {
            const doc = iframe.contentDocument;
            if (doc?.documentElement) setHeight(Math.max(120, doc.documentElement.scrollHeight));
        };
        const onLoad = () => {
            measure();
            const doc = iframe.contentDocument;
            if (doc?.body) {
                observer = new ResizeObserver(measure);
                observer.observe(doc.body);
                // Imagens que chegam depois mudam a altura.
                doc.querySelectorAll('img').forEach((img) => img.addEventListener('load', measure));
            }
        };
        iframe.addEventListener('load', onLoad);
        return () => {
            iframe.removeEventListener('load', onLoad);
            observer?.disconnect();
        };
    }, [srcDoc]);

    return (
        <div className="px-5 md:px-9">
            <iframe ref={frame} className="block w-full border-0 bg-white" title="Conteúdo da mensagem"
                sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox" srcDoc={srcDoc} style={{ height }} />
        </div>
    );
}
