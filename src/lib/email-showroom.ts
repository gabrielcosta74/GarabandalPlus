/**
 * Os dois emails com vários passos: o recibo da adesão (com as boas-vindas) e a
 * confirmação da inscrição numa peregrinação. Usam as peças de ./email/ui.
 */
import { APP_URL, ASSETS_URL } from './config';
import { EMAIL_THEME } from './email/theme';
import {
  Button, Card, Header, HeadingSmall, Highlight, InfoRow, Layout, LINK_STYLE, List, Note, Photo, Section, Steps, Text,
  escapeHtml, type EmailLocale as Locale,
} from './email/ui';
import { getAppInstallCopy } from './app-install-copy';
import { appShortLink } from './app-links';
import { MEMBER_WHATSAPP_COPY } from './member-whatsapp-copy';
import { memberWhatsAppInviteUrl } from './member-whatsapp-invite';

const money = (value: number, currency = 'EUR', locale: Locale = 'pt') =>
  new Intl.NumberFormat(locale === 'en' ? 'en-GB' : 'pt-PT', { style: 'currency', currency }).format(value);

const shortDate = (value: string | null | undefined, locale: Locale) => {
  if (!value) return '-';
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleDateString(locale === 'en' ? 'en-GB' : 'pt-BR');
};

const rows = (items: [string, string][]) => Card({
  children: items.map(([label, value], i) => InfoRow({ label, value, isLast: i === items.length - 1 })).join(''),
});

export type ShowroomMemberReceiptInput = {
  memberName?: string | null;
  memberNumber?: number | null;
  amount: number;
  currency?: string;
  paymentMethod: string;
  paymentReference?: string | null;
  paidAt?: string | null;
  kind: 'new' | 'renewal';
  hasDiploma?: boolean;
  locale?: Locale;
};

export function renderShowroomMemberReceipt(p: ShowroomMemberReceiptInput) {
  const locale: Locale = p.locale === 'en' ? 'en' : 'pt';
  const isEn = locale === 'en';
  const isNew = p.kind === 'new';
  const firstName = p.memberName?.trim().split(/\s+/)[0];
  const name = firstName ? escapeHtml(firstName) : '';
  const memberUrl = isEn ? `${APP_URL}/en/member` : `${APP_URL}/member`;
  const app = getAppInstallCopy(locale, 'membership');
  const wa = MEMBER_WHATSAPP_COPY[locale];
  const year = new Date(p.paidAt || Date.now()).getFullYear();

  const t = isEn ? {
    subject: 'Your membership is confirmed — receipt',
    preview: isNew ? 'Welcome to the family. Three quick steps to make the most of it.' : 'Your membership is renewed. Thank you.',
    kicker: 'Payment Confirmed',
    title: isNew ? `Welcome to the family${name ? `, ${name}` : ''}!` : `Thank you for staying with us${name ? `, ${name}` : ''}`,
    lead: isNew ? 'From today, you are part of the Apostolate of Garabandal. Here is how to make the most of it.' : 'Your membership is renewed and all your benefits remain active.',
    member: 'Member', active: 'Active', since: 'Since',
    diplomaTitle: 'Member Certificate', diploma: 'Your digital member certificate is attached to this email.',
    appTitle: 'Install Garabandal+, the best Catholic app', appBody: 'A members’ community, hundreds of prayers, novenas and the rosary. Plus <strong>Rezar+</strong>, a members-only subscription: ask the Catechism and prepare for confession.', appAlt: 'Garabandal+ app screens: community, prayers, Catechism and rosary',
    qr: 'On a computer? Open the link and scan the QR code with your phone camera.',
    waTitle: 'Join the members’ group',
    areaTitle: 'Explore your member area', areaBody: 'Private archive, exclusive videos and member discounts.', areaCta: 'Go to Member Area',
    benefitsTitle: 'What is yours',
    benefits: ['Private archive', 'Exclusive videos', '€50 off pilgrimages', '5% off books', 'Altar of intentions', 'Masses for your intentions'],
    receiptTitle: 'Receipt',
    rows: ['Member No.', 'Amount', 'Method', 'Reference', 'Date'],
    blessing: 'May Our Lady of Garabandal bless you.',
  } : {
    subject: isNew ? 'Bem-vindo à família! Sua anuidade está confirmada' : 'Sua anuidade está confirmada — recibo',
    preview: isNew ? 'Bem-vindo à família. Três passos rápidos para aproveitar tudo.' : 'Sua anuidade foi renovada. Obrigado.',
    kicker: 'Pagamento Confirmado',
    title: isNew ? `Bem-vindo à família${name ? `, ${name}` : ''}!` : `Obrigado por continuar com a gente${name ? `, ${name}` : ''}`,
    lead: isNew ? 'A partir de hoje, você faz parte do Apostolado de Garabandal. Veja como aproveitar tudo.' : 'Sua anuidade foi renovada e todos os seus benefícios continuam ativos.',
    member: 'Membro', active: 'Ativo', since: 'Desde',
    diplomaTitle: 'Diploma de Membro', diploma: 'Seu diploma digital segue em anexo neste email.',
    appTitle: 'Instale a Garabandal+, a melhor app católica', appBody: 'Comunidade dos membros, centenas de orações, novenas e o terço. E o <strong>Rezar+</strong>, assinatura exclusiva de membro: pergunte ao Catecismo e prepare sua confissão.', appAlt: 'Telas do app Garabandal+: comunidade, orações, Catecismo e terço',
    qr: 'Está no computador? Abra o link e aponte a câmera do celular para o código QR.',
    waTitle: 'Entre no grupo dos membros',
    areaTitle: 'Conheça sua área de membro', areaBody: 'Arquivo privado, vídeos exclusivos e descontos de membro.', areaCta: 'Acessar a Área de Membro',
    benefitsTitle: 'O que é seu',
    benefits: ['Arquivo privado', 'Vídeos exclusivos', '50€ nas peregrinações', '5% nos livros', 'Altar de intenções', 'Missas pelas suas intenções'],
    receiptTitle: 'Recibo',
    rows: ['Nº de membro', 'Valor', 'Método', 'Referência', 'Data'],
    blessing: 'Que Nossa Senhora de Garabandal o abençoe.',
  };

  const steps = isNew ? [
    HeadingSmall(t.appTitle),
    Text(t.appBody),
    Photo(`${ASSETS_URL}/images/email/app-garabandal-claro.jpg`, t.appAlt),
    Button({ label: app.button, url: appShortLink(locale, 'membership_email') }),
    Steps('', [...app.steps]),
    Note(t.qr),
    HeadingSmall(t.waTitle),
    Text(wa.description),
    Button({ label: wa.button, url: memberWhatsAppInviteUrl(locale), variant: 'outline' }),
    Note(`${wa.hint} ${wa.emailDecline}`),
    HeadingSmall(t.areaTitle),
    Text(t.areaBody),
    Button({ label: t.areaCta, url: memberUrl, variant: 'outline' }),
    List(t.benefitsTitle, t.benefits),
  ].join('') : Button({ label: t.areaCta, url: memberUrl });

  const receipt = HeadingSmall(t.receiptTitle) + rows([
    [t.rows[0], p.memberNumber ? String(p.memberNumber) : '-'],
    [t.rows[1], money(p.amount, p.currency || 'EUR', locale)],
    [t.rows[2], escapeHtml(p.paymentMethod || '-')],
    [t.rows[3], escapeHtml(p.paymentReference || '-')],
    [t.rows[4], shortDate(p.paidAt, locale)],
  ]);

  return {
    subject: t.subject,
    html: Layout({
      title: t.kicker,
      preview: t.preview,
      locale,
      children: Header({ title: t.title, subtitle: t.lead }) + Section({
        children: [
          Highlight({
            value: p.memberNumber ? `${t.member} ${p.memberNumber}` : t.member,
            text: `${t.kicker}. ${t.active}, ${t.since.toLowerCase()} ${year}.`,
          }),
          p.hasDiploma ? Text(`<strong>${t.diplomaTitle}.</strong> ${t.diploma}`) : '',
          steps,
          receipt,
          Text(t.blessing),
        ].join(''),
      }),
    }),
  };
}

/* -------------------------------------------------------------------------- */
/*                          Pilgrimage registration                           */
/* -------------------------------------------------------------------------- */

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
