import type { Design, SenderId } from './email-template';
import { getBrowserAccessToken } from '../../../../lib/supabase-browser';

export type Address = { name: string; address: string };
export type Group = { id: string; label: string; description: string; count: number };
export type Contact = { name: string | null; email: string; tag: string };
export type Folder = { path: string; name: string; specialUse: string | null; total: number; unseen: number };
export type Summary = {
    uid: number; subject: string; from: Address[]; to: Address[]; date: string | null;
    seen: boolean; flagged: boolean; answered: boolean; hasAttachments: boolean; size: number;
};
export type Message = Summary & {
    cc: Address[]; replyTo: Address[]; messageId: string | null; references: string[];
    html: string; text: string; attachments: { index: number; filename: string; contentType: string; size: number }[];
};
export type Op = 'seen' | 'unseen' | 'flag' | 'unflag' | 'trash' | 'move';
export type FileDraft = { filename: string; contentType: string; content: string; size: number };

export type Draft = {
    mode: 'single' | 'group';
    to: Address[];
    cc: Address[];
    bcc: Address[];
    subject: string;
    html: string;
    /** Mensagem original (respostas/reencaminhar): vai por baixo da assinatura, fora do editor. */
    quote?: string;
    /** Com o desenho dos emails do site. */
    branded?: boolean;
    design?: Design;
    sender?: SenderId;
    groupId?: string;
    files?: FileDraft[];
    inReplyTo?: string | null;
    references?: string[];
    answered?: { folder: string; uid: number } | null;
};

export class NotConfigured extends Error {}
export class SessionExpired extends Error {}

export const accessToken = () => getBrowserAccessToken().catch(() => { throw new SessionExpired(); });

/** /admin/email?demo=1 mostra a página com dados inventados, sem tocar na caixa. */
export const isDemo = () => typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('demo') === '1';

export async function api(params: Record<string, string | number>, init?: { body: unknown }) {
    if (isDemo()) return (await import('./demo')).demoApi(params, init?.body as { action?: string }) as Promise<any>; // eslint-disable-line @typescript-eslint/no-explicit-any
    const token = await accessToken();
    const query = new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)])).toString();
    let res: Response;
    try {
        res = await fetch(`/api/admin/mailbox${init ? '' : `?${query}`}`, {
            method: init ? 'POST' : 'GET',
            headers: { Authorization: `Bearer ${token}`, ...(init ? { 'Content-Type': 'application/json' } : {}) },
            body: init ? JSON.stringify(init.body) : undefined,
            cache: 'no-store',
            // Nunca deixar o ecrã à espera para sempre ("A enviar…" pendurado).
            signal: AbortSignal.timeout(init ? 95_000 : 60_000),
        });
    } catch (error) {
        if (error instanceof DOMException && (error.name === 'TimeoutError' || error.name === 'AbortError')) {
            throw new Error('O servidor demorou demasiado a responder. Vê os Enviados antes de tentar de novo.');
        }
        throw new Error('Sem ligação ao servidor. Verifica a internet e tenta de novo.');
    }
    const data = await res.json().catch(() => null);
    if (data?.notConfigured) throw new NotConfigured(data.error);
    if (res.status === 401) throw new SessionExpired();
    if (!res.ok) throw new Error(data?.error || `Falha no pedido (${res.status}).`);
    return data;
}

export const post = (body: unknown) => api({}, { body });

export const errorMessage = (error: unknown) => (error instanceof Error ? error.message : 'Falha no pedido.');

export const fullAddress = (a: Address) => (a.name ? `${a.name} <${a.address}>` : a.address);
export const headerAddress = (a: Address) => (a.name ? `"${a.name.replace(/["\\]/g, '')}" <${a.address}>` : a.address);
export const isValidEmail = (value: string) => /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]{2,}$/.test(value);

export const formatSize = (bytes: number) =>
    (bytes > 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);
