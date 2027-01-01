import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ user: { id: 'user-1' } as { id: string } | null, view: vi.fn(), start: vi.fn(), change: vi.fn(), stop: vi.fn() }));
vi.mock('../lib/supabase', () => ({ supabaseServer: {} }));
vi.mock('../lib/auth-utils', () => ({ createSupabaseServerClient: async () => ({ auth: { getUser: async () => ({ data: { user: mocks.user } }) } }) }));
vi.mock('../lib/rate-limit', () => ({ checkRateLimit: () => ({ allowed: true }) }));
vi.mock('../lib/reduniq/quota-autopay', () => {
  class QuotaAutopayError extends Error { constructor(readonly code: string) { super(code); } }
  return { QuotaAutopayError, quotaAutopayView: mocks.view, startQuotaAutopay: mocks.start, changeQuotaCard: mocks.change, stopQuotaAutopay: mocks.stop };
});

import { GET, POST } from '../app/api/membership/autopay/route';
import { QuotaAutopayError } from '../lib/reduniq/quota-autopay';

const post = async (body: object) => {
  const response = await POST(new Request('https://x.test/api/membership/autopay', { method: 'POST', body: JSON.stringify(body) }));
  return { status: response.status, body: await response.json() };
};

describe('/api/membership/autopay', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    mocks.user = { id: 'user-1' };
  });

  it('usa sempre a conta da sessão, nunca a do pedido', async () => {
    mocks.start.mockResolvedValue('https://pagamentos.reduniq.pt/x');
    expect(await post({ action: 'start', locale: 'es', userId: 'outra' })).toMatchObject({ status: 200, body: { url: 'https://pagamentos.reduniq.pt/x' } });
    expect(mocks.start).toHaveBeenCalledWith({}, 'user-1', 'es');
  });

  it('sem sessão não faz nada', async () => {
    mocks.user = null;
    expect((await post({ action: 'stop' })).status).toBe(401);
    expect((await GET(new Request('https://x.test/api/membership/autopay'))).status).toBe(401);
    expect(mocks.stop).not.toHaveBeenCalled();
  });

  it('explica o problema na língua da pessoa e esconde os erros internos', async () => {
    mocks.change.mockRejectedValue(new QuotaAutopayError('busy'));
    expect(await post({ action: 'change_card', locale: 'en' })).toMatchObject({ status: 409, body: { code: 'busy', error: expect.stringContaining('payment in progress') } });
    mocks.change.mockRejectedValue(new Error('segredo'));
    const failed = await post({ action: 'change_card' });
    expect(failed.status).toBe(500);
    expect(JSON.stringify(failed.body)).not.toContain('segredo');
    expect((await post({ action: 'outra' })).status).toBe(400);
  });

  it('diz quando a Reduniq ainda não confirmou que desligou', async () => {
    mocks.stop.mockResolvedValue(false);
    expect((await post({ action: 'stop' })).body).toEqual({ ok: true, stopping: true });
  });
});
