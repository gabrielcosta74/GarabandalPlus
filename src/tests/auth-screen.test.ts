import { describe, expect, it } from 'vitest';
import { authErrorKey } from '../components/auth/authCopy';
import { isAuthPath } from '../lib/recovery-flow';

describe('entrar e criar conta', () => {
  it('traduz os erros do Supabase, com ou sem código', () => {
    expect(authErrorKey({ code: 'invalid_credentials' })).toBe('credentials');
    expect(authErrorKey(new Error('Invalid login credentials'))).toBe('credentials');
    expect(authErrorKey({ code: 'email_not_confirmed' })).toBe('unconfirmed');
    expect(authErrorKey({ message: 'User already registered' })).toBe('exists');
    expect(authErrorKey({ status: 429, message: '' })).toBe('wait');
    expect(authErrorKey(new TypeError('Failed to fetch'))).toBe('network');
    expect(authErrorKey(null)).toBe('generic');
  });

  it('só tira o menu do site nas páginas de entrar e criar conta', () => {
    expect(['/login', '/register', '/en/login', '/en/register/'].every(isAuthPath)).toBe(true);
    expect(['/', '/en', '/portal-oracoes/login', '/en/pilgrimages/x/register', '/admin/login'].some(isAuthPath)).toBe(false);
  });
});
