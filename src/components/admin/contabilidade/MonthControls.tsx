"use client";

import { Menu, MenuButton, MenuItem, MenuItems } from '@headlessui/react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, ChevronDown, ChevronLeft, ChevronRight, CircleAlert, Folder, List, LockKeyhole, type LucideIcon } from 'lucide-react';

import { formatPeriod } from '../../../lib/ledger/format';
import { Count, IconButton, SPRING, cx } from './ui';

/** The page shows one month at a time; one quiet button keeps the others from being forgotten. */
export function OpenMonths({ counts, current, onPick }: { counts: Record<string, number>; current: string | null; onPick: (period: string) => void }) {
  const others = Object.entries(counts).filter(([period, count]) => period !== current && count > 0).sort(([a], [b]) => b.localeCompare(a));
  if (others.length === 0) return null;
  const total = others.reduce((sum, [, count]) => sum + count, 0);
  return (
    <Menu as="div" className="relative">
      <MenuButton className="lg-pill flex h-9 items-center gap-2 rounded-full pl-3.5 pr-3 text-[14px] font-medium text-zinc-600 outline-none transition-colors duration-150 hover:text-zinc-900 focus-visible:ring-[3px] focus-visible:ring-zinc-900/15">
        <span className="h-2 w-2 rounded-full bg-orange-500" aria-hidden />
        <span className="tabular-nums">{total}</span> noutros meses
        <ChevronDown className="h-3.5 w-3.5 text-zinc-400" aria-hidden />
      </MenuButton>
      <MenuItems
        transition
        anchor={{ to: 'bottom end', gap: 8 }}
        className="lg-float z-50 w-60 origin-top-right rounded-2xl p-1.5 transition duration-200 ease-[cubic-bezier(0.32,0.72,0,1)] focus:outline-none data-[closed]:scale-95 data-[closed]:opacity-0"
      >
        {others.map(([period, count]) => (
          <MenuItem key={period}>
            <button
              type="button"
              onClick={() => onPick(period)}
              className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left text-[14px] text-zinc-900 transition-colors duration-100 data-[focus]:bg-zinc-900/[0.06]"
            >
              {formatPeriod(period)}
              <Count value={count} tone="attention" />
            </button>
          </MenuItem>
        ))}
      </MenuItems>
    </Menu>
  );
}

/** ‹ Month › with the month itself opening a list of every month and what is left in each. */
export function MonthSwitcher({
  periods,
  period,
  openByPeriod,
  onPick,
}: {
  periods: string[];
  period: string | null;
  openByPeriod: Record<string, number>;
  onPick: (period: string) => void;
}) {
  // Months are listed newest first; "previous" goes back in time.
  const index = period ? periods.indexOf(period) : -1;
  const older = index >= 0 ? periods[index + 1] : undefined;
  const newer = index > 0 ? periods[index - 1] : undefined;
  const elsewhere = Object.entries(openByPeriod).some(([p, count]) => p !== period && count > 0);

  return (
    <div className="lg-pill flex items-center rounded-full p-0.5">
      <IconButton label="Mês anterior" className="h-10 w-10 md:h-8 md:w-8" disabled={!older} onClick={() => older && onPick(older)}>
        <ChevronLeft className="h-4 w-4" aria-hidden />
      </IconButton>
      <Menu as="div" className="relative">
        <MenuButton className="relative flex h-10 min-w-[8rem] items-center sm:min-w-[9.5rem] justify-center gap-1.5 rounded-full px-3 text-[14px] font-semibold tracking-[-0.01em] text-zinc-900 md:h-8 outline-none transition-colors duration-150 hover:bg-zinc-900/[0.04] focus-visible:ring-[3px] focus-visible:ring-zinc-900/15 data-[open]:bg-zinc-900/[0.06]">
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span
              key={period || 'none'}
              initial={{ opacity: 0, y: 6, filter: 'blur(2px)' }}
              animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
              exit={{ opacity: 0, y: -6, filter: 'blur(2px)' }}
              transition={SPRING}
            >
              {period ? formatPeriod(period) : '—'}
            </motion.span>
          </AnimatePresence>
          <ChevronDown className="h-3.5 w-3.5 text-zinc-400" aria-hidden />
          {elsewhere && <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-orange-500" title="Há outros meses por tratar" aria-hidden />}
        </MenuButton>
        <MenuItems
          transition
          anchor={{ to: 'bottom', gap: 8 }}
          className="lg-float z-50 max-h-80 w-56 origin-top overflow-y-auto rounded-2xl p-1.5 transition duration-200 ease-[cubic-bezier(0.32,0.72,0,1)] focus:outline-none data-[closed]:scale-95 data-[closed]:opacity-0"
        >
          {periods.map(item => (
            <MenuItem key={item}>
              <button
                type="button"
                onClick={() => onPick(item)}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13.5px] text-zinc-900 transition-colors duration-100 data-[focus]:bg-zinc-900/[0.05]"
              >
                <span className="flex w-4 justify-center text-zinc-900" aria-hidden>{item === period && <Check className="h-3.5 w-3.5" strokeWidth={2.75} />}</span>
                <span className={cx('flex-1', item === period && 'font-semibold')}>{formatPeriod(item)}</span>
                {(openByPeriod[item] || 0) > 0 && <Count value={openByPeriod[item]} tone="attention" />}
              </button>
            </MenuItem>
          ))}
        </MenuItems>
      </Menu>
      <IconButton label="Mês seguinte" className="h-10 w-10 md:h-8 md:w-8" disabled={!newer} onClick={() => newer && onPick(newer)}>
        <ChevronRight className="h-4 w-4" aria-hidden />
      </IconButton>
    </div>
  );
}

export function Segmented<Key extends string>({ tabs, tab, openCount, onChange }: {
  tabs: { key: Key; label: string }[];
  tab: Key;
  /** What is left to do, shown on the first tab. */
  openCount: number;
  onChange: (tab: Key) => void;
}) {
  return (
    <nav className="lg-pill hidden max-w-full overflow-x-auto rounded-full p-1 [scrollbar-width:none] md:flex" aria-label="Secções da contabilidade">
      {tabs.map((item, index) => {
        const active = tab === item.key;
        return (
          <button
            key={item.key}
            type="button"
            onClick={() => onChange(item.key)}
            aria-current={active ? 'page' : undefined}
            className={cx(
              'relative inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-4 text-[13.5px] font-medium tracking-[-0.005em] outline-none transition-colors duration-150 focus-visible:ring-[3px] focus-visible:ring-zinc-900/15',
              active ? 'text-zinc-950' : 'text-zinc-500 hover:text-zinc-800',
            )}
          >
            {active && (
              <motion.span
                layoutId="ledger-tab"
                className="lg-thumb absolute inset-0 rounded-full"
                transition={SPRING}
              />
            )}
            <span className="relative">{item.label}</span>
            {index === 0 && openCount > 0 && (
              <motion.span key={openCount} className="relative" initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 28 }}>
                <Count value={openCount} tone="attention" />
              </motion.span>
            )}
          </button>
        );
      })}
    </nav>
  );
}

/** In the order of the tabs: what is left to do, the bank, the documents, closing. */
const TAB_ICONS: LucideIcon[] = [CircleAlert, List, Folder, LockKeyhole];

/** On the phone the four sections stay at the bottom, all visible, under the thumb. */
export function BottomTabs<Key extends string>({ tabs, tab, openCount, onChange }: {
  tabs: { key: Key; label: string }[];
  tab: Key;
  openCount: number;
  onChange: (tab: Key) => void;
}) {
  return (
    <nav className="lg-tabbar fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 md:hidden" aria-label="Secções da contabilidade">
      {tabs.map((item, index) => {
        const Icon = TAB_ICONS[index] || List;
        const active = tab === item.key;
        return (
          <button
            key={item.key}
            type="button"
            onClick={() => onChange(item.key)}
            aria-current={active ? 'page' : undefined}
            className={cx('flex h-[60px] min-w-0 flex-col items-center justify-center gap-1 text-[12px] outline-none focus-visible:bg-zinc-900/[0.06]', active ? 'font-semibold text-zinc-950' : 'font-medium text-zinc-500')}
          >
            <span className="relative">
              <Icon className="h-[22px] w-[22px]" strokeWidth={active ? 2.25 : 1.75} aria-hidden />
              {index === 0 && openCount > 0 && (
                <span className="absolute -right-3.5 -top-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-orange-600 px-1 text-[11px] font-semibold tabular-nums text-white">{openCount}</span>
              )}
            </span>
            <span className="max-w-full truncate px-0.5">{item.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
