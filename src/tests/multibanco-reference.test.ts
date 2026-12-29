import { describe, expect, it } from 'vitest';
import { multibancoReference } from '../lib/multibanco-reference';

describe('multibancoReference', () => {
  const extra = [
    { name: 'entity', value: '28597' }, { name: 'reference', value: '962006246' },
    { name: 'amountValue', value: '51200' }, { name: 'expireDate', value: '2027-01-06 23:59:59' },
  ];
  it('reads the reference as Reduniq sends it', () => {
    expect(multibancoReference(extra)).toEqual({ entity: '28597', reference: '962\u00a0006\u00a0246', amount: 512, until: '2027-01-06' });
  });
  it('ignores other methods and incomplete data', () => {
    expect(multibancoReference([{ name: 'qrCode', value: 'x' }])).toBeNull();
    expect(multibancoReference(extra.slice(0, 1))).toBeNull();
    expect(multibancoReference(undefined)).toBeNull();
  });
});
