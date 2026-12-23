import { beforeEach, describe, expect, it, vi } from 'vitest';
import { englishVersionProblem, toMemberContent } from '../lib/member-contents';

const mocks = vi.hoisted(() => ({
    db: null as any,
    user: { id: 'member-1' } as { id: string } | null,
    verifyAdmin: vi.fn(),
}));
vi.mock('../lib/supabase', () => ({ get supabaseServer() { return mocks.db; } }));
vi.mock('../lib/admin-auth', () => ({ verifyAdmin: mocks.verifyAdmin }));
vi.mock('../lib/auth-utils', () => ({
    createSupabaseServerClient: async () => ({ auth: { getUser: async () => ({ data: { user: mocks.user }, error: null }) } }),
}));

import { fakeSupabase } from './fake-supabase';
import { GET } from '../app/api/member/contents/route';
import { PUT } from '../app/api/admin/member-contents/[id]/route';

const row = (extra: Record<string, unknown> = {}) => ({
    id: 'doc-1',
    type: 'pdf',
    title: 'O Aviso',
    description: 'Texto',
    file_url: 'pt.pdf',
    is_published: true,
    title_en: 'The Warning',
    description_en: 'Text',
    file_url_en: 'en.pdf',
    is_published_en: false,
    category: { id: 'c', name: 'Livros', name_en: 'Books', slug: 'livros' },
    created_at: '2026-12-01',
    ...extra,
});

let tables: Record<string, any[]>;
const read = async (locale: string) => (await (await GET(new Request(`http://localhost/api/member/contents?locale=${locale}`))).json()).contents;
const save = (body: unknown) => PUT(
    new Request('http://localhost/api/admin/member-contents/doc-1', { method: 'PUT', body: JSON.stringify(body) }),
    { params: Promise.resolve({ id: 'doc-1' }) },
);

beforeEach(() => {
    tables = {
        membros: [{ id: 'member-1', is_membro: true, estado_quota: 'pago', tipo_subscricao: 'anual', proxima_quota: null }],
        member_contents: [row()],
    };
    mocks.db = fakeSupabase(tables, {});
    mocks.verifyAdmin.mockResolvedValue({ authorized: true });
});

describe('what members receive', () => {
    it('keeps an unpublished English version on the server', async () => {
        for (const locale of ['pt', 'en', 'es']) {
            const [item] = await read(locale);
            expect(item).toMatchObject({ title: 'O Aviso', description: 'Texto', file_url: 'pt.pdf' });
            expect(JSON.stringify(item)).not.toMatch(/The Warning|en\.pdf|(title|description|file_url|is_published)_en"/);
        }
    });

    it('serves the published English version only in English', async () => {
        tables.member_contents = [row({ is_published_en: true })];
        expect((await read('en'))[0]).toMatchObject({ title: 'The Warning', description: 'Text', file_url: 'en.pdf', category: { name: 'Books' } });
        expect((await read('pt'))[0]).toMatchObject({ title: 'O Aviso', file_url: 'pt.pdf', category: { name: 'Livros' } });
    });

    it('falls back to Portuguese for what is not translated', () => {
        const item = toMemberContent(row({ is_published_en: true, description_en: null, category: null }), 'en');
        expect(item).toMatchObject({ title: 'The Warning', description: 'Texto', category: null });
    });
});

describe('saving the English version', () => {
    it('refuses to publish without title or file, and changes nothing', async () => {
        tables.member_contents = [row({ file_url_en: null })];
        const response = await save({ is_published_en: true });
        expect(response.status).toBe(400);
        expect(tables.member_contents[0].is_published_en).toBe(false);
        expect(englishVersionProblem({ type: 'pdf', title_en: ' ', file_url_en: 'en.pdf' })).toMatch('título');
        expect(englishVersionProblem({ type: 'gallery', title_en: 'Photos' })).toBeNull();
    });

    it('refuses to empty the title of a version already visible', async () => {
        tables.member_contents = [row({ is_published_en: true })];
        expect((await save({ title_en: '  ' })).status).toBe(400);
        expect(tables.member_contents[0].title_en).toBe('The Warning');
    });

    it('saves a draft, publishes it, and leaves the Portuguese version alone', async () => {
        tables.member_contents = [row({ title_en: null, file_url_en: null })];
        expect((await save({ file_url_en: 'new.pdf' })).status).toBe(200);
        expect((await save({ title_en: ' Warning ', is_published_en: true })).status).toBe(200);
        expect(tables.member_contents[0]).toMatchObject({ title: 'O Aviso', file_url: 'pt.pdf', title_en: 'Warning', file_url_en: 'new.pdf', is_published_en: true });
    });

    it('does not touch English when only the Portuguese version is saved', async () => {
        expect((await save({ title: 'Novo título', is_published: false })).status).toBe(200);
        expect(tables.member_contents[0]).toMatchObject({ title: 'Novo título', title_en: 'The Warning', file_url_en: 'en.pdf', is_published_en: false });
    });
});
