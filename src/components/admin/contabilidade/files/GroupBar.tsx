import type { ReactNode } from 'react';
import { X } from 'lucide-react';

import { Button, IconButton } from '../ui';

/** What can be done to the files picked. Stays in sight while the list scrolls. */
export default function GroupBar({ count, total, onAll, onClear, children }: { count: number; total: number; onAll: () => void; onClear: () => void; children: ReactNode }) {
  return (
    <div role="toolbar" aria-label="Ficheiros escolhidos" className="lg-float sticky bottom-4 z-30 mt-6 flex items-center gap-1.5 rounded-[14px] p-2 pl-4 sm:gap-2">
      <p className="min-w-0 flex-1 truncate font-semibold text-zinc-900" aria-live="polite">{count ? <>{count}<span className="max-sm:hidden"> {count === 1 ? 'escolhido' : 'escolhidos'}</span></> : 'Escolhe os ficheiros'}</p>
      {count < total && <Button variant="ghost" className="px-3!" onClick={onAll}>Todos</Button>}
      {children}
      <IconButton label="Cancelar a escolha" onClick={onClear}><X className="h-[18px] w-[18px]" aria-hidden /></IconButton>
    </div>
  );
}

/** The icon of a line, which is also where it is picked: a box appears under the pointer. */
export function PickBox({ picked, showing, name, icon, onPick }: { picked: boolean; /** Picking is going on: every line shows its box. */ showing: boolean; name: string; icon: ReactNode; onPick: (range: boolean) => void }) {
  return (
    <button
      type="button" role="checkbox" aria-checked={picked} aria-label={`Escolher ${name}`} onClick={event => onPick(event.shiftKey)}
      className="group/pick -ml-3 flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] text-zinc-500 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand"
    >
      <span className={showing ? 'hidden' : 'group-hover/line:hidden group-focus-visible/pick:hidden'} aria-hidden>{icon}</span>
      <span
        aria-hidden
        className={`${showing ? 'flex' : 'hidden group-hover/line:flex group-focus-visible/pick:flex'} h-5 w-5 items-center justify-center rounded-[6px] border-[1.5px] transition-colors ${picked ? 'border-zinc-900 bg-zinc-900 text-white' : 'border-zinc-400 bg-white'}`}
      >
        {picked && <svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-3.5 w-3.5"><path d="M2.5 6.3l2.3 2.3 4.7-5" /></svg>}
      </span>
    </button>
  );
}
