import type { QuotaAutopayError } from './reduniq/quota-autopay';

/** O que dizer à pessoa quando alguma coisa na renovação automática não corre bem. */
export const quotaAutopayMessage = (code: QuotaAutopayError['code'] | 'failed' | 'session', locale: 'pt' | 'en' | 'es') => ({
  unavailable: {
    pt: 'Não conseguimos abrir a página do cartão. Nada foi cobrado. Tenta outra vez ou escolhe outro método.',
    en: 'We could not open the card page. Nothing was charged. Try again or choose another method.',
    es: 'No hemos podido abrir la página de la tarjeta. No se ha cobrado nada. Vuelve a intentarlo o elige otro método.',
  },
  busy: {
    pt: 'Há um pagamento em curso no teu cartão. Espera uns minutos e atualiza a página antes de pagar.',
    en: 'There is a payment in progress on your card. Wait a few minutes and refresh this page before paying.',
    es: 'Hay un pago en curso en tu tarjeta. Espera unos minutos y actualiza la página antes de pagar.',
  },
  not_allowed: {
    pt: 'Isto não é possível agora. Atualiza a página para veres o estado da tua quota.',
    en: 'This is not possible right now. Refresh the page to see your annual fee.',
    es: 'Esto no es posible ahora. Actualiza la página para ver el estado de tu cuota.',
  },
  up_to_date: {
    pt: 'A tua quota já está em dia. Não precisas de pagar agora.',
    en: 'Your annual fee is already up to date. There is nothing to pay now.',
    es: 'Tu cuota ya está al día. No tienes que pagar ahora.',
  },
  session: {
    pt: 'A tua sessão terminou. Entra outra vez para continuar.',
    en: 'Your session has ended. Please sign in again to continue.',
    es: 'Tu sesión ha terminado. Vuelve a entrar para continuar.',
  },
  failed: {
    pt: 'Alguma coisa correu mal. Atualiza a página antes de tentar outra vez.',
    en: 'Something went wrong. Refresh the page before trying again.',
    es: 'Algo ha ido mal. Actualiza la página antes de volver a intentarlo.',
  },
}[code][locale]);
