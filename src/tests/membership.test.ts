import { describe, it, expect } from 'vitest';
import { calculateNextQuotaDate, determineMemberStatus, hasPaidCurrentFee, resolveQuotaDateAfterPayment } from '../lib/membership-logic';
import { getNextMemberNumber } from '../lib/membership-db';

describe('Membership Logic', () => {

    describe('calculateNextQuotaDate', () => {
        it('should return Jan 31st of NEXT year if paying in January', () => {
            const jan15 = new Date('2025-01-15T12:00:00Z');
            const result = calculateNextQuotaDate(jan15);
            expect(result.toISOString().slice(0, 10)).toBe('2026-01-31');
        });

        it.each([
            ['2026-11-30T23:59:59Z', '2027-01-31', '2027-01-31'],
            ['2026-12-01T00:00:00Z', '2027-01-31', '2028-01-31'],
            ['2026-12-31T23:59:59Z', '2027-01-31', '2028-01-31'],
            ['2027-01-01T00:00:00Z', '2028-01-31', '2028-01-31'],
            ['2027-01-31T12:00:00Z', '2028-01-31', '2028-01-31'],
            ['2027-02-01T00:00:00Z', '2028-01-31', '2028-01-31'],
        ])('payment at %s: first fee until %s, renewal until %s', (paidAt, first, renewal) => {
            expect(calculateNextQuotaDate(new Date(paidAt)).toISOString().slice(0, 10)).toBe(first);
            expect(calculateNextQuotaDate(new Date(paidAt), true).toISOString().slice(0, 10)).toBe(renewal);
        });
    });

    describe('hasPaidCurrentFee', () => {
        const december = new Date('2026-12-19T12:00:00Z');
        it.each([
            ['paid until next January', { is_membro: true, estado_quota: 'pago', proxima_quota: '2027-01-31' }, true],
            ['expired', { is_membro: false, estado_quota: 'expirado', proxima_quota: '2026-01-31' }, false],
            ['paid but already past due', { is_membro: true, estado_quota: 'pago', proxima_quota: '2026-01-31' }, false],
            ['never paid', { is_membro: false, estado_quota: 'pendente', proxima_quota: null }, false],
            ['no member', null, false],
        ])('%s', (_name, member, expected) => {
            expect(hasPaidCurrentFee(member, december)).toBe(expected);
        });
    });

    describe('resolveQuotaDateAfterPayment', () => {
        const iso = (input: Parameters<typeof resolveQuotaDateAfterPayment>[0]) =>
            resolveQuotaDateAfterPayment(input).toISOString().slice(0, 10);
        const now = new Date('2026-12-19T12:00:00Z');

        it('renews for another year in December, and only once when confirmed again', () => {
            const first = iso({ isRenewal: true, alreadyPaid: false, recordedDate: '2026-12-19', currentDueDate: '2027-01-31', now });
            expect(first).toBe('2028-01-31');
            expect(iso({ isRenewal: true, alreadyPaid: true, recordedDate: '2026-12-19', currentDueDate: first, now })).toBe('2028-01-31');
        });

        it('keeps January for a first payment in December, even when confirmed twice at once', () => {
            expect(iso({ isRenewal: false, alreadyPaid: false, currentDueDate: null, now })).toBe('2027-01-31');
            expect(iso({ isRenewal: false, alreadyPaid: false, currentDueDate: '2027-01-31', now })).toBe('2027-01-31');
        });

        it('does not give a free year when an old payment is confirmed again', () => {
            const january = new Date('2027-01-10T12:00:00Z');
            expect(iso({ isRenewal: false, alreadyPaid: true, recordedDate: '2026-12-05', currentDueDate: '2027-01-31', now: january })).toBe('2027-01-31');
        });

        it('does not shorten a renewed fee when an old payment is confirmed again', () => {
            expect(iso({ gatewayDate: new Date('2026-05-02T10:00:00Z'), isRenewal: false, alreadyPaid: true, currentDueDate: '2028-01-31', now })).toBe('2028-01-31');
        });

        it('counts a December reference paid in January once', () => {
            expect(iso({ gatewayDate: new Date('2027-01-03T10:00:00Z'), isRenewal: true, alreadyPaid: false, currentDueDate: '2027-01-31', now })).toBe('2028-01-31');
        });
    });

    describe('determineMemberStatus', () => {
        const quotaDate = '2025-01-31';

        it('should return "expirado" if 1 day past due', () => {
            const feb1 = new Date('2025-02-01'); // 1 day late
            const status = determineMemberStatus('pendente', quotaDate, false, feb1);
            expect(status).toBe('expirado');
        });

        it('should remain "pago" if paid', () => {
            const feb1 = new Date('2025-02-01');
            const status = determineMemberStatus('pago', quotaDate, true, feb1);
            expect(status).toBe('pago');
        });
    });

    describe('getNextMemberNumber', () => {
        it('ignores pending non-member placeholders when calculating the next member number', async () => {
            const rows = [
                { numero_socio: '139', is_membro: true, estado_quota: 'pago' },
                { numero_socio: '140', is_membro: false, estado_quota: 'pendente' },
                { numero_socio: '141', is_membro: false, estado_quota: 'pendente' },
                { numero_socio: '142', is_membro: false, estado_quota: 'pendente' },
            ];

            const supabase = {
                from: () => ({
                    select: () => ({
                        not: () => ({
                            order: () => ({
                                range: async (from: number, to: number) => ({
                                    data: rows.slice(from, to + 1),
                                    error: null,
                                }),
                            }),
                        }),
                    }),
                }),
            };

            await expect(getNextMemberNumber(supabase as any)).resolves.toBe(140);
        });

        it('keeps existing official numbers reserved even if access is no longer active', async () => {
            const rows = [
                { numero_socio: '139', is_membro: true, estado_quota: 'pago' },
                { numero_socio: '140', is_membro: false, estado_quota: 'revogado' },
            ];

            const supabase = {
                from: () => ({
                    select: () => ({
                        not: () => ({
                            order: () => ({
                                range: async (from: number, to: number) => ({
                                    data: rows.slice(from, to + 1),
                                    error: null,
                                }),
                            }),
                        }),
                    }),
                }),
            };

            await expect(getNextMemberNumber(supabase as any)).resolves.toBe(141);
        });
    });
});
