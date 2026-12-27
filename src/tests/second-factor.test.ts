import { describe, expect, it } from 'vitest';
import { reasonOf } from '../lib/code-error';
import { asksForCodeItself, needsCode } from '../lib/second-factor';

const session = (aal: string | null, factors?: { factor_type: string; status: string }[]) => ({
  access_token: aal === null ? 'broken' : `x.${Buffer.from(JSON.stringify({ aal })).toString('base64url')}.x`,
  user: { id: '1', factors },
}) as never;
const phone = [{ factor_type: 'totp', status: 'verified' }];

describe('second step of signing in', () => {
  it('asks only accounts with a confirmed phone', () => {
    expect(needsCode(null)).toBe(false);
    expect(needsCode(session('aal1'))).toBe(false);
    expect(needsCode(session('aal1', [{ factor_type: 'totp', status: 'unverified' }]))).toBe(false);
    expect(needsCode(session('aal1', phone))).toBe(true);
    expect(needsCode(session('aal2', phone))).toBe(false);
    expect(needsCode(session(null, phone))).toBe(true);
  });

  it('leaves alone the pages that finish a sign-in', () => {
    for (const path of ['/login', '/en/login', '/admin', '/admin/dashboard', '/auth/update-password', '/auth-callback']) expect(asksForCodeItself(path), path).toBe(true);
    for (const path of ['/', '/member', '/en/member', '/administrar', '/login-ajuda']) expect(asksForCodeItself(path), path).toBe(false);
  });

  it('tells a wrong code from a lost connection', () => {
    expect(reasonOf({ code: 'mfa_verification_failed', status: 422 })).toBe('wrong');
    expect(reasonOf({ code: undefined, status: 422 })).toBe('wrong');
    expect(reasonOf({ code: undefined, status: 429 })).toBe('slow-down');
    expect(reasonOf({ code: undefined, status: 0 })).toBe('offline');
  });
});
