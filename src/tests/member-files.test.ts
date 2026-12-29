import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://project.supabase.co';
  return { db: null as any, verifyAdmin: vi.fn(), sign: vi.fn() };
});
vi.mock('../lib/supabase', () => ({ get supabaseServer() { return mocks.db; } }));
vi.mock('../lib/admin-auth', () => ({ verifyAdmin: mocks.verifyAdmin }));
vi.mock('../lib/auth-utils', () => ({
  createSupabaseServerClient: async () => ({ auth: { getUser: async () => ({ data: { user: { id: 'member-1' } }, error: null }) } }),
}));

import { fakeSupabase } from './fake-supabase';
import { permanentFileUrl } from '../lib/member-files';
import { replacedObjectPath, storageObjectPath } from '../lib/storage-path';
import { GET as memberList } from '../app/api/member/contents/route';
import { GET as adminList, POST as create } from '../app/api/admin/member-contents/route';
import { GET as adminOne, PUT as save } from '../app/api/admin/member-contents/[id]/route';
import { POST as addImage } from '../app/api/admin/member-contents/[id]/images/route';

const STORAGE = 'https://project.supabase.co/storage/v1/object';
const stored = (path: string) => `${STORAGE}/public/member-private-files/${path}`;
const signed = (path: string, token = 't') => `${STORAGE}/sign/member-private-files/${path}?token=${token}`;
const EXTERNAL = 'https://cdn.example.com/capa.jpg?token=deles';

type Item = { path: string | null; signedUrl: string | null; error: string | null };
const signAll = async (paths: string[]): Promise<{ data: Item[] | null; error: Error | null }> => ({
  data: paths.map((path) => ({ path, signedUrl: signed(path), error: null })),
  error: null,
});

let tables: Record<string, any[]>;
let run = 0;
// Links are reused between requests, so every test works on files of its own.
let p: string;

const context = { params: Promise.resolve({ id: 'doc-1' }) };
const request = (body?: unknown) => new Request('http://localhost/api', body ? { method: 'POST', body: JSON.stringify(body) } : undefined);
const readAsMember = async (locale = 'pt') =>
  (await (await memberList(new Request(`http://localhost/api/member/contents?locale=${locale}`))).json()).contents;

beforeEach(() => {
  p = `t${++run}`;
  tables = {
    membros: [{ id: 'member-1', is_membro: true, estado_quota: 'pago', tipo_subscricao: 'anual', proxima_quota: null }],
    member_contents: [{
      id: 'doc-1', type: 'pdf', title: 'O Aviso', is_published: true, created_at: '2026-12-01',
      file_url: stored(`${p}/pt.pdf`), cover_image_url: stored(`${p}/cover.jpg`),
      title_en: 'The Warning', file_url_en: stored(`${p}/en.pdf`), is_published_en: true,
      member_gallery_images: [{ id: 'img-1', image_url: stored(`${p}/foto.jpg`), display_order: 0 }],
    }],
    member_gallery_images: [],
  };
  mocks.sign.mockReset().mockImplementation(signAll);
  mocks.verifyAdmin.mockReset().mockResolvedValue({ authorized: true });
  mocks.db = Object.assign(fakeSupabase(tables, {}), {
    storage: { from: (bucket: string) => ({ createSignedUrls: (paths: string[], seconds: number) => mocks.sign(paths, seconds, bucket) }) },
  });
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('what members receive', () => {
  it('signs the document, cover and gallery in one 12 hour batch', async () => {
    const [item] = await readAsMember();
    expect(item.file_url).toBe(signed(`${p}/pt.pdf`));
    expect(item.cover_image_url).toBe(signed(`${p}/cover.jpg`));
    expect(item.member_gallery_images).toEqual([{ id: 'img-1', image_url: signed(`${p}/foto.jpg`), display_order: 0 }]);
    expect(mocks.sign.mock.calls).toEqual([[[`${p}/pt.pdf`, `${p}/cover.jpg`, `${p}/foto.jpg`], 43200, 'member-private-files']]);
  });

  it('signs the English file in English, and never an unpublished one', async () => {
    expect((await readAsMember('en'))[0].file_url).toBe(signed(`${p}/en.pdf`));
    tables.member_contents[0].is_published_en = false;
    const [item] = await readAsMember('en');
    expect(item.file_url).toBe(signed(`${p}/pt.pdf`));
    expect(JSON.stringify(item)).not.toContain('en.pdf');
  });

  it('leaves addresses hosted elsewhere, embedded images and empty fields alone', async () => {
    Object.assign(tables.member_contents[0], { file_url: null, cover_image_url: EXTERNAL, member_gallery_images: [{ image_url: 'data:image/png;base64,AA' }] });
    const [item] = await readAsMember();
    expect(item).toMatchObject({ file_url: null, cover_image_url: EXTERNAL, member_gallery_images: [{ image_url: 'data:image/png;base64,AA' }] });
    expect(mocks.sign).not.toHaveBeenCalled();
  });

  it('keeps the original address and logs when nothing could be signed', async () => {
    for (const failure of [async () => ({ data: null, error: new Error('down') }), async () => { throw new Error('network'); }]) {
      vi.mocked(console.error).mockClear();
      mocks.sign.mockImplementation(failure);
      expect((await readAsMember())[0].file_url).toBe(stored(`${p}/pt.pdf`));
      expect(console.error).toHaveBeenCalledOnce();
    }
  });

  it('keeps the original address only for the file that failed', async () => {
    mocks.sign.mockImplementation(async (paths: string[]) => ({
      data: paths.map((path) => path.endsWith('.jpg') ? { path, signedUrl: null, error: 'not found' } : { path, signedUrl: signed(path), error: null }),
      error: null,
    }));
    expect((await readAsMember())[0]).toMatchObject({ file_url: signed(`${p}/pt.pdf`), cover_image_url: stored(`${p}/cover.jpg`) });
    expect(console.error).toHaveBeenCalledWith(expect.any(String), [`${p}/cover.jpg`, `${p}/foto.jpg`]);
  });

  it('hands out the same links for an hour, then new ones', async () => {
    vi.useFakeTimers();
    try {
      await readAsMember();
      vi.advanceTimersByTime(59 * 60 * 1000);
      await readAsMember();
      expect(mocks.sign).toHaveBeenCalledTimes(1);
      vi.advanceTimersByTime(60 * 1000);
      await readAsMember();
      expect(mocks.sign).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('admin', () => {
  it('opens every file by a new signed link, in the list and in the document', async () => {
    tables.member_contents[0].member_gallery_images = [{ count: 3 }];
    const [listed] = (await (await adminList(request())).json()).contents;
    expect(listed).toMatchObject({
      file_url: signed(`${p}/pt.pdf`), file_url_en: signed(`${p}/en.pdf`), cover_image_url: signed(`${p}/cover.jpg`),
      member_gallery_images: [{ count: 3 }],
    });

    tables.member_contents[0].member_gallery_images = [{ image_url: stored(`${p}/foto.jpg`) }];
    const { content } = await (await adminOne(request(), context)).json();
    expect(content).toMatchObject({ file_url: signed(`${p}/pt.pdf`), member_gallery_images: [{ image_url: signed(`${p}/foto.jpg`) }] });
    expect(mocks.sign).toHaveBeenCalledTimes(2);
  });

  it('never stores a token when a page sends back what it received', async () => {
    const { content } = await (await adminOne(request(), context)).json();
    const response = await save(request({ file_url: content.file_url, file_url_en: content.file_url_en, cover_image_url: content.cover_image_url }), context);
    expect(tables.member_contents[0]).toMatchObject({ file_url: stored(`${p}/pt.pdf`), file_url_en: stored(`${p}/en.pdf`), cover_image_url: stored(`${p}/cover.jpg`) });
    expect((await response.json()).content.cover_image_url).toBe(signed(`${p}/cover.jpg`));

    await create(request({ title: 'Novo', type: 'pdf', file_url: signed(`${p}/novo.pdf`), cover_image_url: signed(`${p}/novo.jpg`) }));
    expect(tables.member_contents[1]).toMatchObject({ file_url: stored(`${p}/novo.pdf`), cover_image_url: stored(`${p}/novo.jpg`) });

    await addImage(request({ image_url: signed(`${p}/nova.jpg`) }), context);
    expect(tables.member_gallery_images[0].image_url).toBe(stored(`${p}/nova.jpg`));
  });

  it('stores addresses hosted elsewhere as they are, and clears empty ones', async () => {
    await save(request({ cover_image_url: EXTERNAL, file_url: '' }), context);
    expect(tables.member_contents[0]).toMatchObject({ cover_image_url: EXTERNAL, file_url: null });
  });
});

describe('addresses and paths', () => {
  it('keeps the encoding of the stored address', () => {
    expect(permanentFileUrl(signed('docs/o%20aviso.pdf'))).toBe(stored('docs/o%20aviso.pdf'));
    expect(storageObjectPath(signed('docs/o%20aviso.pdf'), 'member-private-files')).toBe('docs/o aviso.pdf');
  });

  it('does not take another site or bucket for ours', () => {
    const other = signed('a.jpg').replace('project', 'outro');
    expect(permanentFileUrl(other)).toBe(other);
    expect(storageObjectPath(stored('a.jpg'), 'site-content')).toBeNull();
    expect(storageObjectPath('texto a meio', 'site-content')).toBeNull();
  });

  it('deletes the replaced image, but never the one just uploaded', () => {
    const cover = 'pdf-covers/1/cover.jpg';
    expect(replacedObjectPath(signed(cover), 'member-private-files', 'pdf-covers/1/cover.png')).toBe(cover);
    expect(replacedObjectPath(signed(cover), 'member-private-files', cover)).toBeNull();
    expect(replacedObjectPath(stored(cover), 'member-private-files', cover)).toBeNull();
    expect(replacedObjectPath(EXTERNAL, 'member-private-files', cover)).toBeNull();
    expect(replacedObjectPath('', 'member-private-files', cover)).toBeNull();
  });
});
