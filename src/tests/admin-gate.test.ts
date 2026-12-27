import { describe, expect, it } from 'vitest';
import { gateAnswer, isOpenAdminPath } from '../lib/admin-gate';

describe('admin gate', () => {
  it('leaves only the sign-in and accountant pages open', () => {
    expect(['/admin', '/admin/', '/admin/contabilista'].every(isOpenAdminPath)).toBe(true);
    expect(['/admin/dashboard', '/admin/contabilidade', '/admin/contabilista/x', '', null].some(isOpenAdminPath)).toBe(false);
  });

  it('sends away only on a clear refusal', () => {
    expect([200, 401, 403, 500, null].map(gateAnswer)).toEqual(['admin', 'refused', 'refused', 'unknown', 'unknown']);
  });
});
