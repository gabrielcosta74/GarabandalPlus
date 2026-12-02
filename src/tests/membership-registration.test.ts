import { beforeEach, describe, expect, it, vi } from 'vitest';

import { isValidMembershipPhone, isValidMembershipPostalCode } from '../lib/membership-registration';

const mocks = vi.hoisted(() => ({
  getUser: vi.fn(),
  createCheckoutSession: vi.fn(),
}));

vi.mock('../lib/supabase', () => ({
  supabaseServer: {
    auth: { getUser: mocks.getUser },
  },
}));
vi.mock('../lib/payments', () => ({ createCheckoutSession: mocks.createCheckoutSession }));

import { POST } from '../app/api/checkout/route';

const membership = {
  amount: 25,
  type: 'membership',
  locale: 'pt',
  userId: 'member-id',
  provider: 'reduniq',
  donorName: 'Maria Exemplo',
  donorEmail: 'maria@example.com',
  donorAddress: 'Rua Principal, 1',
  donorZip: '4000-001',
  donorCity: 'Porto',
  donorCountry: 'PT',
};

const checkout = (fields: Record<string, unknown> = {}, token?: string) =>
  POST(new Request('https://example.com/api/checkout', {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: JSON.stringify({ ...membership, ...fields }),
  }));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getUser.mockResolvedValue({ data: { user: { id: membership.userId } }, error: null });
  mocks.createCheckoutSession.mockResolvedValue('https://example.com/payment');
});

describe('checkout de novos membros', () => {
  it.each(['Lisboa', 'Lisboa 256396078', '256396079', '000000000'])(
    'recusa %s como NIF antes de iniciar o pagamento',
    async (donorNif) => {
      const response = await checkout({ donorNif, receiptRequired: true }, 'session-token');

      expect(response.status).toBe(400);
      expect((await response.json()).message).toContain('NIF inválido');
      expect(mocks.createCheckoutSession).not.toHaveBeenCalled();
    },
  );

  it('preserva a renovação de quota com os dados já guardados', async () => {
    const response = await checkout({
      donorAddress: undefined,
      donorZip: undefined,
      donorCity: undefined,
      donorNif: '256396078',
    });

    expect(response.status).toBe(200);
    expect(mocks.getUser).not.toHaveBeenCalled();
    expect(mocks.createCheckoutSession).toHaveBeenCalledWith(expect.objectContaining({
      donorNif: '256396078',
      userId: membership.userId,
    }));
  });

  it('exige uma sessão válida e uma localidade', async () => {
    expect((await checkout()).status).toBe(401);
    expect((await checkout({ donorCity: null }, 'session-token')).status).toBe(400);
    expect(mocks.createCheckoutSession).not.toHaveBeenCalled();
  });

  it.each([
    { input: null, normalized: null },
    { input: '256 396 078', normalized: '256396078' },
  ])('cria o pagamento com NIF $input', async ({ input, normalized }) => {
    const response = await checkout({
      donorNif: input,
      receiptRequired: Boolean(input),
    }, 'session-token');

    expect(response.status).toBe(200);
    expect(mocks.getUser).toHaveBeenCalledWith('session-token');
    expect(mocks.createCheckoutSession).toHaveBeenCalledWith(expect.objectContaining({
      donorNif: normalized,
      donorCity: 'Porto',
      receiptRequired: Boolean(input),
    }));
    expect((await response.json()).url).toBe('https://example.com/payment');
  });
});

describe('campos da inscrição de membros', () => {
  it('recusa cidades no código postal e aceita formatos com letras e dígitos', () => {
    expect(isValidMembershipPostalCode('Portugal', 'Lisboa')).toBe(false);
    expect(isValidMembershipPostalCode('México', 'Monterrey')).toBe(false);
    expect(isValidMembershipPostalCode('Portugal', '1000-001')).toBe(true);
    expect(isValidMembershipPostalCode('GB', 'SW1A 1AA')).toBe(true);
  });

  it('aceita telefone local e internacional, e recusa texto como telefone', () => {
    expect(isValidMembershipPhone('912345678', 'Portugal')).toBe(true);
    expect(isValidMembershipPhone('+34 612345678', 'Portugal')).toBe(true);
    expect(isValidMembershipPhone('00351 912345678', 'Portugal')).toBe(true);
    expect(isValidMembershipPhone('Lisboa 912345678', 'Portugal')).toBe(false);
    expect(isValidMembershipPhone('+351 9123', 'Portugal')).toBe(false);
  });
});
