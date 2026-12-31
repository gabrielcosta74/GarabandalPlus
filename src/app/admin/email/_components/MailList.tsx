"use client";

import { useMemo } from 'react';
import { Paperclip, Reply, Star } from 'lucide-react';
import Avatar from './Avatar';
import type { Address, Summary } from './mail-api';
import { dayGroup, formatListDate } from './dates';
import { cx } from './mail-style';

export const who = (list: Address[]) => list.map((a) => a.name || a.address).join(', ') || 'Sem nome';

type Props = {
    items: Summary[];
    /** Enviados e rascunhos mostram para quem vai. */
    outgoing: boolean;
    /** Com uma mensagem aberta ao lado: linhas de dois andares. */
    narrow: boolean;
    openUid: number | null;
    selected: Set<number>;
    onOpen: (uid: number) => void;
    onSelect: (uid: number) => void;
    onStar: (message: Summary) => void;
};

export default function MailList({ items, ...row }: Props) {
    const groups = useMemo(() => {
        const out: { label: string; items: Summary[] }[] = [];
        for (const message of items) {
            const label = dayGroup(message.date);
            if (out[out.length - 1]?.label !== label) out.push({ label, items: [] });
            out[out.length - 1].items.push(message);
        }
        return out;
    }, [items]);

    return groups.map((group, index) => (
        <section key={`${group.label}-${index}`} aria-label={group.label}>
            <h2 className={cx('sticky top-0 z-[1] bg-white pb-2 pt-5 text-[13px] font-medium text-muted', row.narrow ? 'px-5' : 'px-5 md:px-8')}>{group.label}</h2>
            <ul>{group.items.map((message) => <Row key={message.uid} message={message} {...row} />)}</ul>
        </section>
    ));
}

function Row({ message, outgoing, narrow, openUid, selected, onOpen, onSelect, onStar }: { message: Summary } & Omit<Props, 'items'>) {
    const isOpen = message.uid === openUid;
    const isSelected = selected.has(message.uid);
    const unread = !message.seen;
    const name = outgoing ? `Para ${who(message.to)}` : who(message.from);
    const marks = (
        <span className="flex shrink-0 items-center gap-2 text-muted">
            {message.answered && <Reply className="h-4 w-4" strokeWidth={1.75} aria-label="Respondida" />}
            {message.hasAttachments && <Paperclip className="h-4 w-4" strokeWidth={1.75} aria-label="Com anexos" />}
        </span>
    );

    return (
        <li data-uid={message.uid} onClick={() => onOpen(message.uid)}
            className={cx(
                'group flex cursor-pointer gap-3 border-b border-line/70 transition-colors',
                narrow ? 'items-center px-5 py-3' : 'items-center px-5 py-3 md:h-[60px] md:px-8 md:py-0',
                isOpen ? 'bg-paper' : isSelected ? 'bg-brand-50/60' : 'hover:bg-paper/70',
            )}>
            <span className={cx('relative flex h-[22px] w-[18px] shrink-0 items-center justify-center')}>
                {unread && !isSelected && <span aria-label="Por ler" className="h-2 w-2 rounded-full bg-brand group-hover:opacity-0 max-md:group-hover:opacity-100" />}
                <input type="checkbox" checked={isSelected} aria-label={`Selecionar ${message.subject}`} onClick={(e) => e.stopPropagation()} onChange={() => onSelect(message.uid)}
                    className={cx('absolute h-[17px] w-[17px] cursor-pointer accent-ink focus-visible:opacity-100', isSelected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100', !isSelected && 'max-md:hidden')} />
            </span>

            <Avatar person={outgoing ? message.to[0] : message.from[0]} />

            <span className={cx('grid min-w-0 flex-1 gap-0.5', !narrow && 'md:flex md:items-center md:gap-6')}>
                <span className={cx('flex min-w-0 items-baseline gap-3', !narrow && 'md:w-[250px] md:shrink-0')}>
                    <button type="button" onClick={(e) => { e.stopPropagation(); onOpen(message.uid); }}
                        className={cx('min-w-0 flex-1 cursor-pointer truncate text-left text-[15px]! outline-none focus-visible:underline', unread ? 'font-bold!' : 'font-medium!')}>{name}</button>
                    <time className={cx('shrink-0 text-sm', unread ? 'font-semibold text-ink' : 'text-muted', !narrow && 'md:hidden')}>{formatListDate(message.date)}</time>
                </span>
                <span className="flex min-w-0 flex-1 items-center gap-3">
                    <span className={cx('min-w-0 flex-1 truncate', unread ? 'font-semibold text-ink' : 'text-muted')}>{message.subject}</span>
                    {marks}
                    <button type="button" aria-label={message.flagged ? 'Tirar estrela' : 'Pôr estrela'} onClick={(e) => { e.stopPropagation(); onStar(message); }}
                        className={cx('shrink-0 cursor-pointer outline-none transition-opacity focus-visible:opacity-100', message.flagged ? 'text-ink' : 'text-muted opacity-0 hover:text-ink group-hover:opacity-100 max-md:hidden')}>
                        <Star className={cx('h-4 w-4', message.flagged && 'fill-current')} strokeWidth={1.75} />
                    </button>
                </span>
            </span>
            {!narrow && <time className={cx('hidden w-[84px] shrink-0 text-right text-sm md:block', unread ? 'font-semibold text-ink' : 'text-muted')}>{formatListDate(message.date)}</time>}
        </li>
    );
}

export function ListSkeleton() {
    return (
        <div role="status" aria-label="A carregar as mensagens" className="px-5 pt-5 md:px-8">
            {Array.from({ length: 9 }, (_, index) => (
                <div key={index} className="flex h-[60px] items-center gap-6 border-b border-line/70">
                    <span className="h-9 w-9 shrink-0 animate-pulse rounded-full bg-paper motion-reduce:animate-none" />
                    <span className="h-4 w-40 shrink-0 animate-pulse rounded-md bg-paper motion-reduce:animate-none" />
                    <span className="h-4 flex-1 animate-pulse rounded-md bg-paper motion-reduce:animate-none" />
                </div>
            ))}
        </div>
    );
}
