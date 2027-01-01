import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  member: null as Record<string, unknown> | null,
  user: { id: 'user-1', email: 'member@example.com' } as { id: string; email: string } | null,
  checkout: vi.fn(),
  annual: vi.fn(), start: vi.fn(), stop: vi.fn(),
}));

vi.mock('../lib/supabase', () => ({
  supabaseServer: {
    auth: { getUser: async () => ({ data: { user: state.user }, error: state.user ? null : new Error('invalid') }) },
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: state.member, error: null }) }) }) }),
  },
}));
vi.mock('../lib/payments', async (load) => ({ ...(await load<typeof import('../lib/payments')>()), createCheckoutSession: state.checkout }));
vi.mock('../lib/reduniq/quota-autopay', async (load) => ({
  ...(await load<typeof import('../lib/reduniq/quota-autopay')>()), mobileQuotaAutopay: state.annual, startQuotaAutopay: state.start, stopQuotaAutopay: state.stop,
}));
vi.mock('../lib/rate-limit', () => ({ checkRateLimit: () => ({ allowed: true }) }));

import { DELETE, GET, POST } from '../app/api/mobile/quota-checkout/route';

const url = (platform = 'ios') => `https://x.test/api/mobile/quota-checkout?platform=${platform}&locale=en`;
const card = { method: 'reduniq_card', amountCents: 2560 };
const pay = (platform?: string, token: string | null = 'token', body: object | null = card) =>
  POST(new Request(url(platform), {
    method: 'POST', headers: token ? { Authorization: `Bearer ${token}` } : {}, ...(body ? { body: JSON.stringify(body) } : {}),
  }));

describe('mobile quota checkout', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date('2026-12-19T12:00:00Z'), toFake: ['Date'] });
    vi.stubEnv('MOBILE_QUOTA_CHECKOUT_PLATFORMS', 'ios');
    vi.stubEnv('MEMBERSHIP_AMOUNT_EUR', '25');
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    state.user = { id: 'user-1', email: 'member@example.com' };
    state.member = { nome: 'Maria', email: 'm@example.com', is_membro: true, estado_quota: 'pago', proxima_quota: '2027-01-31', tipo_subscricao: 'regulares' };
    state.checkout.mockReset().mockResolvedValue('https://pay.example/1');
    state.annual.mockReset().mockResolvedValue(null);
    state.start.mockReset().mockResolvedValue('https://pay.example/annual');
    state.stop.mockReset().mockResolvedValue(true);
  });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); vi.restoreAllMocks(); });

  it('tells each store whether the button is on, with the amount', async () => {
    expect((await (await GET(new Request(url('ios')))).json()).data).toEqual({ available: true, amount: 25.6, baseAmount: 25, feeAmount: 0.6, currency: 'EUR' });
    expect((await (await GET(new Request(url('android')))).json()).data.available).toBe(false);
  });

  it('opens the payment for the owner of the session', async () => {
    const response = await pay();
    expect(response.status).toBe(200);
    expect((await response.json()).data.url).toBe('https://pay.example/1');
    expect(state.checkout).toHaveBeenCalledWith(expect.objectContaining({
      type: 'membership', provider: 'reduniq', userId: 'user-1', amount: 25, locale: 'en', fromApp: true,
    }));
  });

  it.each([['card', 117], ['mbway', 110], ['multibanco', 111], ['pix', 116]])('opens %s directly on Reduniq', async (name, solution) => {
    const method = `reduniq_${name}`;
    expect((await pay('ios', 'token', { method, amountCents: 2560 })).status).toBe(200);
    expect(state.checkout).toHaveBeenCalledWith(expect.objectContaining({ paymentOptionId: method, reduniqSolution: solution }));
  });

  it.each([
    [null], [{ ...card, amountCents: 100 }], [{ ...card, amountCents: 2500 }], [{ ...card, method: 'bank_transfer' }], [{ ...card, userId: 'someone-else' }],
  ])('refuses a selection the member did not see %#', async (body) => {
    expect((await pay('ios', 'token', body)).status).toBe(400);
    expect(state.checkout).not.toHaveBeenCalled();
  });

  it('lets an expired member pay', async () => {
    Object.assign(state.member!, { is_membro: false, estado_quota: 'expirado', proxima_quota: '2026-01-31' });
    expect((await pay()).status).toBe(200);
  });

  it.each([
    ['the store is switched off', () => undefined, 503, 'android'],
    ['the member is suspended', () => { state.member!.estado_quota = 'revogado'; }, 403, 'ios'],
    ['the member is a founder', () => { state.member!.tipo_subscricao = 'Fundador'; }, 409, 'ios'],
    ['the fee is already renewed', () => { state.member!.proxima_quota = '2028-01-31'; }, 409, 'ios'],
    ['the account has no member row', () => { state.member = null; }, 404, 'ios'],
    ['the session is invalid', () => { state.user = null; }, 401, 'ios'],
  ])('refuses when %s', async (_name, change, status, platform) => {
    change();
    expect((await pay(platform)).status).toBe(status);
    expect(state.checkout).not.toHaveBeenCalled();
  });

  it('refuses a request without a session and hides gateway errors', async () => {
    expect((await pay('ios', null)).status).toBe(401);
    state.checkout.mockRejectedValue(new Error('gateway secret'));
    const response = await pay();
    expect(response.status).toBe(502);
    expect(JSON.stringify(await response.json())).not.toContain('secret');
  });

  describe('automatic renewal', () => {
    const off = { state: 'off', version: 'quota-annual-v1', dueOn: '2029-01-15', amountCents: 2560, canCancel: false };
    const annual = { version: 'quota-annual-v1', dueOn: '2029-01-15' };
    const signedIn = (method = 'GET') => new Request(url(), { method, headers: { Authorization: 'Bearer token' } });

    it('is only mentioned to a signed-in member who can have it', async () => {
      expect((await (await GET(signedIn())).json()).data).not.toHaveProperty('annual');
      state.annual.mockResolvedValue(off);
      expect((await (await GET(signedIn())).json()).data.annual).toEqual(off);
      expect((await (await GET(new Request(url()))).json()).data).not.toHaveProperty('annual');
      state.annual.mockRejectedValue(new Error('database'));
      expect((await (await GET(signedIn())).json()).data).toMatchObject({ available: true, amount: 25.6 });
    });

    it('starts with a card, for the date the member saw', async () => {
      state.annual.mockResolvedValue(off);
      expect((await (await pay('ios', 'token', { ...card, annual })).json()).data.url).toBe('https://pay.example/annual');
      expect(state.start).toHaveBeenCalledWith(expect.anything(), 'user-1', 'en', true);
      expect(state.checkout).not.toHaveBeenCalled();
    });

    it.each([
      [{ method: 'reduniq_pix', amountCents: 2560, annual }, off], [{ ...card, annual: { ...annual, dueOn: '2028-01-15' } }, off],
      [{ ...card, annual: { ...annual, version: 'old' } }, off], [{ ...card, annual }, null], [{ ...card, annual }, { ...off, state: 'scheduled' }],
    ])('refuses anything else, without charging %#', async (body, current) => {
      state.annual.mockResolvedValue(current);
      expect((await pay('ios', 'token', body)).status).toBe(400);
      expect(state.start).not.toHaveBeenCalled();
      expect(state.checkout).not.toHaveBeenCalled();
    });

    it('can always be turned off, and says when Reduniq has not confirmed', async () => {
      vi.stubEnv('MOBILE_QUOTA_CHECKOUT_PLATFORMS', '');
      expect((await DELETE(signedIn('DELETE'))).status).toBe(200);
      expect(state.stop).toHaveBeenCalledWith(expect.anything(), 'user-1', 'member');
      state.stop.mockResolvedValue(false);
      expect((await DELETE(signedIn('DELETE'))).status).toBe(409);
      expect((await DELETE(new Request(url(), { method: 'DELETE' }))).status).toBe(401);
    });
  });
});
