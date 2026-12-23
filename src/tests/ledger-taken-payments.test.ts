import { beforeEach, describe, expect, it, vi } from 'vitest';

type Row = Record<string, string | null>;
const tables = vi.hoisted(() => ({ rows: {} as Record<string, Record<string, string | null>[]> }));

vi.mock('server-only', () => ({}));
vi.mock('../lib/ledger/server', () => ({
  db: () => ({
    from(table: string) {
      let rows: Row[] = tables.rows[table] || [];
      const query = {
        select() { return query; },
        eq(column: string, value: string) { rows = rows.filter(row => row[column] === value); return query; },
        in(column: string, values: string[]) { rows = rows.filter(row => values.includes(String(row[column]))); return query; },
        then(resolve: (value: unknown) => void) { resolve({ data: rows, error: null }); },
      };
      return query;
    },
  }),
}));

import { findTakenPilgrimagePayments } from '../lib/ledger/taken-payments';

const document = (source_id: string, factpt_number: string | null) =>
  ({ environment: 'production', source_table: 'pilgrimage_payments', source_id, factpt_number });

beforeEach(() => {
  tables.rows = {
    factpt_documents: [document('november', 'FR 2026D/1306'), document('december', 'FR 2026D/1384'), document('waiting', null)],
    bank_transaction_links: [],
  };
});

describe('payments already used by a bank movement', () => {
  it('counts a payment whose movement holds only the FR number', async () => {
    tables.rows.bank_transaction_links = [{ target_type: 'factpt_document', target_id: 'FR 2026D/1306' }];
    const taken = await findTakenPilgrimagePayments(['november', 'december', 'waiting']);
    expect([...taken]).toEqual(['november']);
  });

  it('counts a payment linked directly', async () => {
    tables.rows.bank_transaction_links = [{ target_type: 'pilgrimage_payment', target_id: 'december' }];
    expect([...await findTakenPilgrimagePayments(['november', 'december'])]).toEqual(['december']);
  });

  it('leaves free payments free', async () => {
    expect((await findTakenPilgrimagePayments(['november', 'december', 'waiting'])).size).toBe(0);
    expect((await findTakenPilgrimagePayments([])).size).toBe(0);
  });
});
