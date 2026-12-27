"use client";

import { useCallback, useEffect, useState } from 'react';

import type { SeriesPanelData } from '../../../lib/factpt/by-hand';
import type { SeriesAction } from '../../../lib/factpt/series-store';
import { supabaseBrowser } from '../../../lib/supabase-browser';
import FactptByHandList from './FactptByHandList';
import FactptSeriesPanel from './FactptSeriesPanel';

type Action = SeriesAction | { action: 'by_hand'; id: string; number: string };

async function request(action?: Action): Promise<SeriesPanelData> {
    const session = (await supabaseBrowser?.auth.getSession())?.data.session;
    if (!session) throw new Error('A sessão de administrador expirou.');
    const response = await fetch('/api/admin/factpt/series', {
        method: action ? 'POST' : 'GET',
        headers: {
            Authorization: `Bearer ${session.access_token}`,
            ...(action ? { 'Content-Type': 'application/json' } : {}),
        },
        body: action ? JSON.stringify(action) : undefined,
        cache: 'no-store',
    });
    const body = await response.json().catch(() => null);
    if (!response.ok || !body) throw new Error(body?.error || 'Não foi possível ver o estado das séries.');
    return body;
}

/** `refreshKey` changes whenever the page around it reloads its own data. */
export default function FactptSeriesSection({ refreshKey, onChanged }: { refreshKey: string | null; onChanged: () => void }) {
    const [overview, setOverview] = useState<SeriesPanelData | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [rowError, setRowError] = useState<{ id: string; message: string } | null>(null);
    const [busy, setBusy] = useState(false);

    const load = useCallback(async () => {
        try {
            setOverview(await request());
            setError(null);
        } catch (loadError) {
            setError(loadError instanceof Error ? loadError.message : 'Não foi possível ver o estado das séries.');
        }
    }, []);

    useEffect(() => { void load(); }, [load, refreshKey]);

    const moving = overview?.series.some((item) =>
        item.state === 'checking' || (item.state === 'first' && item.waiting.count > 0));
    useEffect(() => {
        if (!moving) return;
        const timer = window.setInterval(() => void load(), 20_000);
        return () => window.clearInterval(timer);
    }, [load, moving]);

    const act = async (action: Action) => {
        setBusy(true);
        setError(null);
        setRowError(null);
        try {
            setOverview(await request(action));
            onChanged();
        } catch (actionError) {
            const message = actionError instanceof Error ? actionError.message : 'Não foi possível guardar a alteração.';
            if (action.action === 'by_hand') setRowError({ id: action.id, message });
            else setError(message);
        } finally {
            setBusy(false);
        }
    };

    if (!overview) {
        return error
            ? <p className="rounded-xl border border-rose-200 bg-rose-50/70 px-4 py-3 text-[14px] font-medium text-rose-700" role="alert">{error}</p>
            : null;
    }
    // Before the migration there is nothing to show.
    if (!overview.available || overview.series.length === 0) return null;
    return (
        <>
            <FactptSeriesPanel overview={overview} busy={busy} error={error} onAction={(action) => void act(action)} />
            <FactptByHandList
                payments={overview.byHand}
                busy={busy}
                error={rowError}
                onRegister={(id, number) => void act({ action: 'by_hand', id, number })}
            />
        </>
    );
}
