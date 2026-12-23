import { describe, expect, it } from 'vitest';
import { REDUNIQ_SOLUTIONS, UNIFIED_ONLINE_PAYMENT_OPTIONS } from '../lib/payment-options';

describe('métodos de pagamento da loja', () => {
  it('cada método abre a sua própria página da Reduniq', () => {
    const solutions = Object.fromEntries(UNIFIED_ONLINE_PAYMENT_OPTIONS.map(({ id }) => [id, REDUNIQ_SOLUTIONS[id]]));
    expect(solutions).toEqual({ reduniq_card: 117, reduniq_mbway: 110, reduniq_pix: 116, reduniq_multibanco: 111 });
  });
});
