"use client";

import { useCallback, useEffect, useMemo, useState } from 'react';
import AdminLayout from '../../../components/admin/AdminLayout';
import { supabaseBrowser } from '../../../lib/supabase-browser';
import { AlertTriangle, BadgeCheck, CalendarPlus, Pencil, RefreshCw, RotateCcw, Trash2, Users, XCircle } from 'lucide-react';

type Audience = 'br' | 'pt';

type Room = {
    id: string;
    kind: 'session' | 'challenge';
    title: string;
    practice: string;
    starts_at: string;
    days: number | null;
    series: 'terco' | 'novena' | 'evento';
    audience: Audience;
    cancelled_at: string | null;
    going: number;
    prayed: number;
};

type Data = {
    bot: { user_id: string; display_name: string; created_at: string } | null;
    rooms: Room[];
    plan: Record<Audience, { slug: string; start_date: string; title: string }[]>;
    subscribers: Record<'terco' | 'novena', Record<Audience, number>>;
    intentions: { weekday: number; intention: string }[];
    feasts: { id: string; month: number; day: number; audience: Audience | null; title: string }[];
    prayers: { id: string; title: string }[];
    novenas: { id: string; title: string }[];
};

type Practice = 'rosary' | 'custom' | 'gospel' | 'novena';
const PRACTICES: { value: Practice; label: string; title: string }[] = [
    { value: 'rosary', label: 'Terço', title: 'Terço pela paz' },
    { value: 'custom', label: 'Oração da lista', title: '' },
    { value: 'gospel', label: 'Evangelho do dia', title: 'Evangelho do dia, juntos' },
    { value: 'novena', label: 'Novena (9 dias)', title: '' },
];
const WEEKDAYS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

const AUDIENCES: { value: Audience; label: string; zone: string }[] = [
    { value: 'br', label: 'Brasil', zone: 'America/Sao_Paulo' },
    { value: 'pt', label: 'Portugal', zone: 'Europe/Lisbon' },
];

const dayLabel = (iso: string, zone: string) =>
    new Intl.DateTimeFormat('pt-PT', { timeZone: zone, weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(iso));
const timeLabel = (iso: string, zone: string) =>
    new Intl.DateTimeFormat('pt-PT', { timeZone: zone, hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
const dateLabel = (date: string) =>
    new Intl.DateTimeFormat('pt-PT', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${date}T12:00:00Z`));

/** O dia de uma novena em curso (1 a 9), pelo dia de hoje. */
const novenaDay = (room: Room) => {
    if (room.kind !== 'challenge') return null;
    const day = Math.floor((Date.now() - Date.parse(room.starts_at)) / 86_400_000) + 1;
    return Math.min(Math.max(day, 1), room.days ?? 9);
};

/**
 * Salas do Apostolado (app: docs/PLANO_SALAS_APOSTOLADO.md): o terço todos os dias e
 * a novena da época, criados sozinhos pela conta "Apostolado de Garabandal". Aqui
 * vê-se o que vem, muda-se um nome, cancela-se um dia ou acrescenta-se uma sala especial.
 */
export default function AdminSalasPage() {
    const [data, setData] = useState<Data | null>(null);
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState<string | null>(null);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);
    const [notice, setNotice] = useState<string | null>(null);
    const [linkId, setLinkId] = useState('');
    const [form, setForm] = useState({ audience: 'both' as Audience | 'both', date: '', novenaId: '', practice: 'rosary' as Practice, prayerId: '', time: '21:00', title: 'Terço pela paz' });
    const [intentions, setIntentions] = useState<Record<number, string>>({});
    const [feast, setFeast] = useState({ audience: 'both' as Audience | 'both', day: '', month: '1', title: '' });

    const getToken = async () => {
        if (!supabaseBrowser) return null;
        const { data: session } = await supabaseBrowser.auth.getSession();
        return session.session?.access_token ?? null;
    };

    const load = useCallback(async () => {
        setLoading(true);
        setErrorMsg(null);
        try {
            const token = await getToken();
            const res = await fetch('/api/admin/apostolado-rooms', { headers: token ? { Authorization: `Bearer ${token}` } : {} });
            const json = await res.json();
            if (!res.ok) throw new Error(json?.error || 'Não foi possível carregar as salas.');
            setData(json);
            setIntentions(Object.fromEntries((json.intentions || []).map((item: { weekday: number; intention: string }) => [item.weekday, item.intention])));
        } catch (error: unknown) {
            setErrorMsg(error instanceof Error ? error.message : 'Erro inesperado.');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        load();
    }, [load]);

    const act = async (key: string, payload: Record<string, unknown>, done?: (json: Record<string, unknown>) => string) => {
        setBusy(key);
        setErrorMsg(null);
        setNotice(null);
        try {
            const token = await getToken();
            const res = await fetch('/api/admin/apostolado-rooms', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
                body: JSON.stringify(payload),
            });
            const json = await res.json();
            if (!res.ok) throw new Error(json?.error || 'Não foi possível guardar.');
            if (done) setNotice(done(json));
            await load();
        } catch (error: unknown) {
            setErrorMsg(error instanceof Error ? error.message : 'Erro inesperado.');
        } finally {
            setBusy(null);
        }
    };

    const rename = (room: Room) => {
        const title = prompt('Novo nome da sala (aparece na app):', room.title);
        if (title === null || title.trim() === room.title) return;
        void act(`rename-${room.id}`, { action: 'rename', id: room.id, title }, () => 'Nome mudado.');
    };
    const toggle = (room: Room) => {
        const cancel = !room.cancelled_at;
        if (cancel && !confirm(`Cancelar "${room.title}" de ${dayLabel(room.starts_at, room.audience === 'br' ? 'America/Sao_Paulo' : 'Europe/Lisbon')}? Deixa de aparecer na app.`)) return;
        void act(`toggle-${room.id}`, { action: cancel ? 'cancel' : 'restore', id: room.id }, () => (cancel ? 'Sala cancelada.' : 'Sala reposta.'));
    };

    const byAudience = useMemo(() => {
        const groups: Record<Audience, Room[]> = { br: [], pt: [] };
        for (const room of data?.rooms || []) groups[room.audience]?.push(room);
        return groups;
    }, [data]);

    return (
        <AdminLayout>
            <div className="space-y-6 pb-20">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div>
                        <h1 className="text-2xl font-bold text-slate-900">Salas de oração</h1>
                        <p className="text-slate-500">O terço todos os dias e a novena da época, abertos a todos na app. Criam-se sozinhos todas as noites.</p>
                    </div>
                    <button
                        disabled={busy !== null || !data?.bot}
                        onClick={() => act('ensure', { action: 'ensure' }, (json) => `${json.created ?? 0} salas criadas.`)}
                        className="inline-flex items-center gap-2 bg-white border border-slate-200 text-slate-700 px-4 py-2.5 rounded-xl font-semibold hover:bg-slate-50 disabled:opacity-50"
                    >
                        <RefreshCw className="w-4 h-4" /> Criar salas em falta
                    </button>
                </div>

                {errorMsg ? (
                    <div className="flex items-start gap-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl px-4 py-3">
                        <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
                        <p className="text-sm">{errorMsg}</p>
                    </div>
                ) : null}
                {notice ? <div className="bg-blue-50 border border-blue-200 text-blue-800 rounded-xl px-4 py-3 text-sm">{notice}</div> : null}

                {loading && !data ? (
                    <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center text-slate-500 flex flex-col items-center shadow-sm">
                        <div className="w-8 h-8 border-4 border-slate-200 border-t-slate-900 rounded-full animate-spin mb-4" />
                        <p>A carregar salas...</p>
                    </div>
                ) : data && !data.bot ? (
                    <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4">
                        <div>
                            <h2 className="text-lg font-bold text-slate-900">Ligar a conta do Apostolado</h2>
                            <p className="text-sm text-slate-500 mt-1">
                                Cria a conta automática &quot;Apostolado de Garabandal&quot; (sem palavra-passe, não entra na app, não se pode adicionar como amiga) e as salas dos próximos 8 dias.
                            </p>
                        </div>
                        <button
                            disabled={busy !== null}
                            onClick={() => {
                                if (!confirm('Criar a conta do Apostolado e as salas dos próximos dias?')) return;
                                void act('create_bot', { action: 'create_bot' }, (json) => `Conta criada. ${json.created ?? 0} salas criadas.`);
                            }}
                            className="inline-flex items-center gap-2 bg-blue-600 text-white px-4 py-2.5 rounded-xl font-semibold hover:bg-blue-700 disabled:opacity-50"
                        >
                            <BadgeCheck className="w-4 h-4" /> Criar a conta e ligar
                        </button>
                        <details className="text-sm text-slate-600">
                            <summary className="cursor-pointer">Já criei a conta no painel do Supabase</summary>
                            <div className="flex flex-wrap gap-2 mt-3">
                                <input
                                    value={linkId}
                                    onChange={(event) => setLinkId(event.target.value.trim())}
                                    placeholder="ID do utilizador (uuid)"
                                    className="flex-1 min-w-64 border border-slate-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900/10"
                                />
                                <button
                                    disabled={busy !== null || !linkId}
                                    onClick={() => act('link_bot', { action: 'link_bot', userId: linkId }, (json) => `Ligado. ${json.created ?? 0} salas criadas.`)}
                                    className="bg-slate-900 text-white px-4 py-2.5 rounded-xl font-semibold disabled:opacity-50"
                                >
                                    Ligar
                                </button>
                            </div>
                        </details>
                    </div>
                ) : data ? (
                    <>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                            <Stat label="Conta" value={data.bot?.display_name ?? '—'} />
                            <Stat label="Terço todos os dias" value={`${data.subscribers.terco.br} BR · ${data.subscribers.terco.pt} PT`} />
                            <Stat label="Novenas todos os dias" value={`${data.subscribers.novena.br} BR · ${data.subscribers.novena.pt} PT`} />
                            <Stat label="Salas nos próximos dias" value={String(data.rooms.filter((room) => !room.cancelled_at).length)} />
                        </div>

                        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                            {AUDIENCES.map((audience) => (
                                <section key={audience.value} className="bg-white border border-slate-200 rounded-2xl shadow-sm">
                                    <header className="px-5 py-4 border-b border-slate-100 flex items-baseline justify-between">
                                        <h2 className="text-lg font-bold text-slate-900">{audience.label}</h2>
                                        <span className="text-xs text-slate-400">Horas de {audience.value === 'br' ? 'Brasília' : 'Lisboa'}</span>
                                    </header>
                                    {byAudience[audience.value].length === 0 ? (
                                        <p className="px-5 py-8 text-sm text-slate-500 text-center">Sem salas. Carregue em &quot;Criar salas em falta&quot;.</p>
                                    ) : (
                                        <ul className="divide-y divide-slate-100">
                                            {byAudience[audience.value].map((room) => {
                                                const day = novenaDay(room);
                                                return (
                                                    <li key={room.id} className={`px-5 py-3 flex items-center gap-4 ${room.cancelled_at ? 'opacity-50' : ''}`}>
                                                        <div className="w-24 shrink-0">
                                                            <p className="text-sm font-semibold text-slate-900 tabular-nums">{timeLabel(room.starts_at, audience.zone)}</p>
                                                            <p className="text-xs text-slate-500">{dayLabel(room.starts_at, audience.zone)}</p>
                                                        </div>
                                                        <div className="flex-1 min-w-0">
                                                            <p className="text-sm font-medium text-slate-900 truncate">{room.title}</p>
                                                            <p className="text-xs text-slate-500">
                                                                {room.kind === 'challenge' ? `Novena · dia ${day} de ${room.days ?? 9}` : room.series === 'evento' ? 'Evento' : 'Terço'}
                                                                {' · '}
                                                                <Users className="inline w-3 h-3 -mt-0.5" /> {room.going} vão · {room.prayed} rezaram
                                                                {room.cancelled_at ? ' · cancelada' : ''}
                                                            </p>
                                                        </div>
                                                        <div className="flex gap-1 shrink-0">
                                                            <button
                                                                aria-label="Mudar o nome"
                                                                disabled={busy !== null}
                                                                onClick={() => rename(room)}
                                                                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 disabled:opacity-50"
                                                            >
                                                                <Pencil className="w-4 h-4" />
                                                            </button>
                                                            <button
                                                                aria-label={room.cancelled_at ? 'Repor' : 'Cancelar'}
                                                                disabled={busy !== null}
                                                                onClick={() => toggle(room)}
                                                                className={`p-2 rounded-lg disabled:opacity-50 ${room.cancelled_at ? 'text-slate-500 hover:bg-slate-100' : 'text-rose-600 hover:bg-rose-50'}`}
                                                            >
                                                                {room.cancelled_at ? <RotateCcw className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
                                                            </button>
                                                        </div>
                                                    </li>
                                                );
                                            })}
                                        </ul>
                                    )}
                                </section>
                            ))}
                        </div>

                        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                            <section className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4">
                                <div>
                                    <h2 className="text-lg font-bold text-slate-900">Novo evento</h2>
                                    <p className="text-sm text-slate-500">Para toda a gente rezar junto: aparece na app no dia e na semana do Apostolado. A hora é a de cada país.</p>
                                </div>
                                <div className="grid grid-cols-2 gap-3">
                                    <select
                                        value={form.practice}
                                        onChange={(event) => {
                                            const practice = event.target.value as Practice;
                                            const preset = PRACTICES.find((item) => item.value === practice)?.title ?? '';
                                            setForm((current) => ({ ...current, practice, title: preset || current.title }));
                                        }}
                                        className="col-span-2 border border-slate-200 rounded-xl px-4 py-2.5 text-sm bg-white"
                                    >
                                        {PRACTICES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
                                    </select>
                                    {form.practice === 'custom' ? (
                                        <select
                                            value={form.prayerId}
                                            onChange={(event) => {
                                                const prayer = data.prayers.find((item) => item.id === event.target.value);
                                                setForm((current) => ({ ...current, prayerId: event.target.value, title: prayer ? prayer.title.slice(0, 80) : current.title }));
                                            }}
                                            className="col-span-2 border border-slate-200 rounded-xl px-4 py-2.5 text-sm bg-white"
                                        >
                                            <option value="">Escolha a oração…</option>
                                            {data.prayers.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
                                        </select>
                                    ) : null}
                                    {form.practice === 'novena' ? (
                                        <select
                                            value={form.novenaId}
                                            onChange={(event) => {
                                                const novena = data.novenas.find((item) => item.id === event.target.value);
                                                setForm((current) => ({ ...current, novenaId: event.target.value, title: novena ? novena.title.slice(0, 80) : current.title }));
                                            }}
                                            className="col-span-2 border border-slate-200 rounded-xl px-4 py-2.5 text-sm bg-white"
                                        >
                                            <option value="">Escolha a novena…</option>
                                            {data.novenas.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
                                        </select>
                                    ) : null}
                                    <input
                                        type="date"
                                        value={form.date}
                                        onChange={(event) => setForm((current) => ({ ...current, date: event.target.value }))}
                                        className="border border-slate-200 rounded-xl px-4 py-2.5 text-sm"
                                    />
                                    <input
                                        type="time"
                                        value={form.time}
                                        onChange={(event) => setForm((current) => ({ ...current, time: event.target.value }))}
                                        className="border border-slate-200 rounded-xl px-4 py-2.5 text-sm"
                                    />
                                    <select
                                        value={form.audience}
                                        onChange={(event) => setForm((current) => ({ ...current, audience: event.target.value as Audience | 'both' }))}
                                        className="border border-slate-200 rounded-xl px-4 py-2.5 text-sm bg-white"
                                    >
                                        <option value="both">Brasil e Portugal</option>
                                        <option value="br">Só Brasil</option>
                                        <option value="pt">Só Portugal</option>
                                    </select>
                                    <input
                                        value={form.title}
                                        maxLength={80}
                                        onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))}
                                        placeholder="Nome (ex.: Terço pela paz)"
                                        className="border border-slate-200 rounded-xl px-4 py-2.5 text-sm"
                                    />
                                </div>
                                <button
                                    disabled={busy !== null || !form.date || !form.time || form.title.trim().length < 3
                                        || (form.practice === 'custom' && !form.prayerId) || (form.practice === 'novena' && !form.novenaId)}
                                    onClick={() => act('add', { action: 'add', ...form }, () => 'Evento criado.')}
                                    className="inline-flex items-center gap-2 bg-blue-600 text-white px-4 py-2.5 rounded-xl font-semibold hover:bg-blue-700 disabled:opacity-50"
                                >
                                    <CalendarPlus className="w-4 h-4" /> Criar evento
                                </button>
                            </section>

                            <section className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4">
                                <div>
                                    <h2 className="text-lg font-bold text-slate-900">Próximas novenas</h2>
                                    <p className="text-sm text-slate-500">Escolhidas sozinhas pelo calendário (as da Páscoa mudam de ano para ano).</p>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    {AUDIENCES.map((audience) => (
                                        <div key={audience.value}>
                                            <p className="text-xs font-semibold uppercase tracking-wide text-slate-400 mb-2">{audience.label}</p>
                                            <ul className="space-y-1.5">
                                                {(data.plan[audience.value] || []).map((item) => (
                                                    <li key={`${item.slug}-${item.start_date}`} className="text-sm">
                                                        <span className="text-slate-500 tabular-nums">{dateLabel(item.start_date)}</span>
                                                        <span className="text-slate-900"> · {item.title}</span>
                                                    </li>
                                                ))}
                                            </ul>
                                        </div>
                                    ))}
                                </div>
                            </section>
                        </div>
                        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                            <section className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4">
                                <div>
                                    <h2 className="text-lg font-bold text-slate-900">A intenção de cada dia</h2>
                                    <p className="text-sm text-slate-500">O terço de cada dia reza-se por esta intenção, com o nome da época (ex.: &quot;Terço do Advento, pelas famílias&quot;).</p>
                                </div>
                                <ul className="space-y-2">
                                    {WEEKDAYS.map((label, weekday) => {
                                        const saved = data.intentions.find((item) => item.weekday === weekday)?.intention ?? '';
                                        const value = intentions[weekday] ?? saved;
                                        return (
                                            <li key={label} className="flex items-center gap-3">
                                                <span className="w-20 text-sm font-medium text-slate-700">{label}</span>
                                                <input
                                                    value={value}
                                                    maxLength={60}
                                                    onChange={(event) => setIntentions((current) => ({ ...current, [weekday]: event.target.value }))}
                                                    className="flex-1 border border-slate-200 rounded-xl px-3 py-2 text-sm"
                                                />
                                                <button
                                                    disabled={busy !== null || value.trim() === saved || value.trim().length < 3}
                                                    onClick={() => act(`intention-${weekday}`, { action: 'save_intention', intention: value, weekday }, () => `${label} guardada.`)}
                                                    className="text-sm font-semibold text-blue-600 disabled:text-slate-300"
                                                >
                                                    Guardar
                                                </button>
                                            </li>
                                        );
                                    })}
                                </ul>
                                <button
                                    disabled={busy !== null}
                                    onClick={() => act('retitle', { action: 'retitle' }, (json) => `${json.updated ?? 0} terços com o nome novo.`)}
                                    className="inline-flex items-center gap-2 bg-white border border-slate-200 text-slate-700 px-4 py-2.5 rounded-xl font-semibold hover:bg-slate-50 disabled:opacity-50"
                                >
                                    <RefreshCw className="w-4 h-4" /> Aplicar aos terços já criados
                                </button>
                            </section>

                            <section className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4">
                                <div>
                                    <h2 className="text-lg font-bold text-slate-900">Festas</h2>
                                    <p className="text-sm text-slate-500">Nesses dias o terço tem o nome da festa (o dia 18 já é sempre pela mensagem de Garabandal).</p>
                                </div>
                                <ul className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
                                    {data.feasts.map((item) => (
                                        <li key={item.id} className="flex items-center gap-3 py-2">
                                            <span className="w-16 text-sm text-slate-500 tabular-nums">{item.day} {MONTHS[item.month - 1]}</span>
                                            <span className="flex-1 text-sm text-slate-900">{item.title}</span>
                                            {item.audience ? <span className="text-xs text-slate-400">{item.audience === 'br' ? 'Brasil' : 'Portugal'}</span> : null}
                                            <button
                                                aria-label="Apagar festa"
                                                disabled={busy !== null}
                                                onClick={() => { if (confirm(`Apagar "${item.title}"?`)) void act(`feast-${item.id}`, { action: 'remove_feast', id: item.id }, () => 'Festa apagada.'); }}
                                                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 disabled:opacity-50"
                                            >
                                                <Trash2 className="w-4 h-4" />
                                            </button>
                                        </li>
                                    ))}
                                </ul>
                                <div className="grid grid-cols-4 gap-2">
                                    <input
                                        type="number" min={1} max={31} placeholder="Dia" value={feast.day}
                                        onChange={(event) => setFeast((current) => ({ ...current, day: event.target.value }))}
                                        className="border border-slate-200 rounded-xl px-3 py-2 text-sm"
                                    />
                                    <select
                                        value={feast.month}
                                        onChange={(event) => setFeast((current) => ({ ...current, month: event.target.value }))}
                                        className="border border-slate-200 rounded-xl px-3 py-2 text-sm bg-white"
                                    >
                                        {MONTHS.map((label, index) => <option key={label} value={index + 1}>{label}</option>)}
                                    </select>
                                    <select
                                        value={feast.audience}
                                        onChange={(event) => setFeast((current) => ({ ...current, audience: event.target.value as Audience | 'both' }))}
                                        className="col-span-2 border border-slate-200 rounded-xl px-3 py-2 text-sm bg-white"
                                    >
                                        <option value="both">Brasil e Portugal</option>
                                        <option value="br">Só Brasil</option>
                                        <option value="pt">Só Portugal</option>
                                    </select>
                                    <input
                                        placeholder="Nome (ex.: Terço de Santa Luzia)" maxLength={80} value={feast.title}
                                        onChange={(event) => setFeast((current) => ({ ...current, title: event.target.value }))}
                                        className="col-span-3 border border-slate-200 rounded-xl px-3 py-2 text-sm"
                                    />
                                    <button
                                        disabled={busy !== null || !feast.day || feast.title.trim().length < 3}
                                        onClick={() => act('add_feast', { action: 'add_feast', audience: feast.audience, day: Number(feast.day), month: Number(feast.month), title: feast.title }, () => {
                                            setFeast({ audience: 'both', day: '', month: '1', title: '' });
                                            return 'Festa acrescentada. Carregue em "Aplicar aos terços já criados" se for nos próximos dias.';
                                        })}
                                        className="bg-slate-900 text-white rounded-xl text-sm font-semibold disabled:opacity-50"
                                    >
                                        Acrescentar
                                    </button>
                                </div>
                            </section>
                        </div>
                    </>
                ) : null}
            </div>
        </AdminLayout>
    );
}

function Stat({ label, value }: { label: string; value: string }) {
    return (
        <div className="bg-white border border-slate-200 rounded-2xl px-4 py-3 shadow-sm">
            <p className="text-xs text-slate-500">{label}</p>
            <p className="text-base font-semibold text-slate-900 mt-0.5 truncate">{value}</p>
        </div>
    );
}
