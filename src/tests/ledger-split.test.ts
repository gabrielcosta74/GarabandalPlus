import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  from: vi.fn(), rpc: vi.fn(), gate: vi.fn(), conflict: vi.fn(), mirror: vi.fn(), audit: vi.fn(), member: vi.fn(),
}));
vi.mock('server-only', () => ({}));
vi.mock('../lib/ledger/server', () => ({
  db: () => ({ from: mocks.from, rpc: mocks.rpc }),
  requireAdmin: async () => ({ ok: true, email: 'admin@example.com', userId: '33333333-3333-4333-8333-333333333333' }),
}));
vi.mock('../lib/ledger/donation-issue', () => ({ splitGate: mocks.gate, clientConflict: mocks.conflict }));
vi.mock('../lib/ledger/factpt-mirror', () => ({ syncFactptMirror: mocks.mirror }));
vi.mock('../lib/ledger/split-members', () => ({ findMember: mocks.member, membersForPayer: vi.fn(), searchMembers: vi.fn() }));
vi.mock('../lib/admin-audit', () => ({ logAdminAudit: mocks.audit }));

import { POST } from '../app/api/admin/contabilidade/movimentos/[id]/dividir/route';
import { categoryShares, donationShare, feeYears, partState, splitPartsOf } from '../lib/ledger/split';

const id = '11111111-1111-4111-8111-111111111111';
const memberId = '22222222-2222-4222-8222-222222222222';
const context = { params: Promise.resolve({ id }) };
const payer = { name: 'Ana Costa', email: 'ana@example.com', nif: '', address: 'Rua 1', zip: '1000-001', city: 'Lisboa', country: 'PT' };
const valid = { memberId, quotaAmount: 25, quotaYear: 2027, payer };
const post = (body: unknown) => POST(new Request(`http://localhost/x/${id}`, {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
}), context);
const movement = (status = 'unreviewed') => mocks.from.mockImplementation(() => ({
  select: () => ({ eq: () => ({ maybeSingle: async () => ({
    data: { id, amount: '100.00', booking_date: '2026-12-21', counterparty_name: 'Ana Costa', status, account_id: 'a' }, error: null,
  }) }) }),
}));

beforeEach(() => {
  vi.clearAllMocks();
  movement();
  mocks.gate.mockResolvedValue({ available: true, blockedReason: null, nearbyManual: [] });
  mocks.rpc.mockResolvedValue({ data: { donation_id: 'd', quota_id: 'q' }, error: null });
  mocks.conflict.mockResolvedValue(null);
  mocks.mirror.mockResolvedValue({ pages: 2, documents: 40, clients: 0 });
  mocks.member.mockResolvedValue({ id: memberId, name: 'Ana Costa', nextFee: '2027-01-31' });
});

describe('split rules', () => {
  const links = [
    { target_type: 'quota', target_id: 'q', amount: '25.00', label: 'Quota 2027' },
    { target_type: 'donation', target_id: 'd', amount: '75.00', label: 'Doação' },
    { target_type: 'factpt_document', target_id: 'FR 2026D/1', amount: '75.00', label: null },
  ];

  it('sees a split only when a movement paid two things', () => {
    expect(splitPartsOf(links)).toMatchObject([{ kind: 'donation', amount: 75 }, { kind: 'quota', amount: 25 }]);
    expect(splitPartsOf([links[1], links[2]])).toBeNull();
  });

  it('gives each category its own part, and never loses money if the parts do not add up', () => {
    const whole = { amount: 100, category_code: 'doacao' };
    expect(categoryShares(whole, splitPartsOf(links))).toEqual([{ category: 'doacao', amount: 75 }, { category: 'quota', amount: 25 }]);
    expect(categoryShares(whole, null)).toEqual([{ category: 'doacao', amount: 100 }]);
    expect(categoryShares({ ...whole, amount: 90 }, splitPartsOf(links))).toEqual([{ category: 'doacao', amount: 90 }]);
  });

  it('computes the donation as the rest, in cents', () => {
    expect(donationShare(100, 25)).toBe(75);
    expect(donationShare(100.1, 25.05)).toBe(75.05);
    for (const wrong of [0, -5, 100, 120, 25.005, Number.NaN]) expect(donationShare(100, wrong)).toBeNull();
  });

  it('offers only the years still unpaid', () => {
    expect(feeYears('2026-12-21', '2027-01-31')).toEqual({ years: [2027], suggested: 2027 });
    expect(feeYears('2026-12-21', '2026-01-31')).toEqual({ years: [2026, 2027], suggested: 2026 });
    expect(feeYears('2026-12-21', '2028-01-31')).toEqual({ years: [], suggested: null });
  });

  it('tells an FR on its way from one that needs the admin', () => {
    expect(partState({ factpt_number: 'FR 2026Q/1', status: 'issued' })).toEqual({ invoiceRef: 'FR 2026Q/1', state: 'issued' });
    expect(partState({ factpt_number: null, status: 'pending' }).state).toBe('processing');
    expect(partState({ factpt_number: null, status: 'failed' }).state).toBe('failed');
    expect(partState(null).state).toBe('failed');
  });
});

describe('splitting through the admin', () => {
  it('registers both parts in one call, after reading FACT.pt', async () => {
    expect((await post(valid)).status).toBe(200);
    expect(mocks.rpc).toHaveBeenCalledTimes(1);
    expect(mocks.rpc).toHaveBeenCalledWith('ledger_register_split_transfer', expect.objectContaining({
      p_transaction_id: id, p_donation_amount: 75, p_quota_amount: 25, p_member_id: memberId, p_quota_year: 2027,
    }));
    expect(mocks.gate).toHaveBeenCalledWith(expect.anything(), { donationAmount: 75, quotaAmount: 25, memberName: 'Ana Costa' });
    expect(mocks.mirror.mock.invocationCallOrder[0]).toBeLessThan(mocks.gate.mock.invocationCallOrder[0]);
  });

  it.each([
    ['fiscal data is missing', { ...valid, payer: { ...payer, city: '' } }, 400],
    ['the fee takes everything', { ...valid, quotaAmount: 100 }, 400],
    ['the fee is text', { ...valid, quotaAmount: '25' }, 400],
    ['the year is already paid', { ...valid, quotaYear: 2026 }, 409],
  ])('registers nothing when %s', async (_name, body, status) => {
    expect((await post(body)).status).toBe(status);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it('registers nothing when FACT.pt cannot be read, an FR exists or the client would clash', async () => {
    mocks.mirror.mockRejectedValueOnce(new Error('timeout'));
    expect((await post(valid)).status).toBe(503);
    mocks.gate.mockResolvedValueOnce({ available: false, blockedReason: 'Quota: já existe uma FR', nearbyManual: [] });
    expect((await post(valid)).status).toBe(409);
    mocks.conflict.mockResolvedValueOnce({ name: 'Ana Costa' });
    expect((await post(valid)).status).toBe(409);
    movement('reconciled');
    expect((await post(valid)).status).toBe(409);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it('asks the admin to rule out a manual FR with the same amount', async () => {
    mocks.gate.mockResolvedValue({ available: true, blockedReason: null, nearbyManual: ['FR 2026Q/9'] });
    const refused = await post(valid);
    expect(refused.status).toBe(409);
    expect((await refused.json()).nearbyManual).toEqual(['FR 2026Q/9']);
    expect((await post({ ...valid, acknowledgeManual: true })).status).toBe(200);
  });
});
