import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const fake = vi.hoisted(() => {
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'service';
  Object.assign(process.env, { BOOKING_AUTO_LOGIN_SECRET: 'secret', NEXT_PUBLIC_SUPABASE_URL: 'https://db.test', NEXT_PUBLIC_SUPABASE_ANON_KEY: 'anon' });
  return { booking: null as any, slots: new Map<string, number>(), counterDown: false, link: vi.fn(), send: vi.fn(), signedIn: null as string | null };
});

vi.mock('../lib/supabase', () => ({
  supabaseServer: {
    from: () => { const q: any = { select: () => q, eq: () => q, maybeSingle: async () => ({ data: fake.booking, error: null }) }; return q; },
    // Same rule as the database function, which is tested on its own.
    rpc: (_name: string, { p_bucket, p_limit }: any) => ({
      abortSignal: async () => {
        if (fake.counterDown) return { data: null, error: { message: 'down' } };
        const hits = (fake.slots.get(p_bucket) ?? 0) + 1;
        fake.slots.set(p_bucket, hits);
        return { data: hits <= p_limit ? 0 : 60, error: null };
      },
    }),
    auth: { admin: { getUserById: async () => ({ data: { user: { email: 'maria@example.com' } }, error: null }), generateLink: fake.link } },
  },
}));
vi.mock('@supabase/ssr', () => ({ createServerClient: () => ({ auth: { getUser: async () => ({ data: { user: fake.signedIn ? { id: fake.signedIn } : null } }) } }) }));
vi.mock('../lib/config', () => ({ getAppUrl: () => 'https://site.test' }));
vi.mock('../lib/email', () => ({ sendBookingAccessLinkEmail: fake.send }));

import { GET, POST } from '../app/api/booking/auto-login/route';
import { GET as oldCampaign } from '../app/api/auth/campaign-login/route';
import { createBookingAutoLoginToken } from '../lib/booking-auto-login-token';
import { checkRateLimit, getRequestIp } from '../lib/rate-limit';
import { canEmailLogin } from '../lib/shared-limits';

const ID = '11111111-1111-4111-8111-111111111111';
let visitor = 0;
const link = (change: Record<string, string> = {}, ttlMs?: number) => {
  const token = createBookingAutoLoginToken({ bookingId: ID, locale: 'pt', ttlMs })!;
  return `https://site.test/api/booking/auto-login?${new URLSearchParams({ booking: ID, expires: String(token.expiresAt), locale: 'pt', signature: token.signature, ...change })}`;
};
const open = (url: string, headers: Record<string, string> = {}) => GET(new NextRequest(url, { headers: { 'cf-connecting-ip': `v${visitor}`, ...headers } }));
const press = (url: string, action = 'login', headers: Record<string, string> = {}) => POST(new NextRequest(url, {
  method: 'POST', body: new URLSearchParams({ action }), headers: { 'cf-connecting-ip': `v${visitor}`, 'content-type': 'application/x-www-form-urlencoded', ...headers },
}));

beforeEach(() => {
  visitor += 1;
  fake.booking = { id: ID, user_id: 'u1', view_token: 'view', status: 'confirmed', pilgrimage: { title: 'Garabandal' } };
  fake.slots.clear(); fake.counterDown = false; fake.signedIn = null;
  vi.clearAllMocks();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  fake.link.mockResolvedValue({ data: { properties: { hashed_token: 'hash' } }, error: null });
  fake.send.mockResolvedValue(true);
});

describe('the login link in booking emails', () => {
  it('survives mail scanners: opening it many times uses nothing up', async () => {
    const url = link();
    for (let i = 0; i < 4; i += 1) {
      const page = await (await open(url)).text();
      expect(page).toContain('value="login"');
      expect(page).not.toContain(new URL(url).searchParams.get('signature'));
    }
    expect(fake.link).not.toHaveBeenCalled();
    expect((await press(url)).headers.get('location')).toContain('/auth/confirm?token_hash=hash');
  });

  it('logs in once, even when pressed twice at the same moment', async () => {
    const url = link();
    const answers = await Promise.all([press(url), press(url)]);
    expect(answers.filter((answer) => answer.headers.get('location')?.includes('/auth/confirm'))).toHaveLength(1);
    expect(fake.link).toHaveBeenCalledOnce();
    expect(await (await press(url)).text()).toContain('value="renew"');
  });

  it('sends a new link to the owner only, without showing the whole address', async () => {
    const expired = link({}, -1000);
    expect(await (await open(expired)).text()).toContain('value="renew"');
    await press(expired);
    expect(fake.link).not.toHaveBeenCalled();
    const page = await (await press(expired, 'renew')).text();
    expect(page).toContain('m•••@example.com');
    expect(page).not.toContain('maria');
    expect(fake.send).toHaveBeenCalledWith(expect.objectContaining({ email: 'maria@example.com' }));
    for (let i = 0; i < 6; i += 1) await press(expired, 'renew');
    expect(fake.send).toHaveBeenCalledTimes(5);
  });

  it('goes straight to the booking for someone already logged in as its owner', async () => {
    fake.signedIn = 'u1';
    expect((await open(link({}, -1000), { cookie: 'sb-x=1' })).headers.get('location')).toBe(`https://site.test/peregrinacoes/inscricao/${ID}`);
    fake.signedIn = 'somebody-else';
    expect((await open(link(), { cookie: 'sb-x=1' })).status).toBe(200);
  });

  it('refuses changed links, other sites and cancelled bookings', async () => {
    for (const change of [{ signature: 'x' }, { expires: String(Date.now() + 9e9) }, { locale: 'en' }] as Record<string, string>[]) {
      expect((await press(link(change))).headers.get('location')).toContain('error=invalid-link');
    }
    expect((await press(link(), 'login', { 'sec-fetch-site': 'cross-site' })).headers.get('location')).toContain('error=invalid-link');
    fake.booking.status = 'cancelled';
    expect((await press(link())).headers.get('location')).toContain('error=invalid-link');
    expect(fake.link).not.toHaveBeenCalled();
  });

  it('does not log in when it cannot tell whether the link was used', async () => {
    fake.counterDown = true;
    expect((await press(link())).headers.get('location')).toContain('error=auth-config');
    expect(fake.link).not.toHaveBeenCalled();
  });
});

describe('request limits', () => {
  it('counts login emails by address, and keeps logins working if the counter fails', async () => {
    const answers = [];
    for (let i = 0; i < 6; i += 1) answers.push(await canEmailLogin('ana@example.com'));
    expect(answers).toEqual([true, true, true, true, true, false]);
    expect(await canEmailLogin('rui@example.com')).toBe(true);
    fake.counterDown = true;
    expect(await canEmailLogin('ana@example.com')).toBe(true);
    expect([...fake.slots.keys()].join()).not.toContain('example');
  });

  it('cannot be dodged by writing another address in the request', () => {
    const request = (fakeIp: string) => new Request('https://site.test', { headers: { 'cf-connecting-ip': '9.9.9.9', 'x-forwarded-for': `${fakeIp}, 9.9.9.9` } });
    expect(getRequestIp(request('1.1.1.1'))).toBe('9.9.9.9');
    const allowed = ['1.1.1.1', '2.2.2.2', '3.3.3.3'].map((ip) => checkRateLimit(request(ip), { keyPrefix: 'dodge', windowMs: 60_000, max: 2 }).allowed);
    expect(allowed).toEqual([true, true, false]);
  });
});

it('no longer logs anybody in from the June campaign', async () => {
  const answer = await oldCampaign(new Request('https://site.test/api/auth/campaign-login?e=x&t=y&next=//evil.test'));
  expect(answer.headers.get('location')).toBe('https://site.test/login?next=%2Fmember');
  expect(fake.link).not.toHaveBeenCalled();
});
