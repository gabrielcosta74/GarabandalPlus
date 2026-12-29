import type { AutopayError } from './reduniq/booking-autopay';

/** O que dizer à pessoa quando alguma coisa nas prestações automáticas não corre bem. */
export const autopayMessage = (code: AutopayError['code'], isEn: boolean) => ({
  unavailable: isEn
    ? 'We could not open the card page. Nothing was charged. Try again, or pay without saving your card.'
    : 'Não conseguimos abrir a página do cartão. Nada foi cobrado. Tenta outra vez, ou paga sem guardar o cartão.',
  busy: isEn
    ? 'There is a charge in progress on your card. Wait a few minutes and refresh this page before paying.'
    : 'Há uma cobrança em curso no teu cartão. Espera uns minutos e atualiza a página antes de pagar.',
  not_allowed: isEn
    ? 'This is not possible right now. Refresh the page to see what is left to pay.'
    : 'Isto não é possível agora. Atualiza a página para veres o que falta pagar.',
  declined: isEn
    ? 'Your card was declined. Nothing was charged. Try another card or another payment method.'
    : 'O cartão foi recusado. Nada foi cobrado. Usa outro cartão ou outra forma de pagar.',
  invalid_amount: isEn
    ? 'That amount is more than what is left to pay.'
    : 'Esse valor é maior do que o que falta pagar.',
}[code]);
