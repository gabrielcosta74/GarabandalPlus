/** Como um pagamento foi feito, para mostrar o logótipo certo no admin. */
export type PaymentMethodKey =
  | 'visa' | 'mastercard' | 'card' | 'apple_pay' | 'mbway' | 'multibanco' | 'pix' | 'paypal'
  | 'transfer' | 'manual' | 'reduniq' | 'other';

export type PaymentMethodInfo = { key: PaymentMethodKey; label: string };

export const PAYMENT_METHOD_LABELS: Record<PaymentMethodKey, string> = {
  visa: 'Visa', mastercard: 'Mastercard', card: 'Cartão', apple_pay: 'Apple Pay', mbway: 'MB WAY', multibanco: 'Multibanco',
  pix: 'PIX', paypal: 'PayPal', transfer: 'Transferência', manual: 'Registo manual', reduniq: 'Reduniq', other: 'Outro',
};

/** `payment.solution` da Reduniq: é o que a pessoa usou mesmo. */
const SOLUTIONS: Record<string, PaymentMethodKey> = {
  110: 'mbway', 111: 'multibanco', 115: 'apple_pay', 116: 'pix', 117: 'card',
};

const info = (key: PaymentMethodKey, label = PAYMENT_METHOD_LABELS[key]): PaymentMethodInfo => ({ key, label });

/** Lê os textos livres das quotas antigas e os códigos do site. */
function fromText(text: string): PaymentMethodKey | null {
  if (/apple[ _-]?pay/.test(text)) return 'apple_pay';
  if (/mb[ _-]?way/.test(text)) return 'mbway';
  if (/multibanco/.test(text)) return 'multibanco';
  if (/\bpix\b|_pix/.test(text)) return 'pix';
  if (/paypal/.test(text)) return 'paypal';
  if (/transfer|deposito|bank/.test(text)) return 'transfer';
  if (/^manual$/.test(text)) return 'manual';
  // O site grava «reduniq_card» em quase tudo, também em PIX e MB WAY: não prova que foi cartão.
  if (/^reduniq(_card)?$/.test(text)) return 'reduniq';
  if (/cartao|card|credito|stripe/.test(text)) return 'card';
  return null;
}

const normalise = (value: unknown) =>
  String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();

/** Nunca adivinha: sem certeza, diz só «Reduniq» ou «Outro». */
export function resolvePaymentMethod({ method, solution, choice, provider, card }: {
  method?: unknown;
  solution?: unknown;
  /** Método escolhido na página de donativos. */
  choice?: unknown;
  provider?: unknown;
  card?: { brand: string | null; last4: string | null } | null;
}): PaymentMethodInfo {
  if (card?.last4) {
    const brand = normalise(card.brand);
    const key = brand === 'visa' || brand === 'mastercard' ? brand : 'card';
    return info(key, `Final ${card.last4}`);
  }
  const confirmed = SOLUTIONS[normalise(solution)];
  if (confirmed) return info(confirmed);

  const chosen = normalise(choice);
  if (chosen) return info((chosen === 'reduniq_card' ? 'card' : fromText(chosen)) ?? 'reduniq');

  const text = normalise(method);
  // Nos donativos da Reduniq o campo diz sempre «stripe_card».
  if (text.startsWith('stripe') && normalise(provider) === 'reduniq') return info('reduniq');
  return info(fromText(text) ?? 'other');
}
