import { describe, expect, it, vi } from 'vitest';

vi.mock('../lib/admin-notifications', () => ({ createAdminNotification: vi.fn() }));

import { handlePilgrimageSuccess, resolvePilgrimageConfirmationTimestamp } from '../lib/payment-handlers';

describe('pilgrimage payment confirmation', () => {
  it('preserves the first confirmation time on repeated paid callbacks', () => {
    expect(resolvePilgrimageConfirmationTimestamp({
      existingStatus: 'verified',
      existingVerifiedAt: '2026-07-28T12:13:24.000Z',
      now: () => new Date('2026-08-09T20:41:45.000Z'),
    })).toBe('2026-07-28T12:13:24.000Z');
  });

  it('uses the current instant for the first confirmation', () => {
    expect(resolvePilgrimageConfirmationTimestamp({
      existingStatus: 'pending',
      existingVerifiedAt: null,
      now: () => new Date('2026-08-17T10:35:00.000Z'),
    })).toBe('2026-08-17T10:35:00.000Z');
  });
});

describe('method saved when a pilgrimage payment is confirmed', () => {
  async function confirm(existingMethod: string, metadata: Record<string, unknown>, method = 'reduniq') {
    const saved: Record<string, unknown>[] = [];
    const supabaseServer = {
      rpc: async () => ({ error: null }),
      from: (table: string) => {
        const answer = table === 'bookings'
          ? { data: { id: 'b1', user_id: 'u1', total_amount: 1000, paid_amount: 0, pilgrimage: { deposit_value: 500 } }, error: null }
          : { data: { method: existingMethod, processing_fee_amount: 7, status: 'pending', verified_at: null }, error: null };
        const query = {
          select: () => query,
          eq: () => query,
          update: () => query,
          single: async () => answer,
          maybeSingle: async () => answer,
          upsert: async (row: Record<string, unknown>) => { saved.push(row); return { error: null }; },
          then: (done: (value: unknown) => unknown) => Promise.resolve({ data: [{ amount: 350, status: 'verified' }], error: null }).then(done),
        };
        return query;
      },
    };
    await handlePilgrimageSuccess({
      supabaseServer: supabaseServer as never,
      amountCents: 35000, currency: 'EUR', paymentReference: 'token', externalReference: 'pil-1', method,
      metadata: { booking_id: 'b1', ...metadata },
    });
    return saved[0];
  }

  it('replaces the checkout guess with what Reduniq confirmed, and nothing else', async () => {
    const row = await confirm('reduniq_card', { reduniqSolution: '110', reduniqTransactionId: 's2ABCDEFGHIJKLMNOP12' });
    expect(row).toMatchObject({ method: 'reduniq_mbway', amount: 350, processing_fee_amount: 7, status: 'verified', external_reference: 'pil-1' });
  });
  it('keeps a confirmed method when a later callback does not bring it', async () => {
    expect((await confirm('reduniq_mbway', { reduniqTransactionId: 's2ABCDEFGHIJKLMNOP12' })).method).toBe('reduniq_mbway');
    expect((await confirm('reduniq', {})).method).toBe('reduniq');
  });
  it('ignores Reduniq details on payments that came another way', async () => {
    expect((await confirm('stripe', { reduniqSolution: '110' }, 'stripe_checkout')).method).toBe('stripe_checkout');
  });
});
