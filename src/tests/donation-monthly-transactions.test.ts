import { describe, expect, it } from 'vitest';
import { monthlyTransactions, type MonthlyChargeRow } from '../lib/donation-monthly-transactions';

const sub = {
  id: 'sub', status: 'active', amount_cents: 100, locale: 'pt', card: { brand: 'mastercard', suffix: '2270', expires: '01/30' },
  cancel_requested_at: null, cancelled_by: null, next_charge_on: '2027-01-27', last_error: null,
};
const charge = (donation: string, kind: string, paid: string, over: Partial<typeof sub> | Record<string, unknown> = {}): MonthlyChargeRow => ({
  subscription_id: 'sub', donation_id: donation, kind, transaction_id: `tx-${donation}`, paid_at: paid,
  donation_subscriptions: { ...sub, ...over } as MonthlyChargeRow['donation_subscriptions'],
});

describe('donativos mensais nas Transações', () => {
  it('mostra o cartão, o estado e o id da Reduniq', () => {
    const info = monthlyTransactions([charge('a', 'checkout', '2026-12-27T18:55:52Z', { status: 'cancelled', cancelled_by: 'donor', cancel_requested_at: '2026-12-27T18:56:15Z' })]).get('a');
    expect(info).toMatchObject({
      card: 'Mastercard final 2270', cardBrand: 'mastercard', cardLast4: '2270', cardExpires: '01/30', monthNumber: 1, paidMonths: ['2026-12'], state: 'Cancelado pelo doador', how: 'Primeiro pagamento',
      nextChargeOn: null, transactionId: 'tx-a', gatewayDescription: 'Donativo mensal',
    });
  });

  it('distingue o primeiro pagamento das cobranças automáticas, venham por que ordem vierem', () => {
    const infos = monthlyTransactions([charge('b', 'renewal', '2027-01-27T09:00:00Z'), charge('a', 'checkout', '2026-12-27T18:55:52Z')]);
    expect(infos.get('a')).toMatchObject({ how: 'Primeiro pagamento', state: 'Ativo', nextChargeOn: '2027-01-27' });
    expect(infos.get('b')).toMatchObject({ how: 'Cobrança automática', monthNumber: 2, paidMonths: ['2026-12', '2027-01'], card: 'Mastercard final 2270' });
  });

  it('não atribui o cartão novo aos pagamentos feitos com o antigo', () => {
    const infos = monthlyTransactions([
      charge('a', 'checkout', '2026-10-27T10:00:00Z'), charge('b', 'renewal', '2026-11-27T10:00:00Z'), charge('c', 'checkout', '2026-12-30T10:00:00Z'),
    ]);
    expect([infos.get('a')!.card, infos.get('b')!.card, infos.get('c')!.card]).toEqual([null, null, 'Mastercard final 2270']);
    expect(infos.get('c')!.how).toBe('Pago pelo doador');
  });
});
