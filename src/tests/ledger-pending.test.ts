import { describe, expect, it } from 'vitest';

import { pendingOf } from '../components/admin/contabilidade/pending';
import type { LedgerMovement } from '../components/admin/contabilidade/types';

const movement = (patch: Partial<LedgerMovement>) => ({
  amount: 50, status: 'reconciled', categoryCode: 'doacao', suggestedCategoryCode: null, needsDocument: false,
  paperDocument: false, documentCount: 0, invoiceRefs: [], kind: 'other', ...patch,
}) as LedgerMovement;

describe('pendingOf', () => {
  it('gives each movement one reason', () => {
    expect(pendingOf(movement({}))).toBe('invoice');
    expect(pendingOf(movement({ invoiceRefs: ['FR 2026D/1'] }))).toBeNull();
    expect(pendingOf(movement({ status: 'suggested', appInvoiceRef: 'FR 2026D/1' }))).toBe('confirm');
    expect(pendingOf(movement({ amount: -10, categoryCode: null, needsDocument: true }))).toBe('document');
    expect(pendingOf(movement({ amount: -10, categoryCode: null, needsDocument: true, paperDocument: true }))).toBeNull();
    expect(pendingOf(movement({ amount: -10, categoryCode: null, status: 'unreviewed' }))).toBe('confirm');
    expect(pendingOf(movement({ status: 'ignored' }))).toBeNull();
  });
});
