import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  from: vi.fn(),
  rpc: vi.fn(),
  assess: vi.fn(),
  audit: vi.fn(),
}));

vi.mock('../lib/ledger/server', () => ({
  db: () => ({ from: mocks.from, rpc: mocks.rpc }),
  requireAdmin: async () => ({ ok: true, email: 'admin@example.com' }),
}));
vi.mock('../lib/ledger/invoice-assessment', () => ({ assessInvoice: mocks.assess }));
vi.mock('../lib/ledger/aliases', () => ({ learnCounterparty: async () => undefined, forgetConfirmation: async () => undefined }));
vi.mock('../lib/ledger/factpt-mirror', () => ({ findMirrorAmount: async () => null }));
vi.mock('../lib/ledger/finish-confirmed', () => ({ stopClosingWhenInvoiced: async () => undefined }));
vi.mock('../lib/admin-audit', () => ({ logAdminAudit: mocks.audit }));

import { PATCH } from '../app/api/admin/contabilidade/movimentos/[id]/route';

const id = '11111111-1111-4111-8111-111111111111';
const context = { params: Promise.resolve({ id }) };
const movement = {
  id, amount: 50, booking_date: '2026-10-18', counterparty_name: 'Maria Helena Costa',
  status: 'suggested', category_code: null, needs_document: false, paper_document: false,
};
const assessment = { issued: null, pending: null, ambiguous: false, nearbyIssuedCount: 0 };

function request(body: unknown) {
  return new Request(`http://localhost/api/admin/contabilidade/movimentos/${id}`, {
    method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
}

let links: Record<string, unknown>[] | null = null;

beforeEach(() => {
  links = null;
  vi.clearAllMocks();
  mocks.assess.mockResolvedValue(assessment);
  mocks.rpc.mockResolvedValue({ error: null });
  mocks.audit.mockResolvedValue(undefined);
  mocks.from.mockImplementation((table: string) => {
    const chain = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      in: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({ data: movement, error: null }),
      then: (resolve: (value: unknown) => unknown) => resolve({ data: table === 'factpt_documents' ? [] : table === 'bank_transaction_links' ? links : null, error: null }),
    };
    return chain;
  });
});

describe('ledger approval invoice guard', () => {
  it('blocks a pending site payment before any ledger write', async () => {
    mocks.assess.mockResolvedValue({ ...assessment, pending: { type: 'donation', id: 'payment-1' } });
    const response = await PATCH(request({ action: 'approve', categoryCode: 'doacao', invoiceRef: 'FR 2026D/1234' }), context);
    expect(response.status).toBe(409);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it('rejects a FR from the wrong series', async () => {
    const response = await PATCH(request({ action: 'approve', categoryCode: 'quota', invoiceRef: 'FR 2026D/1234' }), context);
    expect(response.status).toBe(400);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it('links the unique existing app FR without requesting a new one', async () => {
    mocks.assess.mockResolvedValue({ ...assessment, issued: { id: 'doc-1', number: 'FR 2026D/1234' }, nearbyIssuedCount: 1 });
    const response = await PATCH(request({ action: 'approve', categoryCode: 'doacao' }), context);
    expect(response.status).toBe(200);
    expect(mocks.rpc).toHaveBeenCalledWith('ledger_approve_movement', {
      p_transaction_id: id,
      p_category_code: 'doacao',
      p_invoice_ref: 'FR 2026D/1234',
      p_invoice_method: 'rule',
      p_actor: 'admin@example.com',
    });
  });

  it('requires explicit review when another app FR has a nearby amount and date', async () => {
    mocks.assess.mockResolvedValue({ ...assessment, nearbyIssuedCount: 1 });
    const response = await PATCH(request({ action: 'approve', categoryCode: 'doacao', invoiceRef: 'FR 2026D/1234' }), context);
    expect(response.status).toBe(409);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it('never closes a split movement with a single FR', async () => {
    links = [{ target_type: 'donation', target_id: 'd', amount: 25 }, { target_type: 'quota', target_id: 'q', amount: 25 }];
    const refused = await PATCH(request({ action: 'approve', categoryCode: 'doacao', invoiceRef: 'FR 2026D/9' }), context);
    expect(refused.status).toBe(409);
    expect(mocks.rpc).not.toHaveBeenCalled();
    expect((await PATCH(request({ action: 'close_split' }), context)).status).toBe(200);
    expect(mocks.rpc).toHaveBeenCalledWith('ledger_approve_split_movement', { p_transaction_id: id, p_actor: 'admin@example.com' });
  });
});
