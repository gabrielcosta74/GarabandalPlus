import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ initiatePayment: vi.fn(), insert: vi.fn(), booking: {} as Record<string, unknown> }));

vi.mock('../lib/supabase', () => ({ supabaseServer: {} }));
vi.mock('../lib/rate-limit', () => ({ checkRateLimit: () => ({ allowed: true }) }));
vi.mock('../lib/auth-utils', () => ({ createSupabaseServerClient: async () => ({ auth: { getUser: async () => ({ data: { user: null } }) } }) }));
vi.mock('../lib/reduniq/client', () => ({ reduniqClient: { initiatePayment: mocks.initiatePayment } }));
vi.mock('../lib/pilgrimage-billing', () => ({
    loadPilgrimageBillingProfile: async () => ({ name: 'Pessoa de Teste', email: 'teste@example.com', address: 'Rua 1', postalCode: '1000-001', city: 'Lisboa', country: 'PT', taxIdRequested: false, nif: null }),
    pilgrimageBillingSnapshot: () => ({}),
    savePilgrimageBillingProfile: async () => undefined,
}));

// A rota usa `require('@supabase/supabase-js')`: troca-se o createClient do próprio módulo.
import { createRequire } from 'node:module';
const supabase = createRequire(import.meta.url)('@supabase/supabase-js');
const chain = { select: () => chain, eq: () => chain, single: async () => ({ data: mocks.booking, error: null }), insert: mocks.insert };

import { POST } from '../app/api/payments/checkout/route';

const pay = (paymentOptionId?: string) => POST(new Request('http://localhost/api/payments/checkout', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ bookingId: 'booking-1', viewToken: 'link', provider: 'reduniq', priceType: 'deposit', amountToPay: 462.5, paymentOptionId }),
}));
const solutions = () => mocks.initiatePayment.mock.calls.map(([params]) => params.solution);

beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://localhost:1');
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'test');
    vi.spyOn(supabase, 'createClient').mockReturnValue({ from: () => chain });
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    mocks.insert.mockResolvedValue({ error: null });
    mocks.initiatePayment.mockResolvedValue({ success: true, url: 'https://pagamentos.reduniq.pt/x', token: 'token' });
    Object.assign(mocks.booking, { id: 'booking-1', user_id: 'u', view_token: 'link', total_amount: 2350, paid_amount: 962.5, pilgrimage: { title: 'Teste', deposit_value: 500 }, pilgrims: [], payments: [] });
});

describe('pilgrimage checkout opens the chosen Reduniq method', () => {
    it.each([
        ['reduniq_mbway', 110, 'reduniq_mbway'],
        ['reduniq_multibanco', 111, 'reduniq_multibanco'],
        ['reduniq_apple_pay', 115, 'reduniq_card'],
        ['reduniq_pix', 116, 'reduniq_pix'],
        ['reduniq_card', 117, 'reduniq_card'],
    ])('%s', async (option, solution, method) => {
        expect((await pay(option)).status).toBe(200);
        expect(solutions()).toEqual([solution]);
        expect(mocks.initiatePayment.mock.calls[0][0].amount).toBe(473.6);
        expect(mocks.insert).toHaveBeenCalledWith(expect.objectContaining({ method, amount: 462.5, processing_fee_amount: 11.1 }));
    });

    it('opens the general list when Reduniq rejects the method', async () => {
        mocks.initiatePayment.mockResolvedValueOnce({ success: false, resultCode: '00300010', error: 'invalid payment solution' });
        expect((await pay('reduniq_mbway')).status).toBe(200);
        expect(solutions()).toEqual([110, undefined]);
    });

    it('only ever asks Reduniq to collect the money, never just to reserve it', async () => {
        mocks.initiatePayment.mockResolvedValue({ success: false, error: 'down' });
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        expect((await pay('reduniq_card')).status).toBe(502);
        expect(new Set(mocks.initiatePayment.mock.calls.map(([params]) => params.action))).toEqual(new Set([101]));
        expect(mocks.insert).not.toHaveBeenCalled();
    });

    it('never forces an unknown method', async () => {
        expect((await pay('constructor')).status).toBe(200);
        expect(solutions()).toEqual([undefined]);
    });
});
