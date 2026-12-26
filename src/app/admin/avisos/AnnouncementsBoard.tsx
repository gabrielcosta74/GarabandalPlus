"use client";

import { useCallback, useEffect, useState } from 'react';
import { Copy, Loader2, Pencil, Plus, Smartphone, Square, Trash2 } from 'lucide-react';
import { Toaster, toast } from 'sonner';
import { getBrowserAccessToken } from '../../../lib/supabase-browser';
import {
    ANNOUNCEMENT_AUDIENCES, ANNOUNCEMENT_KINDS, announcementInput, announcementState,
    type AnnouncementInput, type AnnouncementKind, type AnnouncementPilgrimage, type AnnouncementProduct, type AnnouncementRow, type AnnouncementState,
} from '../../../lib/app-announcements';
import AnnouncementEditor from './AnnouncementEditor';

type Data = { setupRequired: boolean; announcements: AnnouncementRow[]; pilgrimages: AnnouncementPilgrimage[]; products: AnnouncementProduct[] };
type Editing = { id: string | null; state: AnnouncementState; data: AnnouncementInput };

const STATES: Record<AnnouncementState, { label: string; className: string }> = {
    live: { label: 'No ar', className: 'bg-emerald-50 text-emerald-800' },
    scheduled: { label: 'Agendado', className: 'bg-sky-50 text-sky-800' },
    draft: { label: 'Rascunho', className: 'bg-slate-100 text-slate-700' },
    stopped: { label: 'Parado', className: 'bg-amber-50 text-amber-800' },
    ended: { label: 'Terminado', className: 'bg-slate-100 text-slate-500' },
};
const ORDER: AnnouncementState[] = ['live', 'scheduled', 'draft', 'stopped', 'ended'];

const day = (iso: string) => new Intl.DateTimeFormat('pt-PT', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(iso));
const empty = { title: '', message: '', button: '' };

/** Catorze dias, até ao fim do último: só um terço de quem usa a app a abre em cada semana. */
function newAnnouncement(kind: AnnouncementKind): AnnouncementInput {
    const end = new Date(Date.now() + 14 * 86_400_000);
    end.setHours(23, 59, 0, 0);
    return {
        kind, theme: 'dark', important: false, repeatMode: 'once',
        texts: { pt: { ...empty, button: kind === 'message' ? 'Está bem' : '' }, en: { ...empty }, es: { ...empty } },
        photos: [], signature: true, buttonAction: kind === 'special' ? 'app' : 'close', buttonTarget: '',
        pilgrimageSlug: '', productId: '', previousPrice: null,
        audience: 'all', platforms: ['ios', 'android'], languages: ['pt', 'en', 'es'], minVersion: '',
        startsAt: new Date().toISOString(), endsAt: end.toISOString(),
    };
}

export async function announcementApi(body?: object) {
    const token = await getBrowserAccessToken();
    const response = await fetch('/api/admin/announcements', {
        method: body ? 'POST' : 'GET',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || 'Não foi possível concluir o pedido.');
    return result;
}

export default function AnnouncementsBoard() {
    const [data, setData] = useState<Data | null>(null);
    const [failed, setFailed] = useState(false);
    const [editing, setEditing] = useState<Editing | null>(null);
    const [choosing, setChoosing] = useState(false);
    const [busy, setBusy] = useState<string | null>(null);

    const load = useCallback(async () => {
        setFailed(false);
        try { setData(await announcementApi()); } catch (error) {
            setFailed(true);
            toast.error(error instanceof Error ? error.message : 'Não foi possível carregar os avisos.');
        }
    }, []);
    useEffect(() => { void load(); }, [load]);

    const act = async (id: string, action: 'stop' | 'delete' | 'test', done: string) => {
        setBusy(id);
        try {
            await announcementApi({ action, id });
            toast.success(done);
            await load();
        } catch (error) {
            toast.error(error instanceof Error ? error.message : 'Não foi possível concluir o pedido.');
        } finally { setBusy(null); }
    };

    const nameOf = (row: AnnouncementRow) => row.texts.pt?.title
        || data?.pilgrimages.find((item) => item.slug === row.pilgrimage_slug)?.title
        || data?.products.find((item) => item.id === row.product_id)?.name
        || row.texts.pt?.message?.slice(0, 80) || 'Só fotografia';

    if (editing && data) return (
        <>
            <Toaster richColors position="top-right" />
            <AnnouncementEditor
                initial={editing.data}
                id={editing.id}
                state={editing.state}
                pilgrimages={data.pilgrimages}
                products={data.products}
                onClose={() => setEditing(null)}
                onSaved={(id, published) => {
                    void load();
                    if (published) setEditing(null);
                    else setEditing((current) => current && { ...current, id });
                }}
            />
        </>
    );

    const rows = [...(data?.announcements ?? [])].map((row) => ({ row, state: announcementState(row) }))
        .sort((a, b) => ORDER.indexOf(a.state) - ORDER.indexOf(b.state) || Date.parse(b.row.starts_at) - Date.parse(a.row.starts_at));

    return (
        <div className="space-y-6">
            <Toaster richColors position="top-right" />
            <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-2xl font-semibold tracking-tight text-slate-900">Avisos</h2>
                <button type="button" onClick={() => setChoosing((value) => !value)} aria-expanded={choosing} disabled={!data || data.setupRequired}
                    className="inline-flex h-11 items-center gap-2 rounded-xl bg-slate-900 px-4 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50">
                    <Plus className="h-4 w-4" /> Novo aviso
                </button>
            </div>

            {choosing ? (
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                    {ANNOUNCEMENT_KINDS.map((kind) => (
                        <button key={kind.value} type="button" onClick={() => { setChoosing(false); setEditing({ id: null, state: 'draft', data: newAnnouncement(kind.value) }); }}
                            className="rounded-2xl border border-slate-200 bg-white p-5 text-left hover:border-slate-400">
                            <span className="block text-base font-semibold text-slate-900">{kind.label}</span>
                            <span className="mt-1 block text-sm leading-6 text-slate-600">{kind.hint}</span>
                        </button>
                    ))}
                </div>
            ) : null}

            {data?.setupRequired ? <p role="alert" className="rounded-2xl bg-amber-50 p-5 text-sm leading-6 text-amber-900">Falta criar as tabelas dos avisos na base de dados.</p> : null}
            {!data && !failed ? <p className="flex items-center gap-2 text-sm text-slate-600"><Loader2 className="h-4 w-4 animate-spin" /> A carregar…</p> : null}
            {failed ? <button type="button" onClick={() => void load()} className="h-11 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800">Tentar de novo</button> : null}
            {data && !data.setupRequired && rows.length === 0 && !choosing ? <p className="rounded-2xl bg-white p-8 text-center text-sm text-slate-600">Ainda não há avisos.</p> : null}

            {rows.length ? (
                <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white">
                    {rows.map(({ row, state }) => (
                        <li key={row.id} className="flex flex-col gap-4 p-5 lg:flex-row lg:items-center">
                            <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                    <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${STATES[state].className}`}>{STATES[state].label}</span>
                                    <span className="text-sm text-slate-600">{ANNOUNCEMENT_KINDS.find((kind) => kind.value === row.kind)?.label}{row.important ? ' · Importante' : ''}</span>
                                </div>
                                <p className="mt-2 truncate text-base font-semibold text-slate-900">{nameOf(row)}</p>
                                <p className="mt-0.5 text-sm text-slate-600">{ANNOUNCEMENT_AUDIENCES.find((audience) => audience.value === row.audience)?.label} · {day(row.starts_at)} a {day(row.ends_at)}</p>
                            </div>
                            {state === 'draft' ? null : (
                                <dl className="flex gap-6 text-sm">
                                    {([['Viram', row.seen], ['Tocaram', row.tapped], ['Fecharam', row.closed]] as const).map(([label, value]) => (
                                        <div key={label}><dt className="text-slate-600">{label}</dt><dd className="text-lg font-semibold tabular-nums text-slate-900">{value}</dd></div>
                                    ))}
                                </dl>
                            )}
                            <div className="flex flex-wrap gap-1">
                                <Action label="Editar" icon={Pencil} onClick={() => setEditing({ id: row.id, state, data: announcementInput(row) })} />
                                <Action label="Duplicar" icon={Copy} onClick={() => {
                                    const copy = announcementInput(row);
                                    const fresh = newAnnouncement(copy.kind);
                                    setEditing({ id: null, state: 'draft', data: { ...copy, startsAt: fresh.startsAt, endsAt: fresh.endsAt } });
                                }} />
                                <Action label="Testar no meu telemóvel" icon={Smartphone} disabled={busy === row.id} onClick={() => void act(row.id, 'test', 'Abra a app com esta conta nos próximos 30 minutos.')} />
                                {state === 'live' || state === 'scheduled' ? <Action label="Parar" icon={Square} disabled={busy === row.id} onClick={() => void act(row.id, 'stop', 'O aviso parou.')} /> : null}
                                {state === 'draft' ? <Action label="Apagar" icon={Trash2} disabled={busy === row.id} onClick={() => { if (window.confirm('Apagar este rascunho? Não dá para recuperar.')) void act(row.id, 'delete', 'Rascunho apagado.'); }} /> : null}
                            </div>
                        </li>
                    ))}
                </ul>
            ) : null}
        </div>
    );
}

function Action({ disabled, icon: Icon, label, onClick }: { disabled?: boolean; icon: typeof Copy; label: string; onClick: () => void }) {
    return (
        <button type="button" aria-label={label} title={label} disabled={disabled} onClick={onClick}
            className="grid h-11 w-11 place-items-center rounded-xl text-slate-600 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-40">
            <Icon className="h-[18px] w-[18px]" />
        </button>
    );
}
