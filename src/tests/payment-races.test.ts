import { describe, expect, it, vi } from 'vitest';

vi.mock('../lib/email', () => ({}));
vi.mock('../lib/email-notifications', () => ({ ensureNotificationRecord: async () => ({ shouldSend: false }), markNotificationSent: vi.fn() }));
vi.mock('../lib/admin-notifications', () => ({ createAdminNotification: vi.fn() }));

import { handlePaymentFailedOrCanceled } from '../lib/payment-handlers';
import { markFailed } from '../lib/reduniq-reconcile';
import { processPaidStoreOrder } from '../lib/store-orders';

/** One row per table. Filters really apply, so a write that no longer matches changes nothing. */
function database(rows: Record<string, any>) {
  const rpc = vi.fn(async () => ({ data: true, error: null }));
  const from = (table: string) => {
    const tests: ((row: any) => boolean)[] = [];
    let patch: any = null;
    const run = () => {
      const row = rows[table];
      const hit = row && tests.every((test) => test(row));
      if (hit && patch) Object.assign(row, patch);
      return hit ? { ...row } : null;
    };
    const query: any = {
      select: () => query, order: () => query, limit: () => query, is: () => query, insert: () => query, upsert: () => query,
      update: (values: any) => { patch = values; return query; },
      eq: (column: string, value: any) => { tests.push((row) => row[column] === value); return query; },
      neq: (column: string, value: any) => { tests.push((row) => row[column] !== value); return query; },
      in: (column: string, values: any[]) => { tests.push((row) => values.includes(row[column])); return query; },
      match: (values: any) => { tests.push((row) => Object.entries(values).every(([key, value]) => row[key] === value)); return query; },
      maybeSingle: async () => ({ data: run(), error: null }),
      then: (done: any, fail: any) => Promise.resolve().then(() => { const row = run(); return { data: row ? [row] : [], error: null }; }).then(done, fail),
    };
    return query;
  };
  return { from, rpc } as any;
}

describe('two confirmations at the same moment', () => {
  it('take the store credits only once and keep the order total', async () => {
    const order = { order_ref: 'o1', status: 'pending', buyer_user_id: 'u1', total_amount: 15.19, store_credits_used: 5, shipping_status: null as string | null, has_physical: true };
    const db = database({ store_orders: order });
    const settle = () => processPaidStoreOrder({ supabaseServer: db, orderRef: 'o1', amountCents: 1519, paymentProvider: 'reduniq', paymentMethod: 'reduniq' });
    await Promise.all([settle(), settle()]);
    expect(db.rpc.mock.calls.filter(([name]: any) => name === 'deduct_store_credits')).toHaveLength(1);
    expect(order).toMatchObject({ status: 'paid', total_amount: 15.19 });

    // Opening the thank-you page again must not send a shipped order back to the start.
    order.shipping_status = 'enviado';
    await settle();
    expect(order.shipping_status).toBe('enviado');
  });
});

describe('a refusal that arrives late', () => {
  const cases = [
    ['donation', 'donations', 'donation', 'status', 'pending', 'succeeded'],
    ['quota', 'pagamentos_quotas', 'membership', 'estado', 'pendente', 'pago'],
    ['pilgrimage', 'pilgrimage_payments', 'pilgrimage_payment', 'status', 'pending', 'verified'],
    ['store', 'store_orders', 'store', 'status', 'pending', 'paid'],
  ] as const;

  it.each(cases)('never undoes a paid %s', async (kind, table, type, column, waiting, paid) => {
    for (const [before, after] of [[paid, paid], [waiting, 'failed']]) {
      const refused = { id: 'x', external_reference: 'r1', order_ref: 'r1', [column]: before } as any;
      await handlePaymentFailedOrCanceled({ supabaseServer: database({ [table]: refused }), externalReference: 'r1', metadata: { type, orderRef: 'r1' } } as any, 'failed');
      expect(refused[column]).toBe(after);

      const reconciled = { id: 'x', [column]: before } as any;
      await markFailed(database({ [table]: reconciled }), { classification: 'FAILED', row: { kind, id: 'x' } } as any);
      expect(reconciled[column]).toBe(after);
    }
  });
});
