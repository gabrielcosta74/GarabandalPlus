"use client";

import { useState } from 'react';
import { Archive, ChevronDown, File, Folder as FolderIcon, Inbox, Send, ShieldAlert, Trash2, type LucideIcon } from 'lucide-react';
import type { Folder } from './mail-api';
import { BUTTON, PRIMARY, cx } from './mail-style';

const ICONS: Record<string, LucideIcon> = {
    '\\Inbox': Inbox, '\\Sent': Send, '\\Drafts': File, '\\Junk': ShieldAlert, '\\Archive': Archive, '\\Trash': Trash2,
};

/** Coluna das pastas. No telemóvel dá lugar aos separadores (FolderTabs). */
export default function FolderSidebar({ address, folders, current, onChange, onCompose, onComposeGroup }: {
    address: string | null;
    folders: Folder[];
    current: string;
    onChange: (path: string) => void;
    onCompose: () => void;
    onComposeGroup: () => void;
}) {
    const [showEmpty, setShowEmpty] = useState(false);
    const main = folders.filter((folder) => folder.specialUse && ICONS[folder.specialUse]);
    const others = folders.filter((folder) => !main.includes(folder));
    // As pastas vazias (o Zoho cria várias) ficam guardadas atrás de um botão.
    const used = others.filter((folder) => folder.total > 0 || folder.path === current);
    const empty = others.filter((folder) => !used.includes(folder));

    const row = (folder: Folder) => {
        const active = folder.path === current;
        const Icon = (folder.specialUse && ICONS[folder.specialUse]) || FolderIcon;
        return (
            <li key={folder.path}>
                <button type="button" aria-current={active ? 'page' : undefined} onClick={() => onChange(folder.path)}
                    className={cx(
                        'flex h-10 w-full cursor-pointer items-center gap-3 rounded-[10px] px-3 text-left text-[15px]! outline-none transition-colors focus-visible:ring-2 focus-visible:ring-brand',
                        active ? 'bg-paper font-semibold! text-ink' : 'font-medium! text-muted hover:text-ink',
                    )}>
                    <Icon className="h-[18px] w-[18px] shrink-0" strokeWidth={1.75} aria-hidden />
                    <span className="min-w-0 flex-1 truncate">{folder.name}</span>
                    {folder.unseen > 0 && <span className={cx('text-sm', folder.specialUse === '\\Inbox' ? 'font-semibold text-ink' : 'font-normal')}>{folder.unseen}</span>}
                </button>
            </li>
        );
    };

    return (
        <aside className="hidden w-[276px] shrink-0 flex-col border-r border-line md:flex">
            <div className="px-5 pt-7">
                <h1 className="text-[28px] font-bold leading-tight tracking-[-0.025em]">Email</h1>
                <p className="truncate text-[13px] text-muted" title={address || undefined}>{address || '\u00a0'}</p>
                <button type="button" className={cx(PRIMARY, 'mt-5 w-full')} onClick={onCompose}>Escrever</button>
                <button type="button" className={cx(BUTTON, 'mt-2 w-full')} onClick={onComposeGroup}>Escrever a um grupo</button>
            </div>
            <nav aria-label="Pastas" className="mt-6 min-h-0 flex-1 overflow-y-auto px-2 pb-6 [scrollbar-width:thin]">
                {!folders.length && <div className="space-y-5 px-3 pt-2">{[120, 84, 96, 60, 72].map((width) => <span key={width} style={{ width }} className="block h-4 animate-pulse rounded-md bg-paper motion-reduce:animate-none" />)}</div>}
                <ul className="space-y-0.5">{main.map(row)}</ul>
                {others.length > 0 && <h2 className="px-3 pb-1.5 pt-6 text-[13px] font-medium text-muted">Outras pastas</h2>}
                <ul className="space-y-0.5">{used.map(row)}{showEmpty && empty.map(row)}</ul>
                {empty.length > 0 && (
                    <button type="button" aria-expanded={showEmpty} onClick={() => setShowEmpty((value) => !value)} className="flex h-10 w-full cursor-pointer items-center gap-3 rounded-[10px] px-3 text-left text-[15px]! font-medium! text-muted outline-none transition-colors hover:text-ink focus-visible:ring-2 focus-visible:ring-brand">
                        <ChevronDown className={cx('h-[18px] w-[18px] transition-transform', showEmpty && 'rotate-180')} strokeWidth={1.75} aria-hidden />
                        {showEmpty ? 'Esconder vazias' : 'Mostrar vazias'}
                    </button>
                )}
            </nav>
        </aside>
    );
}
