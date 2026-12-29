import { describe, expect, it } from 'vitest';
import { paidQuotas, readQuota, type QuotaPayment } from '../lib/quota-view';

const member = { is_membro: true, estado_quota: 'pago', proxima_quota: '2027-01-31', tipo_subscricao: 'regular', numero_socio: '12' };
const on = (day: string) => new Date(`${day}T12:00:00Z`);

describe('readQuota', () => {
  it('opens the renewal on 1 December and covers the following year', () => {
    expect(readQuota(member, on('2026-11-30'))).toMatchObject({ kind: 'current', canPay: false });
    const open = readQuota(member, on('2026-12-29'));
    expect(open).toMatchObject({ kind: 'renew', canPay: true, year: 2027 });
    expect(open.paidUntil.toISOString().slice(0, 10)).toBe('2028-01-31');
  });
  it('still covers the due day and is late the day after', () => {
    expect(readQuota(member, on('2027-01-31')).kind).toBe('renew');
    expect(readQuota(member, on('2027-02-01'))).toMatchObject({ kind: 'late', canPay: true, year: 2027 });
  });
  it('lets a former member and a new account pay, and never a founder', () => {
    expect(readQuota({ ...member, is_membro: false, estado_quota: 'expirado', proxima_quota: '2026-01-31' }, on('2026-12-29'))).toMatchObject({ kind: 'late', year: 2026 });
    expect(readQuota({ is_membro: false, estado_quota: "'pendente'" }, on('2026-12-29'))).toMatchObject({ kind: 'first', canPay: true });
    expect(readQuota({ ...member, tipo_subscricao: 'fundador', proxima_quota: null }, on('2026-12-29'))).toMatchObject({ kind: 'founder', canPay: false });
  });
});

describe('paidQuotas', () => {
  const row = (id: string, data_pagamento: string, extra: Partial<QuotaPayment> = {}): QuotaPayment =>
    ({ id, valor: 25, metodo_pagamento: 'PIX', estado: 'pago', data_pagamento, ...extra });
  it('gives each payment its year, newest first, and hides placeholder dates', () => {
    const list = paidQuotas([
      row('d', '2026-12-10'), row('c', '2026-01-01'), row('a', '2025-03-04'),
      row('x', '2026-12-01', { estado: 'pendente' }), row('y', '2026-12-02', { estado: 'failed' }),
    ]);
    expect(list.map((item) => [item.id, item.year, item.paidOn !== null])).toEqual([['d', 2027, true], ['c', 2026, false], ['a', 2025, true]]);
  });
  it('trusts the renewal note and the recorded year', () => {
    expect(paidQuotas([row('a', '2026-12-10', { notes: '[renewal]' })])[0].year).toBe(2027);
    expect(paidQuotas([row('a', '2026-12-10')])[0].year).toBe(2026);
    expect(paidQuotas([row('a', '2026-12-10', { quota_year: 2027 })])[0].year).toBe(2027);
  });
});
