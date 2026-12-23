import { describe, expect, it } from 'vitest';

import { closeReady, matchClose, railFit, readClose, selectionFits, type SitePayment } from '../lib/ledger/terminal-close';

const NATIONAL = 's2AbCdEfGhIjKlMnOpQr';
const CARD = '7919166182966085303848';
const PIX = '6da06ac6-397e-4e95-9751-2af3295be102';

let next = 0;
const payment = (amount: number, over: Partial<SitePayment> = {}): SitePayment => {
  next += 1;
  return {
    id: `p${next}`, kind: 'doacao', name: `Pessoa ${next}`, amount, paidOn: '2026-10-13',
    declaredMethod: null, transactionId: null, invoiceRef: `FR 2026D/${next}`, ...over,
  };
};
const mbway = { rail: 'mbway' as const, paidOn: '2026-10-13' };

describe('readClose', () => {
  it('reads the rail and the day the money was paid', () => {
    expect(readClose('FECHO TPA         01683607 075 230002314429069', '2026-10-14')).toEqual({ rail: 'mbway', paidOn: '2026-10-13' });
    expect(readClose('FECHO TPA 01683607 001', '2026-12-01')).toEqual({ rail: 'mbway', paidOn: '2026-11-30' });
    expect(readClose('FECHO P.SERV.  202610141-44690', '2026-10-17')).toEqual({ rail: 'multibanco', paidOn: '2026-10-14' });
    expect(readClose('COMISS.TPA 01683607 075', '2026-10-14')).toBeNull();
  });
});

describe('railFit', () => {
  it('trusts what is known and rules out cards and PIX', () => {
    expect(railFit({ declaredMethod: 'mbway', transactionId: null }, 'mbway')).toBe('certain');
    expect(railFit({ declaredMethod: 'reduniq_multibanco', transactionId: null }, 'mbway')).toBeNull();
    expect(railFit({ declaredMethod: 'reduniq_pix', transactionId: null }, 'mbway')).toBeNull();
    expect(railFit({ declaredMethod: 'reduniq_card', transactionId: null }, 'mbway')).toBe('possible');
    expect(railFit({ declaredMethod: 'reduniq_card', transactionId: NATIONAL }, 'multibanco')).toBe('possible');
    // The person switched on the payment page: the gateway's id wins over what was recorded.
    expect(railFit({ declaredMethod: 'mbway', transactionId: CARD }, 'mbway')).toBeNull();
    expect(railFit({ declaredMethod: 'card', transactionId: NATIONAL }, 'mbway')).toBe('possible');
    expect(railFit({ declaredMethod: 'reduniq_card', transactionId: PIX }, 'mbway')).toBeNull();
  });
});

describe('matchClose', () => {
  it('finds one person who paid the whole day in two payments', () => {
    const a = payment(173.92, { kind: 'peregrinacao', declaredMethod: 'reduniq_card', transactionId: NATIONAL });
    const b = payment(512, { kind: 'peregrinacao', declaredMethod: 'reduniq_card', transactionId: NATIONAL });
    // Same amount, same day, but by card: it arrives in the UNICRE settlement.
    const card = payment(512, { kind: 'peregrinacao', declaredMethod: 'reduniq_card', transactionId: CARD });
    const close = matchClose(685.92, mbway, [a, b, card]);
    expect(close.state).toBe('matched');
    expect(close.payments.map(row => row.id)).toEqual([a.id, b.id]);
    expect(closeReady(close)).toBe(true);
  });

  it('prefers what is known to be MB WAY over a payment of unknown method', () => {
    const known = payment(25, { kind: 'quota', declaredMethod: 'reduniq_mbway' });
    const unknown = payment(25, { kind: 'quota', declaredMethod: 'reduniq_card' });
    expect(matchClose(25, mbway, [unknown, known]).payments.map(row => row.id)).toEqual([known.id]);
  });

  it('never decides between two equal payments', () => {
    const close = matchClose(25, mbway, [payment(25), payment(25)]);
    expect(close.state).toBe('choose');
    expect(close.payments).toHaveLength(2);
    expect(closeReady(close)).toBe(false);
  });

  it('asks when nothing adds up, and ignores other days', () => {
    expect(matchClose(60, mbway, [payment(50)]).state).toBe('choose');
    expect(matchClose(50, mbway, [payment(50, { paidOn: '2026-10-12' })])).toMatchObject({ state: 'choose', payments: [] });
    // Known MB WAY payments above the total mean something else is wrong.
    expect(matchClose(10, mbway, [payment(25, { declaredMethod: 'mbway' }), payment(10)]).state).toBe('choose');
  });

  it('is not ready while one payment has no FR', () => {
    const close = matchClose(9.99, mbway, [payment(9.99, { invoiceRef: null })]);
    expect(close.state).toBe('matched');
    expect(closeReady(close)).toBe(false);
  });

  it('adds in cents and stays fast on a busy day', () => {
    expect(matchClose(0.3, mbway, [payment(0.1), payment(0.2)]).state).toBe('matched');
    const start = Date.now();
    matchClose(999.99, mbway, Array.from({ length: 40 }, (_, index) => payment(20 + index)));
    expect(Date.now() - start).toBeLessThan(1000);
  });
});

describe('selectionFits', () => {
  it('needs the exact total and an FR on every payment', () => {
    expect(selectionFits(75, [payment(50), payment(25)])).toBe(true);
    expect(selectionFits(75, [payment(50)])).toBe(false);
    expect(selectionFits(50, [payment(50, { invoiceRef: null })])).toBe(false);
    expect(selectionFits(0, [])).toBe(false);
  });
});
