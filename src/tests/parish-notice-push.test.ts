import { describe, expect, it } from 'vitest';
import { isQuietHour, noticePushCopy, noticeReference, pickNoticeDeliveries, type MemberRow, type NoticeRow } from '../lib/parish-notice-push';

const parish = 'p1';
const notice = (id: string, created_at: string, over: Partial<NoticeRow> = {}): NoticeRow =>
    ({ id, parish_id: parish, author_id: 'priest', body: 'Missa às 19h', created_at, ...over });
const member = (user_id: string, joined_at = '2026-12-01T10:00:00Z', parish_id = parish): MemberRow => ({ user_id, parish_id, joined_at });

describe('pickNoticeDeliveries', () => {
    it('sends only the newest notice of each parish, never to the author', () => {
        const out = pickNoticeDeliveries(
            [notice('n1', '2026-12-05T10:00:00Z'), notice('n2', '2026-12-05T11:00:00Z')],
            [member('a'), member('priest')],
            new Map(),
            new Set(),
        );
        expect(out).toEqual([{ userId: 'a', notice: expect.objectContaining({ id: 'n2' }), reference: 'p1:n2:a' }]);
    });

    it('skips people who joined after the notice', () => {
        const out = pickNoticeDeliveries([notice('n1', '2026-12-05T10:00:00Z')], [member('late', '2026-12-05T10:30:00Z')], new Map(), new Set());
        expect(out).toEqual([]);
    });

    it('skips what was already sent and parishes pushed in the last hour', () => {
        const n = notice('n1', '2026-12-05T10:00:00Z');
        const out = pickNoticeDeliveries(
            [n],
            [member('a'), member('b'), member('c')],
            new Map([['b', new Set([parish])]]),
            new Set([noticeReference(n, 'a')]),
        );
        expect(out.map((d) => d.userId)).toEqual(['c']);
    });

    it('ignores members of other parishes', () => {
        const out = pickNoticeDeliveries([notice('n1', '2026-12-05T10:00:00Z')], [member('x', undefined, 'p2')], new Map(), new Set());
        expect(out).toEqual([]);
    });
});

describe('noticePushCopy', () => {
    it('titles with the parish and prefixes the priest', () => {
        expect(noticePushCopy('Paróquia de Fátima', 'Pe. João', 'Amanhã\n\nnão há Missa')).toEqual({
            title: 'Paróquia de Fátima',
            body: 'Pe. João: Amanhã não há Missa',
        });
    });

    it('works without an author and cuts long notices', () => {
        const copy = noticePushCopy('P', null, 'a'.repeat(400));
        expect(copy.body.length).toBe(150);
        expect(copy.body.endsWith('…')).toBe(true);
    });
});

describe('isQuietHour', () => {
    it('waits from 22h to 8h in the device time zone', () => {
        expect(isQuietHour('Europe/Lisbon', new Date('2026-12-05T23:00:00Z'))).toBe(true);
        expect(isQuietHour('Europe/Lisbon', new Date('2026-12-05T07:59:00Z'))).toBe(true);
        expect(isQuietHour('Europe/Lisbon', new Date('2026-12-05T08:00:00Z'))).toBe(false);
        expect(isQuietHour('America/Sao_Paulo', new Date('2026-12-05T23:00:00Z'))).toBe(false);
    });
});
