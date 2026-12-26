import { describe, expect, it } from 'vitest';
import {
    announcementInput, announcementRow, announcementSchema, announcementState, incompleteTranslations, isAnnouncementWebUrl, publishProblem,
    type AnnouncementInput, type AnnouncementPilgrimage, type AnnouncementProduct, type AnnouncementRow,
} from '../lib/app-announcements';

const PHOTO = { url: 'https://pntzzuxzjnzksubbjfvj.supabase.co/storage/v1/object/public/posts-media/app-avisos/a.webp', width: 1600, height: 1067, position: 'center' as const };
const empty = { title: '', message: '', button: '' };
const make = (patch: Partial<AnnouncementInput> = {}): AnnouncementInput => ({
    kind: 'message', theme: 'dark', important: false, repeatMode: 'once',
    texts: { pt: { title: 'Olá', message: 'Texto', button: 'Está bem' }, en: empty, es: empty },
    photos: [], signature: true, buttonAction: 'close', buttonTarget: '', pilgrimageSlug: '', productId: '', previousPrice: null,
    audience: 'all', platforms: ['ios', 'android'], languages: ['pt', 'en', 'es'], minVersion: '',
    startsAt: '2026-12-27T10:00:00.000Z', endsAt: '2027-01-10T23:59:00.000Z', ...patch,
});
const problem = (patch: Partial<AnnouncementInput>) => {
    const result = announcementSchema.safeParse(make(patch));
    return result.success ? null : result.error.issues[0].message;
};
const now = Date.parse('2026-12-27T12:00:00Z');

describe('avisos da app', () => {
    it('aceita mensagens de todos os feitios', () => {
        expect(problem({})).toBeNull();
        expect(problem({ texts: { pt: empty, en: empty, es: empty }, photos: [PHOTO], buttonAction: 'none' })).toBeNull();
        expect(problem({ texts: { pt: { ...empty, message: 'a'.repeat(3000), button: 'Amém' }, en: empty, es: empty } })).toBeNull();
    });

    it('diz o que falta', () => {
        expect(problem({ texts: { pt: empty, en: empty, es: empty }, buttonAction: 'none' })).toMatch(/texto ou junte/);
        expect(problem({ texts: { pt: { ...empty, title: 'Só título' }, en: empty, es: empty } })).toMatch(/texto do botão/);
        expect(problem({ texts: { pt: { ...empty, message: 'a'.repeat(3001) }, en: empty, es: empty } })).toMatch(/3000/);
        expect(problem({ kind: 'special' })).toMatch(/uma fotografia/);
        expect(problem({ kind: 'pilgrimage' })).toMatch(/peregrinação/);
        expect(problem({ kind: 'book', productId: 'x' })).toMatch(/preço anterior/);
        expect(problem({ buttonAction: 'app', buttonTarget: '/admin' })).toMatch(/ecrã/);
        expect(problem({ buttonAction: 'web', buttonTarget: 'https://example.com' })).toMatch(/Apostolado/);
        expect(problem({ endsAt: '2026-12-27T09:00:00.000Z' })).toMatch(/depois do início/);
        expect(problem({ photos: Array(6).fill(PHOTO) })).toMatch(/5 fotografias/);
        expect(problem({ photos: [{ ...PHOTO, url: 'https://example.com/a.jpg' }] })).toMatch(/outra vez/);
        expect(problem({ minVersion: '1.2' })).toMatch(/1\.2\.0/);
    });

    it('não deixa uma tradução a meio', () => {
        expect(incompleteTranslations(make())).toEqual([]);
        expect(incompleteTranslations(make({ texts: { pt: { title: 'Olá', message: '', button: 'Ok' }, en: { title: 'Hi', message: '', button: '' }, es: empty } }))).toEqual(['en']);
    });

    it('guarda só o que o tipo usa e volta igual ao formulário', () => {
        const book = announcementRow(make({ kind: 'book', productId: 'livro', previousPrice: 16.5, photos: [PHOTO], pilgrimageSlug: 'x' }));
        expect(book).toMatchObject({ photos: [], pilgrimage_slug: null, product_id: 'livro', signature: false, button_target: null, texts: { pt: { title: 'Olá', button: 'Está bem' } } });
        expect(book.texts.en).toBeUndefined();
        const input = make({ photos: [PHOTO], buttonAction: 'app', buttonTarget: '/pray' });
        const row = { ...announcementRow(input), id: 'a', status: 'draft', created_by: null, updated_at: '', seen: 0, tapped: 0, closed: 0 } as AnnouncementRow;
        expect(announcementInput(row)).toEqual(input);
    });

    it('sabe em que pé está', () => {
        const row = { status: 'published' as const, starts_at: '2026-12-27T10:00:00Z', ends_at: '2027-01-10T00:00:00Z' };
        expect(announcementState(row, now)).toBe('live');
        expect(announcementState({ ...row, starts_at: '2026-12-28T10:00:00Z' }, now)).toBe('scheduled');
        expect(announcementState({ ...row, status: 'stopped' }, now)).toBe('stopped');
        expect(announcementState({ ...row, ends_at: '2026-12-27T11:00:00Z' }, now)).toBe('ended');
        expect(announcementState({ ...row, status: 'draft' }, now)).toBe('draft');
    });

    it('não publica o que a app não mostraria', () => {
        const trip: AnnouncementPilgrimage = { slug: 'm', title: 'M', startDate: '2027-10-11', endDate: '2027-10-24', free: 21, total: 67, status: 'open', deadline: '2026-12-27T00:00:00Z' };
        const product: AnnouncementProduct = { id: 'livro', name: 'L', price: 13.2, currency: 'EUR', image: null, soldOut: false };
        expect(publishProblem(make({ kind: 'pilgrimage' }), trip, null, now)).toBeNull();
        expect(publishProblem(make({ kind: 'pilgrimage' }), { ...trip, deadline: '2026-12-26T00:00:00Z' }, null, now)).toMatch(/fecharam/);
        expect(publishProblem(make({ kind: 'book', previousPrice: 16.5 }), null, product, now)).toBeNull();
        expect(publishProblem(make({ kind: 'book', previousPrice: 13.2 }), null, product, now)).toMatch(/preço anterior/);
        expect(publishProblem(make({ kind: 'book', previousPrice: 16.5 }), null, { ...product, soldOut: true }, now)).toMatch(/esgotado/);
        expect(publishProblem(make({ endsAt: '2026-12-27T11:00:00Z' }), null, null, now)).toMatch(/passou/);
    });

    it('só liga ao Apostolado', () => {
        expect(isAnnouncementWebUrl('https://apostoladodegarabandal.com/casa')).toBe(true);
        expect(isAnnouncementWebUrl('https://apostoladodegarabandal.com.mal.com')).toBe(false);
        expect(isAnnouncementWebUrl('javascript:alert(1)')).toBe(false);
    });
});
