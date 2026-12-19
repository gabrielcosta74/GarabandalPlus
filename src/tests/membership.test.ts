import { describe, it, expect } from 'vitest';
import { calculateNextQuotaDate, determineMemberStatus, resolveQuotaDateAfterPayment } from '../lib/membership-logic';
import { getNextMemberNumber } from '../lib/membership-db';

describe('Membership Logic', () => {

    describe('calculateNextQuotaDate', () => {
        it('should return Jan 31st of NEXT year if paying in January', () => {
            const jan15 = new Date('2025-01-15T12:00:00Z');
            const result = calculateNextQuotaDate(jan15);
            expect(result.toISOString().slice(0, 10)).toBe('2026-01-31');
        });

        it.each([
            ['2026-11-30T23:59:59Z', '2027-01-31'],
            ['2026-12-01T00:00:00Z', '2028-01-31'],
            ['2026-12-31T23:59:59Z', '2028-01-31'],
            ['2027-01-01T00:00:00Z', '2028-01-31'],
            ['2027-01-31T12:00:00Z', '2028-01-31'],
            ['2027-02-01T00:00:00Z', '2028-01-31'],
        ])('payment at %s is valid until %s', (paidAt, dueDate) => {
            expect(calculateNextQuotaDate(new Date(paidAt)).toISOString().slice(0, 10)).toBe(dueDate);
        });
    });

    describe('resolveQuotaDateAfterPayment', () => {
        const iso = (input: Parameters<typeof resolveQuotaDateAfterPayment>[0]) =>
            resolveQuotaDateAfterPayment(input).toISOString().slice(0, 10);
        const now = new Date('2026-12-19T12:00:00Z');

        it('renews for another year in December, and only once when confirmed again', () => {
            const first = iso({ alreadyPaid: false, recordedDate: '2026-12-19', currentDueDate: '2027-01-31', now });
            expect(first).toBe('2028-01-31');
            expect(iso({ alreadyPaid: true, recordedDate: '2026-12-19', currentDueDate: first, now })).toBe('2028-01-31');
        });

        it('does not give a free year when an old payment is confirmed again in December', () => {
            expect(iso({ alreadyPaid: true, recordedDate: '2026-10-05', currentDueDate: '2027-01-31', now })).toBe('2027-01-31');
        });

        it('does not shorten a renewed fee when an old payment is confirmed again', () => {
            expect(iso({ gatewayDate: new Date('2026-05-02T10:00:00Z'), alreadyPaid: true, currentDueDate: '2028-01-31', now })).toBe('2028-01-31');
        });

        it('keeps January 2027 for payments confirmed before the December rule', () => {
            expect(iso({ gatewayDate: new Date('2026-12-05T10:00:00Z'), alreadyPaid: true, currentDueDate: '2027-01-31', now })).toBe('2027-01-31');
        });

        it('counts a reference created in November from the day it is paid', () => {
            expect(iso({ alreadyPaid: false, recordedDate: '2026-11-29', currentDueDate: '2026-01-31', now })).toBe('2028-01-31');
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
