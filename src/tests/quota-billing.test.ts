import { describe, expect, it } from 'vitest';

import { invalidQuotaBilling, missingQuotaBilling } from '../lib/quota-billing';

const complete = { country: 'Brasil', address: 'Rua A, 1', postal_code: '58102-031', city: 'Cabedelo' };

describe('dados da fatura da quota', () => {
  it('pede só o que falta', () => {
    expect(missingQuotaBilling(complete)).toEqual([]);
    expect(missingQuotaBilling({ ...complete, city: ' ' })).toEqual(['city']);
    expect(missingQuotaBilling({})).toEqual(['country', 'address', 'postal_code', 'city']);
  });

  it('confere o que foi escrito e ignora o resto do perfil', () => {
    expect(invalidQuotaBilling({ ...complete, city: '58102' }, ['city'])).toBe('city');
    expect(invalidQuotaBilling({ ...complete, postal_code: 'x' }, ['city'])).toBeNull();
    expect(invalidQuotaBilling({ ...complete, country: 'PT', postal_code: 'Lisboa' }, ['postal_code'])).toBe('postal_code');
  });
});
