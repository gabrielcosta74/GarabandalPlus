import { describe, expect, it } from 'vitest';
import { confirmedReduniqMethod, resolvePaymentMethod, resolveStorePaymentMethod } from '../lib/payment-method';

const key = (input: Parameters<typeof resolvePaymentMethod>[0]) => resolvePaymentMethod(input).key;

describe('método de pagamento', () => {
  it('confia no que a Reduniq confirmou, mesmo que o site tenha gravado outra coisa', () => {
    expect(key({ method: 'stripe_card', solution: '116', choice: 'mbway', provider: 'reduniq' })).toBe('pix');
    expect(key({ method: 'stripe_card', solution: 115, provider: 'reduniq' })).toBe('apple_pay');
  });

  it('mostra a marca e o final do cartão guardado', () => {
    expect(resolvePaymentMethod({ method: 'stripe_card', solution: '117', card: { brand: 'MASTERCARD', last4: '2270' } })).toEqual({ key: 'mastercard', label: 'Final 2270' });
    expect(resolvePaymentMethod({ method: 'stripe_card', solution: '117', card: { brand: null, last4: null } })).toEqual({ key: 'card', label: 'Cartão' });
  });

  it('não diz que foi cartão quando só sabe que foi pela Reduniq', () => {
    expect(['reduniq', 'reduniq_card'].map((method) => key({ method }))).toEqual(['reduniq', 'reduniq']);
    expect(key({ method: 'stripe_card', provider: 'reduniq' })).toBe('reduniq');
  });

  const PIX = '0b2c4d6e-1111-4222-8333-444455556666', CARD = '1234567890123456789012', NATIONAL = 's2ABCDEFGHIJKLMNOP12';

  it('grava só valores que a base de dados aceita, e nada quando não há certeza', () => {
    expect([110, '111', '115', '116', '117'].map((solution) => confirmedReduniqMethod({ solution })))
      .toEqual(['reduniq_mbway', 'reduniq_multibanco', 'reduniq_card', 'reduniq_pix', 'reduniq_card']);
    expect(confirmedReduniqMethod({ transactionId: PIX })).toBe('reduniq_pix');
    expect(confirmedReduniqMethod({ transactionId: CARD })).toBe('reduniq_card');
    expect(confirmedReduniqMethod({ transactionId: NATIONAL })).toBeNull();
    expect(confirmedReduniqMethod({ solution: '999', transactionId: null })).toBeNull();
  });

  it('reconhece pagamentos antigos pelo id da transação, só se passaram pela Reduniq', () => {
    expect(key({ method: 'reduniq_card', transactionId: PIX })).toBe('pix');
    expect(key({ method: 'reduniq', transactionId: CARD })).toBe('card');
    expect(key({ method: 'reduniq_card', transactionId: NATIONAL })).toBe('reduniq');
    expect(key({ method: 'reduniq_mbway', transactionId: NATIONAL })).toBe('mbway');
    expect(key({ method: 'bank_transfer', transactionId: PIX })).toBe('transfer');
  });

  it('na loja, «reduniq_card» é cartão confirmado', () => {
    expect(['reduniq', 'reduniq_card', 'reduniq_mbway', 'store_credits'].map((m) => resolveStorePaymentMethod(m).key))
      .toEqual(['reduniq', 'card', 'mbway', 'other']);
  });

  it('percebe os textos livres das quotas antigas', () => {
    const cases: Record<string, string> = {
      'Transferência bancária': 'transfer', 'transferencia bancária': 'transfer', 'Fazer Deposito bancário': 'transfer', transfer: 'transfer', bank_transfer: 'transfer',
      'CARTÃO DE CRÉDITO - STRIPE': 'card', stripe: 'card', stripe_card: 'card', 'Via PIX - REDUNIQ': 'pix', reduniq_pix: 'pix',
      'Via MBWAY - REDUNIQ': 'mbway', reduniq_mbway: 'mbway', 'VIA MULTIBANCO - REDUNIQ': 'multibanco', 'REDUNIQ - APPLEPAY': 'apple_pay',
      'Paypal Stripe': 'paypal', manual: 'manual', other: 'other', 'Eu vou pagar a quota': 'other', '': 'other',
    };
    for (const [method, expected] of Object.entries(cases)) expect([method, key({ method })]).toEqual([method, expected]);
  });
});
