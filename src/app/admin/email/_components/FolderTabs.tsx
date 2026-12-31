"use client";

import { Popover, PopoverButton, PopoverPanel } from '@headlessui/react';
import { ChevronDown } from 'lucide-react';
import type { Folder } from './mail-api';
import { FLOAT, cx } from './mail-style';

const MAIN = ['\\Inbox', '\\Sent', '\\Drafts', '\\Junk', '\\Archive', '\\Trash'];

const tab = (active: boolean) => cx(
    'h-12 shrink-0 cursor-pointer whitespace-nowrap border-b-2 text-[15px]! font-semibold! outline-none transition-colors focus-visible:bg-paper',
    active ? 'border-ink text-ink' : 'border-transparent text-muted hover:text-ink',
);

/** As pastas de sempre em separadores; as outras em «Mais». */
export default function FolderTabs({ folders, current, onChange }: { folders: Folder[]; current: string; onChange: (path: string) => void }) {
    const main = MAIN.flatMap((use) => folders.filter((folder) => folder.specialUse === use).slice(0, 1));
    const others = folders.filter((folder) => !main.includes(folder)).sort((a, b) => Number(b.total > 0) - Number(a.total > 0));
    const other = others.find((folder) => folder.path === current);

    if (!folders.length) {
        return <div className="flex h-12 items-center gap-7">{[112, 72, 88, 48].map((width) => <span key={width} style={{ width }} className="h-4 animate-pulse rounded-md bg-paper motion-reduce:animate-none" />)}</div>;
    }
    return (
        <div className="-mb-px flex min-w-0 max-w-full gap-7">
            <div className="flex min-w-0 gap-7 overflow-x-auto [scrollbar-width:none]">
                {main.map((folder) => (
                    <button key={folder.path} type="button" aria-pressed={folder.path === current} onClick={() => onChange(folder.path)} className={tab(folder.path === current)}>
                        {folder.name}{folder.unseen > 0 && <span className="ml-1.5 font-medium text-muted">{folder.unseen}</span>}
                    </button>
                ))}
            </div>
            {others.length > 0 && (
                <Popover className="relative shrink-0">
                    <PopoverButton className={cx(tab(!!other), 'inline-flex items-center gap-1')}>
                        {other?.name || 'Mais'}<ChevronDown className="h-4 w-4 text-muted" aria-hidden />
                    </PopoverButton>
                    <PopoverPanel className={cx(FLOAT, 'absolute right-0 z-30 mt-2 max-h-[60vh] w-64 max-w-[calc(100vw-3rem)] overflow-y-auto p-2')}>
                        {({ close }) => (
                            <>
                                {others.map((folder) => (
                                    <button key={folder.path} type="button" onClick={() => { onChange(folder.path); close(); }}
                                        className={cx('flex h-10 w-full cursor-pointer items-center justify-between gap-4 rounded-[10px] px-3 text-left text-[15px]! outline-none hover:bg-paper focus-visible:bg-paper', folder.path === current ? 'font-semibold!' : 'font-medium!')}>
                                        <span className="truncate">{folder.name}</span>
                                        <span className="text-sm font-normal text-muted">{folder.total > 0 ? folder.total.toLocaleString('pt-PT') : 'Vazia'}</span>
                                    </button>
                                ))}
                            </>
                        )}
                    </PopoverPanel>
                </Popover>
            )}
        </div>
    );
}
