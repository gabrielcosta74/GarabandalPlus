import { beforeEach, describe, expect, it, vi } from 'vitest';

const verifyAdmin = vi.fn();
const calls: { table: string; method: string; args: unknown[] }[] = [];
let result: { data: unknown; error: unknown };

/** Uma tabela a fingir: guarda o que lhe pedem e responde sempre com `result`. */
function table(name: string) {
    const chain: Record<string, unknown> = new Proxy({}, {
        get: (_, method: string) => method === 'then'
            ? (resolve: (value: unknown) => void) => resolve(result)
            : (...args: unknown[]) => { calls.push({ table: name, method, args }); return chain; },
    });
    return chain;
}

vi.mock('../lib/admin-auth', () => ({ verifyAdmin: (req: Request) => verifyAdmin(req) }));
vi.mock('../lib/admin-logger', () => ({ logAdminAction: vi.fn() }));
vi.mock('../lib/supabase', () => ({ supabaseServer: { from: (name: string) => table(name), rpc: (name: string) => table(name), storage: { from: () => { throw new Error('não devia chegar ao ficheiro'); } } } }));

import { GET, POST } from '../app/api/admin/announcements/route';
import { POST as UPLOAD } from '../app/api/admin/announcements/upload/route';

const ID = '00000000-0000-4000-8000-000000000001';
const post = (body: unknown) => POST(new Request('http://localhost/api', { method: 'POST', body: JSON.stringify(body) }));
const text = { title: '', message: '', button: '' };
const data = {
    kind: 'message', theme: 'dark', important: false, repeatMode: 'once', texts: { pt: { title: 'Olá', message: '', button: 'Está bem' }, en: text, es: text },
    photos: [], signature: true, buttonAction: 'close', previousPrice: null, audience: 'all', platforms: ['ios'], languages: ['pt'],
    startsAt: new Date(Date.now() - 60_000).toISOString(), endsAt: new Date(Date.now() + 86_400_000).toISOString(),
};
const written = (method: string) => calls.find((call) => call.table === 'app_announcements' && call.method === method)?.args[0] as Record<string, unknown> | undefined;

describe('API dos avisos da app', () => {
    beforeEach(() => {
        calls.length = 0;
        result = { data: { id: ID, status: 'draft' }, error: null };
        verifyAdmin.mockResolvedValue({ authorized: true, user: { id: 'admin-1', email: 'admin@example.com' } });
    });

    it('fecha a porta a quem não é admin, sem tocar na base de dados', async () => {
        for (const [error, status] of [['Unauthorized', 401], ['Forbidden: Not an Admin', 403]] as const) {
            verifyAdmin.mockResolvedValue({ authorized: false, error });
            expect((await GET(new Request('http://localhost/api'))).status).toBe(status);
            expect((await post({ action: 'save', data, publish: true })).status).toBe(status);
            expect((await UPLOAD(new Request('http://localhost/api', { method: 'POST' }))).status).toBe(status);
        }
        expect(calls).toEqual([]);
    });

    it('um aviso novo começa em rascunho e só publica quando se pede', async () => {
        expect((await post({ action: 'save', data })).status).toBe(200);
        expect(written('insert')).toMatchObject({ status: 'draft', created_by: 'admin@example.com' });
        calls.length = 0;
        await post({ action: 'save', data, publish: true });
        expect(written('insert')?.status).toBe('published');
    });

    it('guardar um aviso que já existe não lhe muda o estado', async () => {
        await post({ action: 'save', id: ID, data });
        expect(written('update')).not.toHaveProperty('status');
    });

    it('recusa dados errados e só apaga rascunhos', async () => {
        expect((await post({ action: 'save', data: { ...data, buttonAction: 'web', buttonTarget: 'https://example.com' } })).status).toBe(400);
        expect((await post({ action: 'stop', id: 'x' })).status).toBe(400);
        expect(calls).toEqual([]);
        result = { data: null, error: null };
        expect((await post({ action: 'delete', id: ID })).status).toBe(409);
        expect(calls).toContainEqual({ table: 'app_announcements', method: 'eq', args: ['status', 'draft'] });
    });

    it('o teste vai só para a conta de quem o pediu', async () => {
        await post({ action: 'test', id: ID });
        expect(written('update')).toMatchObject({ test_user_id: 'admin-1' });
    });

    it('diz quando faltam as tabelas', async () => {
        result = { data: null, error: { code: 'PGRST205' } };
        expect((await post({ action: 'save', data })).status).toBe(503);
    });
});
