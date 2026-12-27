import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ getUser: vi.fn(), getClaims: vi.fn(), from: vi.fn(), send: vi.fn() }));
vi.mock('../lib/supabase', () => ({ supabaseServer: { auth: { getUser: mocks.getUser, getClaims: mocks.getClaims }, from: mocks.from } }));
vi.mock('resend', () => ({ Resend: class { emails = { send: mocks.send }; } }));

import { accessId, deviceLabel, placeLabel, recordAccess } from '../lib/admin-access';
import { verifyAdmin } from '../lib/admin-auth';

const user = { id: 'id-1', email: 'admin@example.test' };
const enrolled = { ...user, factors: [{ factor_type: 'totp', status: 'verified' }] };
const request = new Request('https://example.test', { headers: { Authorization: 'Bearer session' } });

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv('ADMIN_EMAIL', user.email);
  vi.stubEnv('ADMIN_EMAILS', '');
  vi.stubEnv('ADMIN_REQUIRE_MFA', 'false');
});
afterEach(() => vi.unstubAllEnvs());

describe('who may enter the admin', () => {
  it('asks for the phone code once a phone is linked', async () => {
    mocks.getUser.mockResolvedValue({ data: { user: enrolled } });
    mocks.getClaims.mockResolvedValue({ data: { claims: { sub: 'id-1', aal: 'aal1' } } });
    expect(await verifyAdmin(request)).toMatchObject({ authorized: false, error: 'MFA_REQUIRED' });
    mocks.getClaims.mockResolvedValue({ data: { claims: { sub: 'id-1', aal: 'aal2' } } });
    expect((await verifyAdmin(request)).authorized).toBe(true);
  });

  it('refuses when the level cannot be confirmed or belongs to someone else', async () => {
    mocks.getUser.mockResolvedValue({ data: { user: enrolled } });
    mocks.getClaims.mockResolvedValue({ data: null, error: new Error('down') });
    expect((await verifyAdmin(request)).authorized).toBe(false);
    mocks.getClaims.mockResolvedValue({ data: { claims: { sub: 'other', aal: 'aal2' } } });
    expect((await verifyAdmin(request)).authorized).toBe(false);
  });

  it('keeps the list of admins above the code', async () => {
    mocks.getUser.mockResolvedValue({ data: { user: { ...enrolled, email: 'other@example.test' } } });
    mocks.getClaims.mockResolvedValue({ data: { claims: { sub: 'id-1', aal: 'aal2' } } });
    expect((await verifyAdmin(request)).authorized).toBe(false);
  });

  it('can require a phone from everyone', async () => {
    mocks.getUser.mockResolvedValue({ data: { user } });
    expect((await verifyAdmin(request)).authorized).toBe(true);
    vi.stubEnv('ADMIN_REQUIRE_MFA', 'true');
    expect(await verifyAdmin(request)).toMatchObject({ authorized: false, error: 'MFA_NOT_ENROLLED' });
  });
});

describe('access notices', () => {
  const access = { id: accessId('id-1', 'session-1'), device: 'Safari · Mac', place: 'Portugal', mfa: true };
  const table = (inserted: boolean) => {
    const update = vi.fn(() => ({ eq: () => ({ eq: async () => ({ error: null }) }) }));
    mocks.from.mockReturnValue({
      upsert: () => ({ select: () => ({ maybeSingle: async () => ({ data: inserted ? { created_at: '2026-12-27T22:30:00Z' } : null, error: null }) }) }),
      update,
    });
    return update;
  };
  beforeEach(() => { vi.stubEnv('NODE_ENV', 'production'); vi.stubEnv('RESEND_API_KEY', 'test'); });

  it('names one event per session', () => {
    expect(access.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-8[0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(accessId('id-1', 'session-1')).toBe(access.id);
    expect(accessId('id-1', 'session-2')).not.toBe(access.id);
  });

  it('writes to the admin account the first time only', async () => {
    mocks.send.mockResolvedValue({ error: null });
    table(true);
    await recordAccess(user, access);
    expect(mocks.send).toHaveBeenCalledOnce();
    expect(mocks.send.mock.calls[0][0]).toMatchObject({ to: [user.email] });
    expect(mocks.send.mock.calls[0][0].html).toContain('Portugal');
    table(false);
    await recordAccess(user, access);
    expect(mocks.send).toHaveBeenCalledOnce();
  });

  it('keeps the access on record when the email fails', async () => {
    mocks.send.mockResolvedValue({ error: { message: 'no' } });
    const update = table(true);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await recordAccess(user, access);
    expect(update).toHaveBeenCalledWith({ details: expect.objectContaining({ alert: 'failed' }) });
  });

  it('describes the device and the country, and ignores anything odd', () => {
    expect(deviceLabel('Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) Version/19.0 Mobile Safari/604.1')).toBe('Safari · iPhone');
    expect(placeLabel('PT')).toBe('Portugal');
    expect(placeLabel('XX')).toBeNull();
    expect(placeLabel('<b>')).toBeNull();
  });
});
