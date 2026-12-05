"use client";

import { useCallback, useEffect, useState } from 'react';
import AdminLayout from '../../../components/admin/AdminLayout';
import { supabaseBrowser } from '../../../lib/supabase-browser';
import { AlertTriangle, BadgeCheck, Ban, Church, Clock, ExternalLink, Send, XCircle } from 'lucide-react';

type Status = 'pending' | 'verified' | 'rejected' | 'revoked';
type Decision = 'verified' | 'rejected' | 'revoked';

type ClergyItem = {
    user_id: string;
    kind: 'priest' | 'deacon';
    title: string;
    public_name: string;
    diocese: string;
    assignment: string | null;
    ordination_year: number | null;
    contact: string;
    status: Status;
    review_note: string | null;
    submitted_at: string;
    reviewed_at: string | null;
    reviewed_by: string | null;
    account_email: string | null;
    account_name: string | null;
    account_created_at: string | null;
    document_url: string | null;
};

type Tab = Status | 'all' | 'declared';

type Declared = {
    user_id: string;
    source: 'vocation' | 'name';
    vocation: 'priest' | 'deacon';
    email: string | null;
    name: string | null;
    created_at: string;
    has_push: boolean;
    invited_at: string | null;
};

type SendOutcome = 'sent' | 'already_sent' | 'quiet_hours' | 'no_devices' | 'no_email' | 'failed' | null;

/** O que saiu depois de decidir ou convidar, numa frase para a equipa. */
const describeSend = (email: SendOutcome, push: SendOutcome) => {
    const parts: string[] = [];
    if (email === 'sent' || email === 'already_sent') parts.push('email enviado');
    else if (email === 'no_email') parts.push('sem email na conta');
    else if (email === 'failed') parts.push('o email falhou');
    if (push === 'sent' || push === 'already_sent') parts.push('push enviado');
    else if (push === 'quiet_hours') parts.push('push sai de manhã (é de noite no fuso dele)');
    else if (push === 'no_devices') parts.push('sem push ligado');
    else if (push === 'failed') parts.push('o push falhou (o cron tenta de novo)');
    return parts.length ? `Aviso: ${parts.join(', ')}.` : null;
};

const TABS: { value: Tab; label: string }[] = [
    { value: 'pending', label: 'Por verificar' },
    { value: 'declared', label: 'Ainda sem pedido' },
    { value: 'verified', label: 'Verificados' },
    { value: 'rejected', label: 'Recusados' },
    { value: 'revoked', label: 'Retirados' },
    { value: 'all', label: 'Todos' },
];

const STATUS_BADGE: Record<Status, { label: string; className: string }> = {
    pending: { label: 'Por verificar', className: 'bg-amber-50 text-amber-700' },
    verified: { label: 'Verificado', className: 'bg-blue-50 text-blue-700' },
    rejected: { label: 'Recusado', className: 'bg-slate-100 text-slate-600' },
    revoked: { label: 'Retirado', className: 'bg-rose-50 text-rose-700' },
};

const formatDate = (value: string | null) => value
    ? new Intl.DateTimeFormat('pt-PT', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(value))
    : '—';

/**
 * Verificação de padres e diáconos (app: docs/PLANO_PADRES.md). Antes de
 * verificar, confirmar na diocese ou por telefone para o contacto indicado.
 * A foto do documento é apagada depois de cada decisão.
 */
export default function AdminPadresPage() {
    const [tab, setTab] = useState<Tab>('pending');
    const [items, setItems] = useState<ClergyItem[]>([]);
    const [declared, setDeclared] = useState<Declared[]>([]);
    const [pending, setPending] = useState(0);
    const [loading, setLoading] = useState(true);
    const [busyId, setBusyId] = useState<string | null>(null);
    const [notes, setNotes] = useState<Record<string, string>>({});
    const [errorMsg, setErrorMsg] = useState<string | null>(null);
    const [infoMsg, setInfoMsg] = useState<string | null>(null);

    const getToken = async () => {
        if (!supabaseBrowser) return null;
        const { data } = await supabaseBrowser.auth.getSession();
        return data.session?.access_token ?? null;
    };

    const load = useCallback(async () => {
        setLoading(true);
        setErrorMsg(null);
        try {
            const token = await getToken();
            const res = await fetch(`/api/admin/clergy?status=${tab}`, {
                headers: token ? { Authorization: `Bearer ${token}` } : {},
            });
            const json = await res.json();
            if (!res.ok) throw new Error(json?.error || 'Não foi possível carregar os pedidos.');
            setItems(json.items || []);
            setDeclared(json.declared || []);
            setPending(json.pending || 0);
        } catch (error: unknown) {
            setErrorMsg(error instanceof Error ? error.message : 'Erro inesperado.');
        } finally {
            setLoading(false);
        }
    }, [tab]);

    useEffect(() => {
        load();
    }, [load]);

    const decide = async (item: ClergyItem, decision: Decision) => {
        const name = `${item.title} ${item.public_name}`;
        const question: Record<Decision, string> = {
            verified: `Verificar ${name}? Confirmou com a diocese ou a paróquia? O selo aparece na Comunidade e o Rezar+ fica incluído.`,
            rejected: `Recusar o pedido de ${name}? O motivo aparece na app.`,
            revoked: `Retirar o selo a ${name}? Deixa de poder pedir de novo pela app.`,
        };
        const note = (notes[item.user_id] || '').trim();
        if (decision !== 'verified' && !note) {
            setErrorMsg('Escreva o motivo antes de recusar ou retirar: o padre vê-o na app.');
            return;
        }
        if (!confirm(question[decision])) return;

        setBusyId(item.user_id);
        setErrorMsg(null);
        setInfoMsg(null);
        try {
            const token = await getToken();
            const res = await fetch('/api/admin/clergy', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
                body: JSON.stringify({ userId: item.user_id, decision, note }),
            });
            const json = await res.json();
            if (!res.ok) throw new Error(json?.error || 'Não foi possível registar a decisão.');
            setInfoMsg(describeSend(json.email ?? null, json.push ?? null));
            setNotes((current) => ({ ...current, [item.user_id]: '' }));
            await load();
        } catch (error: unknown) {
            setErrorMsg(error instanceof Error ? error.message : 'Erro inesperado.');
        } finally {
            setBusyId(null);
        }
    };

    const invite = async (person: Declared) => {
        const who = person.name || person.email || 'esta conta';
        const how = person.has_push ? 'push e email' : 'email (não tem push ligado)';
        if (!confirm(`Convidar ${who} a verificar a conta de ${person.vocation === 'priest' ? 'padre' : 'diácono'}? Sai por ${how}, uma só vez.`)) return;
        setBusyId(person.user_id);
        setErrorMsg(null);
        setInfoMsg(null);
        try {
            const token = await getToken();
            const res = await fetch('/api/admin/clergy', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
                body: JSON.stringify({ action: 'invite', userId: person.user_id }),
            });
            const json = await res.json();
            if (!res.ok) throw new Error(json?.error || 'Não foi possível enviar o convite.');
            setInfoMsg(describeSend(json.email ?? null, json.push ?? null));
            await load();
        } catch (error: unknown) {
            setErrorMsg(error instanceof Error ? error.message : 'Erro inesperado.');
        } finally {
            setBusyId(null);
        }
    };

    return (
        <AdminLayout>
            <div className="space-y-6 pb-20">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div>
                        <h1 className="text-2xl font-bold text-slate-900">Padres e diáconos</h1>
                        <p className="text-slate-500">
                            Confirme sempre com a diocese ou a paróquia antes de verificar. A foto do documento é apagada depois de decidir.
                        </p>
                    </div>
                    <div className="inline-flex items-center gap-2 bg-amber-50 text-amber-700 px-4 py-2 rounded-xl font-semibold">
                        <Clock className="w-4 h-4" />
                        {pending} por verificar
                    </div>
                </div>

                <div className="flex flex-wrap gap-2">
                    {TABS.map((option) => (
                        <button
                            key={option.value}
                            onClick={() => setTab(option.value)}
                            className={`px-4 py-2 rounded-xl text-sm font-medium border transition-colors ${tab === option.value
                                ? 'bg-slate-900 text-white border-slate-900'
                                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'}`}
                        >
                            {option.label}
                        </button>
                    ))}
                </div>

                {errorMsg ? (
                    <div className="flex items-start gap-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl px-4 py-3">
                        <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
                        <p className="text-sm">{errorMsg}</p>
                    </div>
                ) : null}

                {infoMsg ? (
                    <div className="flex items-start gap-3 bg-blue-50 border border-blue-200 text-blue-800 rounded-xl px-4 py-3">
                        <Send className="w-5 h-5 shrink-0 mt-0.5" />
                        <p className="text-sm">{infoMsg}</p>
                    </div>
                ) : null}

                <div className="space-y-4">
                    {loading ? (
                        <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center text-slate-500 flex flex-col items-center shadow-sm">
                            <div className="w-8 h-8 border-4 border-slate-200 border-t-slate-900 rounded-full animate-spin mb-4" />
                            <p>A carregar pedidos...</p>
                        </div>
                    ) : tab === 'declared' ? (
                        <DeclaredList people={declared} busyId={busyId} onInvite={invite} />
                    ) : items.length === 0 ? (
                        <div className="bg-white border border-slate-200 rounded-2xl p-16 text-center text-slate-500 flex flex-col items-center gap-4 shadow-sm">
                            <div className="w-16 h-16 bg-blue-50 rounded-full flex items-center justify-center">
                                <Church className="w-8 h-8 text-blue-500" />
                            </div>
                            <p className="text-sm">Não há pedidos nesta lista.</p>
                        </div>
                    ) : items.map((item) => {
                        const busy = busyId === item.user_id;
                        const badge = STATUS_BADGE[item.status];
                        return (
                            <div key={item.user_id} className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
                                <div className="flex flex-col lg:flex-row gap-6">
                                    <div className="flex-1 space-y-4 min-w-0">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <h2 className="text-lg font-bold text-slate-900">{item.title} {item.public_name}</h2>
                                            <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${badge.className}`}>{badge.label}</span>
                                            <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-slate-100 text-slate-600">
                                                {item.kind === 'priest' ? 'Padre' : 'Diácono'}
                                            </span>
                                        </div>

                                        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-sm">
                                            <Field label="Diocese" value={item.diocese} />
                                            <Field label="Paróquia ou cargo" value={item.assignment} />
                                            <Field label="Ano de ordenação" value={item.ordination_year ? String(item.ordination_year) : null} />
                                            <Field label="Contacto para confirmar" value={item.contact} strong />
                                            <Field label="Conta (email)" value={item.account_email} />
                                            <Field label="Nome na conta" value={item.account_name} />
                                            <Field label="Conta criada" value={formatDate(item.account_created_at)} />
                                            <Field label="Pedido enviado" value={formatDate(item.submitted_at)} />
                                            {item.reviewed_at ? <Field label="Decidido" value={`${formatDate(item.reviewed_at)}${item.reviewed_by ? ` · ${item.reviewed_by}` : ''}`} /> : null}
                                        </dl>

                                        {item.review_note ? (
                                            <p className="text-sm text-slate-600 bg-slate-50 rounded-xl px-4 py-3">
                                                <span className="text-slate-400">Motivo mostrado na app:</span> {item.review_note}
                                            </p>
                                        ) : null}

                                        {item.status !== 'revoked' ? (
                                            <div className="space-y-3">
                                                <input
                                                    value={notes[item.user_id] || ''}
                                                    onChange={(event) => setNotes((current) => ({ ...current, [item.user_id]: event.target.value }))}
                                                    maxLength={500}
                                                    placeholder={item.status === 'verified'
                                                        ? 'Motivo para retirar o selo (o padre vê na app)'
                                                        : 'Motivo para recusar (o padre vê na app)'}
                                                    className="w-full border border-slate-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900/10"
                                                />
                                                <div className="flex flex-wrap gap-2">
                                                    {item.status !== 'verified' ? (
                                                        <button
                                                            disabled={busy}
                                                            onClick={() => decide(item, 'verified')}
                                                            className="inline-flex items-center gap-2 bg-blue-600 text-white px-4 py-2.5 rounded-xl font-semibold hover:bg-blue-700 disabled:opacity-50"
                                                        >
                                                            <BadgeCheck className="w-4 h-4" /> Verificar
                                                        </button>
                                                    ) : null}
                                                    {item.status === 'pending' ? (
                                                        <button
                                                            disabled={busy}
                                                            onClick={() => decide(item, 'rejected')}
                                                            className="inline-flex items-center gap-2 bg-white border border-slate-200 text-slate-700 px-4 py-2.5 rounded-xl font-semibold hover:bg-slate-50 disabled:opacity-50"
                                                        >
                                                            <XCircle className="w-4 h-4" /> Recusar
                                                        </button>
                                                    ) : null}
                                                    {item.status === 'verified' ? (
                                                        <button
                                                            disabled={busy}
                                                            onClick={() => decide(item, 'revoked')}
                                                            className="inline-flex items-center gap-2 bg-white border border-rose-200 text-rose-700 px-4 py-2.5 rounded-xl font-semibold hover:bg-rose-50 disabled:opacity-50"
                                                        >
                                                            <Ban className="w-4 h-4" /> Retirar selo
                                                        </button>
                                                    ) : null}
                                                </div>
                                            </div>
                                        ) : null}
                                    </div>

                                    <div className="lg:w-72 shrink-0">
                                        {item.document_url ? (
                                            <a href={item.document_url} target="_blank" rel="noreferrer" className="block group">
                                                {/* eslint-disable-next-line @next/next/no-img-element -- link assinado de 5 minutos, fora do otimizador */}
                                                <img src={item.document_url} alt="Documento enviado" className="w-full rounded-xl border border-slate-200 object-contain max-h-80 bg-slate-50" />
                                                <span className="mt-2 inline-flex items-center gap-1 text-xs text-slate-500 group-hover:text-slate-900">
                                                    <ExternalLink className="w-3.5 h-3.5" /> Abrir em tamanho real
                                                </span>
                                            </a>
                                        ) : (
                                            <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-400">
                                                {item.status === 'pending' ? 'Sem documento' : 'Documento apagado depois da decisão'}
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>
        </AdminLayout>
    );
}

/**
 * Ainda sem pedido: disseram ser padres ao criar conta, ou o nome começa por
 * "Pe.", "Frei", "Diác."… O convite só sai quando a equipa carrega em Convidar,
 * e sai uma vez por conta. O pedido (diocese e documento) é feito na app.
 */
function DeclaredList({ people, busyId, onInvite }: { people: Declared[]; busyId: string | null; onInvite: (person: Declared) => void }) {
    if (people.length === 0) {
        return (
            <div className="bg-white border border-slate-200 rounded-2xl p-16 text-center text-slate-500 shadow-sm">
                <p className="text-sm">Ninguém à espera: todos os que parecem padres já enviaram o pedido.</p>
            </div>
        );
    }
    return (
        <div className="bg-white border border-slate-200 rounded-2xl shadow-sm divide-y divide-slate-100">
            {people.map((person) => (
                <div key={person.user_id} className="flex flex-col sm:flex-row sm:items-center gap-3 p-4">
                    <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                            <p className="font-semibold text-slate-900 truncate">{person.name || 'Sem nome'}</p>
                            <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${person.source === 'vocation' ? 'bg-blue-50 text-blue-700' : 'bg-slate-100 text-slate-600'}`}>
                                {person.source === 'vocation'
                                    ? `Disse ser ${person.vocation === 'priest' ? 'padre' : 'diácono'}`
                                    : 'Pelo nome: confirmar'}
                            </span>
                        </div>
                        <p className="text-sm text-slate-500 truncate">
                            {person.email || 'sem email'} · conta criada {formatDate(person.created_at)} · {person.has_push ? 'push ligado' : 'sem push'}
                        </p>
                    </div>
                    {person.invited_at ? (
                        <span className="text-sm text-slate-500">Convidado {formatDate(person.invited_at)}</span>
                    ) : (
                        <button
                            disabled={busyId === person.user_id || (!person.email && !person.has_push)}
                            onClick={() => onInvite(person)}
                            className="inline-flex items-center justify-center gap-2 bg-slate-900 text-white px-4 py-2 rounded-xl text-sm font-semibold hover:bg-slate-800 disabled:opacity-50"
                        >
                            <Send className="w-4 h-4" /> Convidar
                        </button>
                    )}
                </div>
            ))}
        </div>
    );
}

function Field({ label, strong = false, value }: { label: string; strong?: boolean; value: string | null }) {
    return (
        <div className="min-w-0">
            <dt className="text-slate-400">{label}</dt>
            <dd className={`truncate ${strong ? 'font-semibold text-slate-900' : 'text-slate-700'}`}>{value || '—'}</dd>
        </div>
    );
}
