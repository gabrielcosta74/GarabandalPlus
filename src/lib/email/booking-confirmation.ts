/** Confirmação da inscrição numa peregrinação, com os caminhos para pagar. */
import { APP_URL } from '../config';
import { EMAIL_THEME } from './theme';
import { Button, Header, HeadingSmall, Highlight, InfoRow, Layout, LINK_STYLE, Note, Section, Steps, Text, escapeHtml, type EmailLocale as Locale } from './ui';
import { getAppInstallCopy } from '../app-install-copy';
import { appShortLink } from '../app-links';

const money = (value: number, currency = 'EUR', locale: Locale = 'pt') =>
  new Intl.NumberFormat(locale === 'en' ? 'en-GB' : 'pt-PT', { style: 'currency', currency }).format(value);

export type ShowroomBookingInput = {
  pilgrimageName: string;
  amount: number;
  totalAmount: number;
  magicLink: string;
  directBookingUrl?: string | null;
  locale?: Locale;
};

export function renderShowroomBookingConfirmation(p: ShowroomBookingInput) {
  const locale: Locale = p.locale === 'en' ? 'en' : 'pt';
  const isEn = locale === 'en';
  const fee = Number(p.amount) || 0;
  const total = Number(p.totalAmount) || 0;
  const remaining = Math.max(0, total - fee);
  const hasAutoLogin = Boolean(p.directBookingUrl && p.directBookingUrl !== p.magicLink);
  const pilgrimage = escapeHtml(p.pilgrimageName);
  const app = getAppInstallCopy(locale, 'booking');
  const sitePath = isEn ? `${APP_URL}/en/my-registrations` : `${APP_URL}/peregrinacoes/minhas-inscricoes`;

  const t = isEn ? {
    subject: `Registration received: ${p.pilgrimageName}`,
    preview: 'Pay the registration fee to secure your place.',
    kicker: 'Registration Received',
    title: 'Now secure your place',
    lead: `Your registration for <strong>${pilgrimage}</strong> has been recorded.`,
    feeLabel: 'Registration Fee', remaining: 'Remaining Amount', total: 'Total',
    warning: 'If the registration fee is not paid, your place is not confirmed and you may lose it.',
    cta: hasAutoLogin
      ? 'Use the secure button below. It signs you in automatically and opens the payment area.'
      : 'Use the secure button below to open your registration and complete the payment.',
    ctaButton: fee > 0 ? 'Pay Registration Fee Now' : 'Open My Registration',
    fallback: (url: string) => `If the button has expired or does not work, <a href="${url}" style="${LINK_STYLE}">open your registration directly here</a>. This alternative still lets you pay without signing in.`,
    waysTitle: 'How to come back and pay',
    waysLead: 'There are no automatic charges. Pay each installment in one of these ways:',
    emailTitle: 'By email', emailBody: 'Open this email and tap the payment button. Keep it handy, and check Spam or Promotions if you cannot find it.',
    appTitle: 'In the Garabandal+ app', appBody: 'Your booking, payments and deadlines always at hand.',
    siteTitle: 'On the website', siteBody: 'Sign in with the same email → Menu → My Registrations → Pay now.', siteCta: 'Open My Registrations',
    transfer: 'Paying by bank transfer? Come back and upload the receipt so we can confirm it.',
  } : {
    subject: `Inscrição recebida: ${p.pilgrimageName}`,
    preview: 'Pague a taxa de inscrição para garantir sua vaga.',
    kicker: 'Inscrição Recebida',
    title: 'Falta só garantir sua vaga',
    lead: `Sua inscrição em <strong>${pilgrimage}</strong> foi registrada.`,
    feeLabel: 'Taxa de Inscrição', remaining: 'Valor Restante', total: 'Total',
    warning: 'Se a taxa de inscrição não for paga, a vaga não fica confirmada e você pode perdê-la.',
    cta: hasAutoLogin
      ? 'Use o botão seguro abaixo. Ele inicia a sessão automaticamente e abre a área de pagamentos.'
      : 'Use o botão seguro abaixo para abrir a sua inscrição e concluir o pagamento.',
    ctaButton: fee > 0 ? 'Pagar Sinal Agora' : 'Abrir a Minha Inscrição',
    fallback: (url: string) => `Se o botão tiver expirado ou não funcionar, <a href="${url}" style="${LINK_STYLE}">abra diretamente a sua inscrição aqui</a>. Esta alternativa continua permitindo pagar sem iniciar sessão.`,
    waysTitle: 'Como voltar para pagar',
    waysLead: 'Não há cobrança automática. Pague cada parcela por um destes caminhos:',
    emailTitle: 'Pelo email', emailBody: 'Abra este email e toque no botão de pagamento. Guarde-o, e se não o achar, veja em Spam ou Promoções.',
    appTitle: 'Pelo app Garabandal+', appBody: 'Inscrição, pagamentos e prazos sempre à mão.',
    siteTitle: 'Pelo site', siteBody: 'Entre com o mesmo email → Menu → Minhas inscrições → Pagar agora.', siteCta: 'Abrir Minhas inscrições',
    transfer: 'Vai pagar por transferência? Volte e envie o comprovante para validarmos.',
  };

  const ticket = Highlight({
    value: money(fee, 'EUR', locale),
    text: t.feeLabel,
    extra: `<div style="margin:14px 0 0;border-top:1px solid ${EMAIL_THEME.line};">
      ${InfoRow({ label: t.remaining, value: money(remaining, 'EUR', locale) })}
      ${InfoRow({ label: t.total, value: money(total, 'EUR', locale), isLast: true })}
    </div>`,
  });

  return {
    subject: t.subject,
    html: Layout({
      title: t.kicker,
      preview: t.preview,
      locale,
      children: Header({ title: t.title, subtitle: t.lead }) + Section({
        children: [
          ticket,
          Text(t.warning, `color:${EMAIL_THEME.error};`),
          Text(t.cta),
          Button({ label: t.ctaButton, url: p.magicLink }),
          hasAutoLogin && p.directBookingUrl ? Note(t.fallback(escapeHtml(p.directBookingUrl))) : '',
          HeadingSmall(t.waysTitle),
          Text(t.waysLead),
          HeadingSmall(t.emailTitle),
          Text(t.emailBody),
          HeadingSmall(t.appTitle),
          Text(t.appBody),
          Button({ label: app.button, url: appShortLink(locale, 'booking_email'), variant: 'outline' }),
          Steps('', [...app.steps]),
          HeadingSmall(t.siteTitle),
          Text(t.siteBody),
          Button({ label: t.siteCta, url: sitePath, variant: 'outline' }),
          Note(t.transfer),
        ].join(''),
      }),
    }),
  };
}
