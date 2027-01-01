import { describe, expect, it } from 'vitest';

import { loadFactPtSourceSnapshot } from '../lib/factpt/source-snapshots';

/** A donation registered on `created`, approved on `approved`, with these bank movements linked. */
const paidOn = async (created: string, approved: string, movements: string[], method = 'bank_transfer') => {
  const filters: Array<[string, string, unknown]> = [];
  const rows: Record<string, unknown> = {
    donations: {
      id: 'd1', method, donor_name: 'Ana', donor_email: 'ana@example.test', amount_cents: 5000,
      created_at: created, updated_at: approved, metadata: {},
    },
    bank_transaction_links: movements.map((_, index) => ({ bank_transaction_id: `m${index}` })),
    bank_transactions: movements.map((booking_date) => ({ booking_date })),
  };
  const db = {
    from(table: string) {
      const builder = {
        select: () => builder,
        eq(column: string, value: unknown) { filters.push([table, column, value]); return builder; },
        in: () => builder,
        maybeSingle: async () => ({ data: rows[table], error: null }),
        then: (done: (value: unknown) => unknown) => Promise.resolve({ data: rows[table], error: null }).then(done),
      };
      return builder;
    },
  };
  const snapshot = await loadFactPtSourceSnapshot(db as never, 'donation', 'd1', 'donations');
  return { date: snapshot.paymentDate, filters };
};

describe('data de uma transferência na FR', () => {
  it('usa o dia em que o dinheiro entrou no banco', async () => {
    const { date, filters } = await paidOn('2026-12-31T20:00:00Z', '2027-01-05T10:00:00Z', ['2027-01-04']);
    expect(date).toBe('2027-01-04');
    expect(filters).toContainEqual(['bank_transaction_links', 'target_type', 'donation']);
    expect((await paidOn('2027-01-05T10:00:00Z', '2027-01-05T10:00:00Z', ['2026-12-31'])).date).toBe('2026-12-31');
  });

  it('sem movimento ligado, o que foi registado no ano anterior fica nesse ano', async () => {
    expect((await paidOn('2026-12-31T12:08:00Z', '2027-01-02T10:00:00Z', [])).date).toBe('2026-12-31');
    expect((await paidOn('2027-01-02T12:00:00Z', '2027-01-03T10:00:00Z', [])).date).toBe('2027-01-03');
  });

  it('não muda os pagamentos pela Reduniq', async () => {
    expect((await paidOn('2026-12-31T23:59:00Z', '2027-01-01T00:02:00Z', ['2026-12-31'], 'stripe_card')).date).toBe('2027-01-01');
  });
});
