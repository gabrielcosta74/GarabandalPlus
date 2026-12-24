/** Confirmação da inscrição numa peregrinação, com os caminhos para pagar. */
import { APP_URL } from '../config';
import { EMAIL_FONT_STACK, EMAIL_THEME } from './theme';
import { emailPhoto } from './photos';
import { Button, Header, HeadingSmall, Layout, LINK_STYLE, Note, Section, Steps, Text, Ticket, TitledList, escapeHtml, type EmailLocale as Locale } from './ui';
import { getAppInstallCopy } from '../app-install-copy';
import { appShortLink } from '../app-links';

const money = (value: number, currency = 'EUR', locale: Locale = 'pt') =>
  new Intl.NumberFormat(locale === 'en' ? 'en-GB' : 'pt-PT', { style: 'currency', currency }).format(value);

export type ShowroomBookingInput = {
  /** O email da inscrição: é com ele que a pessoa volta a entrar. */
  email?: string | null;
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
    lead: 'We have received your registration.',
    feeLabel: 'Registration fee, to pay now', remaining: 'Remaining amount', total: 'Total', account: 'Registration email',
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
    lead: 'Recebemos a sua inscrição.',
    feeLabel: 'Taxa de inscrição, a pagar agora', remaining: 'Valor restante', total: 'Total', account: 'Email da inscrição',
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

  const line = (size: number, height: number, color: string, extra = '') =>
    `margin:0;font-family:${EMAIL_FONT_STACK};font-size:${size}px;line-height:${height}px;color:${color};${extra}`;
  const ticket = Ticket({
    title: pilgrimage,
    facts: [
      ...(total > 0 ? [{ label: t.total, value: money(total, 'EUR', locale) }] : []),
      ...(fee > 0 && remaining > 0 ? [{ label: t.remaining, value: money(remaining, 'EUR', locale) }] : []),
      ...(p.email ? [{ label: t.account, value: `<span style="word-break:break-word;">${escapeHtml(p.email).replace('@', '<wbr>@')}</span>` }] : []),
    ],
    footer: fee > 0 ? `
      <p style="${line(14, 20, EMAIL_THEME.muted)}">${t.feeLabel}</p>
      <p class="ink" style="${line(32, 39, EMAIL_THEME.ink, 'font-weight:600;letter-spacing:-0.9px;')}">${money(fee, 'EUR', locale)}</p>` : '',
  });
  const image = emailPhoto('grupo-burgos', locale);

  return {
    subject: t.subject,
    html: Layout({
      title: t.kicker,
      preview: t.preview,
      locale,
      children: Header({ title: t.title, subtitle: t.lead, image: image.src, imageAlt: image.alt }) + Section({
        children: [
          ticket,
          Text(t.cta),
          Button({ label: t.ctaButton, url: p.magicLink }),
          fee > 0 ? Text(t.warning, `color:${EMAIL_THEME.error};`) : '',
          hasAutoLogin && p.directBookingUrl ? Note(t.fallback(escapeHtml(p.directBookingUrl))) : '',
          HeadingSmall(t.waysTitle),
          Text(t.waysLead),
          TitledList([
            { title: t.emailTitle, body: t.emailBody },
            { title: t.siteTitle, body: `${t.siteBody}<br><a href="${sitePath}" style="${LINK_STYLE}">${t.siteCta}</a>` },
            { title: t.appTitle, body: t.appBody },
          ]),
          Button({ label: app.button, url: appShortLink(locale, 'booking_email'), variant: 'outline' }),
          Steps('', [...app.steps]),
          Note(t.transfer),
        ].join(''),
      }),
    }),
  };
}
