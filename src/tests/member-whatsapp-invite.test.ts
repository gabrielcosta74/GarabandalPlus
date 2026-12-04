import { describe, expect, it, vi } from 'vitest';
import { getMemberWhatsAppInvite } from '../app/thank-you/member-whatsapp-action';
import { MEMBER_WHATSAPP_INVITE_URLS } from '../lib/member-whatsapp-invite';
import { createSupabaseServer } from '../lib/supabase-server';

vi.mock('../lib/supabase-server', () => ({ createSupabaseServer: vi.fn() }));

function mockMembership({ signedIn, active, paidFees }: { signedIn: boolean; active: boolean; paidFees: number }) {
  const member = {
    is_membro: active,
    estado_quota: active ? 'pago' : 'pendente',
  };
  const memberQuery = {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    maybeSingle: vi.fn().mockResolvedValue({ data: member, error: null }),
  };
  const feesQuery = {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    limit: vi.fn().mockResolvedValue({ data: Array.from({ length: paidFees }, (_, id) => ({ id })), error: null }),
  };
  const client = {
    auth: { getUser: vi.fn().mockResolvedValue({ data: { user: signedIn ? { id: 'membro-1' } : null }, error: null }) },
    from: vi.fn((table: string) => table === 'membros' ? memberQuery : feesQuery),
  };
  vi.mocked(createSupabaseServer).mockResolvedValue(client as unknown as Awaited<ReturnType<typeof createSupabaseServer>>);
  return { client, memberQuery, feesQuery };
}

describe('new member WhatsApp group invite', () => {
  it('returns the invite for a signed-in member with exactly one paid fee', async () => {
    const { memberQuery, feesQuery } = mockMembership({ signedIn: true, active: true, paidFees: 1 });

    await expect(getMemberWhatsAppInvite()).resolves.toBe(MEMBER_WHATSAPP_INVITE_URLS.pt);
    await expect(getMemberWhatsAppInvite('en')).resolves.toBe(MEMBER_WHATSAPP_INVITE_URLS.en);
    expect(memberQuery.eq).toHaveBeenCalledWith('id', 'membro-1');
    expect(feesQuery.eq).toHaveBeenCalledWith('user_id', 'membro-1');
    expect(feesQuery.eq).toHaveBeenCalledWith('estado', 'pago');
  });

  it.each([
    { active: true, paidFees: 2 },
    { active: true, paidFees: 0 },
    { active: false, paidFees: 1 },
    { active: false, paidFees: 0 },
  ])('withholds the invite outside the first confirmed payment %#', async ({ active, paidFees }) => {
    mockMembership({ signedIn: true, active, paidFees });
    await expect(getMemberWhatsAppInvite()).resolves.toBeNull();
  });

  it('checks authentication before querying any membership data', async () => {
    const { client } = mockMembership({ signedIn: false, active: true, paidFees: 1 });

    await expect(getMemberWhatsAppInvite()).resolves.toBeNull();
    expect(client.from).not.toHaveBeenCalled();
  });
});
