"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { adminFetch } from "../../../../lib/admin-fetch";
import { supabaseBrowser } from "../../../../lib/supabase-browser";
import { changedParts, type Draft } from "./draft";
import { loadSite, saveSite } from "./save";

type State = { base: Draft; draft: Draft };
/** Edits not saved yet survive a visit to another page of the admin area. */
const kept = new Map<string, State>();

export function useSite(id: string, active: boolean) {
  const [state, setState] = useState<State | null>(() => kept.get(id) || null);
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saves, setSaves] = useState(0);
  const latest = useRef(state);
  latest.current = state;

  const loaded = !!state;
  const load = useCallback(async () => {
    setFailed(false);
    try {
      const base = await loadSite(supabaseBrowser, id);
      setState((now) => now || { base, draft: base });
    } catch {
      setFailed(true);
    }
  }, [id]);
  useEffect(() => {
    if (active && !loaded) void load();
  }, [active, loaded, load]);

  const changed = useMemo(
    () => (state ? changedParts(state.base, state.draft) : []),
    [state],
  );
  const dirty = changed.length > 0;
  useEffect(() => {
    if (dirty && state) kept.set(id, state);
    else kept.delete(id);
  }, [dirty, state, id]);
  useEffect(() => {
    if (!dirty) return;
    const stay = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", stay);
    return () => window.removeEventListener("beforeunload", stay);
  }, [dirty]);

  const change = useCallback(
    (edit: (draft: Draft) => Draft) =>
      setState((now) => now && { ...now, draft: edit(now.draft) }),
    [],
  );
  const discard = useCallback(() => {
    kept.delete(id);
    setState((now) => now && { ...now, draft: now.base });
  }, [id]);

  const save = async () => {
    const now = latest.current;
    if (!now || saving) return;
    setSaving(true);
    try {
      await saveSite(
        supabaseBrowser,
        id,
        now.base,
        now.draft,
        // Whatever was typed while saving stays as a new change.
        (piece) =>
          setState((s) => s && { ...s, base: { ...s.base, ...piece } }),
        () =>
          adminFetch(`/api/admin/pilgrimages/${id}/vacancies`, {
            method: "POST",
          }),
      );
    } finally {
      setSaving(false);
      setSaves((n) => n + 1);
    }
  };
  return {
    base: state?.base,
    draft: state?.draft,
    failed,
    load,
    saving,
    saves,
    changed,
    dirty,
    change,
    discard,
    save,
  };
}
export type Site = ReturnType<typeof useSite>;
