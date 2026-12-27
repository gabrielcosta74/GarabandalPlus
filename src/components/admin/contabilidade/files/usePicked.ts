import { useCallback, useMemo, useRef, useState } from 'react';

/**
 * The files picked in one list. Another list (another folder, a search) starts
 * with nothing picked, so an action never reaches what is not on screen.
 */
export function usePicked(list: string | null, order: string[]) {
  const [state, setState] = useState<{ list: string | null; on: boolean; ids: string[] }>({ list: null, on: false, ids: [] });
  const last = useRef<string | null>(null);
  const mine = state.list === list;
  const ids = useMemo(() => {
    const here = new Set(order);
    return new Set(mine ? state.ids.filter(id => here.has(id)) : []);
  }, [mine, state.ids, order]);
  const picking = mine && (state.on || ids.size > 0);

  const set = useCallback((next: string[], on = true) => setState({ list, on, ids: next }), [list]);
  /** With shift, everything between the last one picked and this one. */
  const toggle = (id: string, range: boolean) => {
    const from = range && last.current ? order.indexOf(last.current) : -1;
    const to = order.indexOf(id);
    last.current = id;
    if (from >= 0 && from !== to) set([...new Set([...ids, ...order.slice(Math.min(from, to), Math.max(from, to) + 1)])]);
    else set(ids.has(id) ? [...ids].filter(item => item !== id) : [...ids, id], state.on && mine);
  };
  return { ids, picking, toggle, start: () => set([]), all: () => set(order), clear: () => set([], false) };
}
