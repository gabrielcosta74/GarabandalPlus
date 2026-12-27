import type { DragEvent, ReactNode } from 'react';

import { cx } from '../ui';

const FOCUS = 'outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand';

/** One line of the list at the left of the documents: a folder, a month or a shortcut. */
export default function NavItem({ children, count, icon, active, attention = false, depth = 0, onClick, onDropFiles }: {
  children: ReactNode;
  count?: number;
  icon?: ReactNode;
  active: boolean;
  /** Something to do there: the count turns red. */
  attention?: boolean;
  depth?: number;
  onClick: () => void;
  /** Files dropped on a folder go straight into it. */
  onDropFiles?: (files: FileList) => void;
}) {
  const over = (event: DragEvent<HTMLButtonElement>, on: boolean) => {
    if (!onDropFiles || !event.dataTransfer.types.includes('Files')) return;
    if (on) event.preventDefault();
    event.currentTarget.toggleAttribute('data-over', on);
  };
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? 'true' : undefined}
      onDragOver={event => over(event, true)}
      onDragLeave={event => over(event, false)}
      onDrop={event => {
        over(event, false);
        if (!onDropFiles || !event.dataTransfer.files.length) return;
        event.preventDefault();
        event.stopPropagation();
        onDropFiles(event.dataTransfer.files);
      }}
      style={depth ? { paddingLeft: `${0.75 + depth * 1.75}rem` } : undefined}
      className={cx('flex min-h-11 w-full items-center gap-3 rounded-[10px] px-3 text-left transition-colors duration-150 data-[over]:bg-brand data-[over]:text-white', FOCUS,
        active ? 'bg-zinc-50 font-semibold! text-zinc-900' : 'text-zinc-700 hover:bg-zinc-50/70 hover:text-zinc-900')}
    >
      {icon && <span className="shrink-0 opacity-75" aria-hidden>{icon}</span>}
      <span className="min-w-0 flex-1 py-2 leading-snug">{children}</span>
      {count !== undefined && <span className={cx('shrink-0', attention && count > 0 ? 'font-semibold text-rose-700' : 'font-normal text-zinc-500')}>{count}</span>}
    </button>
  );
}
