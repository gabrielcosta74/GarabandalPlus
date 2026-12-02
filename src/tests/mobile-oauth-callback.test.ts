import { describe, expect, it } from 'vitest';
import { GET } from '../app/auth/mobile-oauth-callback/route';

function makeRequest(appUrl: string) {
  const url = new URL('https://apostoladodegarabandal.com/auth/mobile-oauth-callback');
  url.searchParams.set('return_to', appUrl);
  url.searchParams.set('code', 'test-pkce-code');
  return new Request(url);
}

describe('mobile OAuth callback', () => {
  it.each([
    'garabandalmembros://login',
    'garabandalmembros://login?returnTo=%2Fonboarding%2Fready',
    'garabandalmembros:///login?returnTo=%2Fwelcome',
    'exp://192.168.1.2:8081/--/login?returnTo=%2Fquota',
  ])('returns the OAuth code to %s', async (appUrl) => {
    const response = await GET(makeRequest(appUrl));
    const expected = new URL(appUrl);
    expected.searchParams.set('code', 'test-pkce-code');

    expect(response.status).toBe(302);
    expect(response.headers.get('Location')).toBe(expected.toString());
    expect(response.headers.get('Cache-Control')).toBe('no-store');
  });

  it.each([
    'https://example.com/login',
    'garabandalmembros://other',
    'garabandalmembros://login?returnTo=%2F%2Fexample.com',
    'garabandalmembros://login?returnTo=%2F%255Cexample.com',
    'garabandalmembros://login?returnTo=%2Fwelcome&returnTo=%2Fquota',
    'garabandalmembros://login?code=unexpected',
  ])('rejects invalid return URL %s', async (appUrl) => {
    const response = await GET(makeRequest(appUrl));

    expect(response.status).toBe(400);
    expect(response.headers.get('Location')).toBeNull();
  });
});
