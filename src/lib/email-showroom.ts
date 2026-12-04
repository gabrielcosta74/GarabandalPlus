/**
 * Dark "showroom" emails: the same look as the on-site welcome flows (deep navy,
 * a dimmed collage hero, white pill buttons, numbered step cards). Used for the
 * first-membership receipt and the pilgrimage registration confirmation.
 *
 * Table-based markup with inline styles only, so it holds up in Gmail, Apple
 * Mail and Outlook. The page declares a dark colour scheme so clients do not
 * invert it.
 */
import { APP_URL, ASSETS_URL } from './config';
import { APP_INSTALL_ICON, getAppInstallCopy } from './app-install-copy';
import { appShortLink } from './app-links';
import { MEMBER_WHATSAPP_COPY, MEMBER_WHATSAPP_ICON } from './member-whatsapp-copy';
import { memberWhatsAppInviteUrl } from './member-whatsapp-invite';

type Locale = 'pt' | 'en';

const C = {
  bg: '#060a14',
  surface: '#0d1528',
  line: '#1c2740',
  text: '#ffffff',
  muted: '#9aa6bd',
  faint: '#6b7891',
  accent: '#80c0fc',
  ink: '#0b1220',
  danger: '#ffb4b4',
};
const FONT = "Inter, 'Helvetica Neue', Helvetica, Arial, sans-serif";
const WHATSAPP_CONTACT_URL = 'https://wa.me/351915206815';
const CONTACT_EMAIL = 'geral@apostoladodegarabandal.com';

const escapeHtml = (value: string) => value
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#039;');

const money = (value: number, currency = 'EUR', locale: Locale = 'pt') =>
  new Intl.NumberFormat(locale === 'en' ? 'en-GB' : 'pt-PT', { style: 'currency', currency }).format(value);

const shortDate = (value: string | null | undefined, locale: Locale) => {
  if (!value) return '-';
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleDateString(locale === 'en' ? 'en-GB' : 'pt-BR');
};

/* -------------------------------------------------------------------------- */
/*                                 Primitives                                 */
/* -------------------------------------------------------------------------- */

const shell = ({ title, preview, locale, hero, children }: {
  title: string; preview: string; locale: Locale; hero: string; children: string;
}) => `<!DOCTYPE html>
<html lang="${locale === 'en' ? 'en' : 'pt-BR'}" xmlns="http://www.w3.org/1999/xhtml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="X-UA-Compatible" content="IE=edge">
  <meta name="x-apple-disable-message-reformatting">
  <meta name="color-scheme" content="dark">
  <meta name="supported-color-schemes" content="dark">
  <title>${title}</title>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
  <!--[if mso]><noscript><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml></noscript><![endif]-->
  <style>
    :root { color-scheme: dark; supported-color-schemes: dark; }
    html, body { margin:0 !important; padding:0 !important; width:100% !important; background:${C.bg} !important; }
    table, td { mso-table-lspace:0pt !important; mso-table-rspace:0pt !important; }
    img { border:0; outline:none; text-decoration:none; -ms-interpolation-mode:bicubic; }
    a { text-decoration:none; }
    @media only screen and (max-width:620px) {
      .px { padding-left:20px !important; padding-right:20px !important; }
      .h1 { font-size:30px !important; line-height:36px !important; }
      .col { display:block !important; width:100% !important; padding:0 0 10px 0 !important; }
    }
    [data-ogsc] body, [data-ogsb] body { background:${C.bg} !important; }
  </style>
</head>
<body bgcolor="${C.bg}" style="margin:0;padding:0;background:${C.bg};font-family:${FONT};color:${C.text};-webkit-font-smoothing:antialiased;">
  <div style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all;">${preview}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${C.bg}" style="width:100%;background:${C.bg};">
    <tr><td align="center" style="padding:24px 12px 32px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;">
        <tr><td class="px" style="padding:4px 28px 20px;">
          <table role="presentation" cellpadding="0" cellspacing="0"><tr>
            <td style="padding-right:10px;"><img src="${ASSETS_URL}${APP_INSTALL_ICON}" width="30" height="30" alt="" style="display:block;border-radius:8px;"></td>
            <td style="font-family:${FONT};font-size:15px;line-height:20px;font-weight:600;color:${C.text};">Apostolado de Garabandal</td>
          </tr></table>
        </td></tr>
        <tr><td style="padding:0 0 4px;">
          <img src="${ASSETS_URL}${hero}" width="600" alt="" style="display:block;width:100%;max-width:600px;height:auto;border-radius:24px;">
        </td></tr>
        ${children}
        <tr><td class="px" style="padding:36px 28px 0;">
          <div style="border-top:1px solid ${C.line};font-size:0;line-height:0;">&nbsp;</div>
          <p style="margin:24px 0 6px;font-family:${FONT};font-size:14px;line-height:21px;font-weight:600;color:${C.text};">${locale === 'en' ? 'Need help?' : 'Precisa de ajuda?'}</p>
          <p style="margin:0;font-family:${FONT};font-size:13px;line-height:21px;color:${C.muted};">${locale === 'en'
            ? `Message us on <a href="${WHATSAPP_CONTACT_URL}" style="color:${C.accent};font-weight:600;">WhatsApp</a> or email <a href="mailto:${CONTACT_EMAIL}" style="color:${C.accent};font-weight:600;">${CONTACT_EMAIL}</a>.`
            : `Fale com a gente pelo <a href="${WHATSAPP_CONTACT_URL}" style="color:${C.accent};font-weight:600;">WhatsApp</a> ou por <a href="mailto:${CONTACT_EMAIL}" style="color:${C.accent};font-weight:600;">${CONTACT_EMAIL}</a>.`}</p>
          <p style="margin:20px 0 0;font-family:${FONT};font-size:11px;line-height:18px;color:${C.faint};">Apostolado de Garabandal${process.env.MARKETING_FOOTER_ADDRESS ? `<br>${process.env.MARKETING_FOOTER_ADDRESS}` : ''}</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;

const row = (inner: string, padding = '0 28px') => `<tr><td class="px" style="padding:${padding};">${inner}</td></tr>`;

const intro = (kicker: string, title: string, lead: string) => row(`
  <p style="margin:0;font-family:${FONT};font-size:12px;line-height:16px;font-weight:600;letter-spacing:1.6px;text-transform:uppercase;color:${C.accent};">${kicker}</p>
  <h1 class="h1" style="margin:12px 0 0;font-family:${FONT};font-size:34px;line-height:40px;font-weight:600;letter-spacing:-1px;color:${C.text};">${title}</h1>
  <p style="margin:12px 0 0;font-family:${FONT};font-size:16px;line-height:25px;color:${C.muted};">${lead}</p>`, '28px 28px 0');

const sectionTitle = (text: string) => row(`
  <p style="margin:0;font-family:${FONT};font-size:12px;line-height:16px;font-weight:600;letter-spacing:1.6px;text-transform:uppercase;color:${C.accent};">${text}</p>`, '36px 28px 14px');

const pill = (label: string, url: string, variant: 'white' | 'whatsapp' | 'ghost' = 'white', icon = '') => {
  const bg = variant === 'white' ? '#ffffff' : variant === 'whatsapp' ? '#25D366' : C.surface;
  const color = variant === 'white' ? C.ink : variant === 'whatsapp' ? '#06301a' : C.text;
  const border = variant === 'ghost' ? `border:1px solid ${C.line};` : '';
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%;margin:16px 0 0;border-collapse:separate;">
    <tr><td align="center" bgcolor="${bg}" style="border-radius:999px;background:${bg};${border}">
      <a href="${url}" style="display:block;padding:16px 20px;border-radius:999px;font-family:${FONT};font-size:16px;line-height:22px;font-weight:600;color:${color};text-align:center;">${icon}${label}</a>
    </td></tr>
  </table>`;
};

const stepCard = (n: number, title: string, body: string, extra = '') => row(`
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${C.surface}" style="width:100%;background:${C.surface};border:1px solid ${C.line};border-radius:20px;border-collapse:separate;">
    <tr><td style="padding:20px 20px 22px;">
      <table role="presentation" cellpadding="0" cellspacing="0"><tr>
        <td valign="top" style="padding-right:14px;">
          <div style="width:32px;height:32px;border-radius:999px;background:#1b2a4a;color:${C.accent};font-family:${FONT};font-size:14px;line-height:32px;font-weight:600;text-align:center;">${n}</div>
        </td>
        <td valign="top">
          <p style="margin:4px 0 0;font-family:${FONT};font-size:17px;line-height:23px;font-weight:600;color:${C.text};">${title}</p>
          <p style="margin:6px 0 0;font-family:${FONT};font-size:14px;line-height:22px;color:${C.muted};">${body}</p>
        </td>
      </tr></table>
      ${extra}
    </td></tr>
  </table>`, '0 28px 12px');

const miniSteps = (items: readonly string[]) => `
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%;margin:16px 0 0;">
    ${items.map((item, i) => `<tr>
      <td valign="top" width="22" style="padding:0 8px 8px 0;font-family:${FONT};font-size:13px;line-height:20px;font-weight:600;color:${C.accent};">${i + 1}.</td>
      <td valign="top" style="padding:0 0 8px;font-family:${FONT};font-size:13px;line-height:20px;color:${C.muted};">${item}</td>
    </tr>`).join('')}
  </table>`;

const smallNote = (text: string, align: 'left' | 'center' = 'center') =>
  `<p style="margin:10px 0 0;font-family:${FONT};font-size:12px;line-height:18px;color:${C.faint};text-align:${align};">${text}</p>`;

const detailRows = (rows: [string, string][]) => row(`
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%;">
    ${rows.map(([label, value], i) => `<tr>
      <td style="padding:12px 0;${i ? `border-top:1px solid ${C.line};` : ''}font-family:${FONT};font-size:14px;line-height:20px;color:${C.muted};">${label}</td>
      <td align="right" style="padding:12px 0;${i ? `border-top:1px solid ${C.line};` : ''}font-family:${FONT};font-size:14px;line-height:20px;font-weight:600;color:${C.text};">${value}</td>
    </tr>`).join('')}
  </table>`);

const blueCard = (inner: string) => row(`
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#1f4fc4" style="width:100%;border-radius:22px;border-collapse:separate;overflow:hidden;background:#1f4fc4;background-image:linear-gradient(135deg,#2f6fe8 0%,#1b3f9e 52%,#0d1c4d 100%);">
    <tr><td style="padding:22px 24px;">${inner}</td></tr>
  </table>`, '24px 28px 0');

/* -------------------------------------------------------------------------- */
/*                               Member welcome                               */
/* -------------------------------------------------------------------------- */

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
    stepsTitle: 'Your next steps',
    appTitle: 'Install Garabandal+, the best Catholic app', appBody: 'A members’ community, hundreds of prayers, novenas and the rosary. Plus <strong style="color:#ffffff;">Rezar+</strong>, a members-only subscription: ask the Catechism and prepare for confession.', appAlt: 'Garabandal+ app screens: community, prayers, Catechism and rosary',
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
    stepsTitle: 'Seus próximos passos',
    appTitle: 'Instale a Garabandal+, a melhor app católica', appBody: 'Comunidade dos membros, centenas de orações, novenas e o terço. E o <strong style="color:#ffffff;">Rezar+</strong>, assinatura exclusiva de membro: pergunte ao Catecismo e prepare sua confissão.', appAlt: 'Telas do app Garabandal+: comunidade, orações, Catecismo e terço',
    qr: 'Está no computador? Abra o link e aponte a câmera do celular para o código QR.',
    waTitle: 'Entre no grupo dos membros',
    areaTitle: 'Conheça sua área de membro', areaBody: 'Arquivo privado, vídeos exclusivos e descontos de membro.', areaCta: 'Acessar a Área de Membro',
    benefitsTitle: 'O que é seu',
    benefits: ['Arquivo privado', 'Vídeos exclusivos', '50€ nas peregrinações', '5% nos livros', 'Altar de intenções', 'Missas pelas suas intenções'],
    receiptTitle: 'Recibo',
    rows: ['Nº de membro', 'Valor', 'Método', 'Referência', 'Data'],
    blessing: 'Que Nossa Senhora de Garabandal o abençoe.',
  };

  const card = blueCard(`
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
      <td style="font-family:${FONT};font-size:11px;line-height:16px;font-weight:600;letter-spacing:1.6px;text-transform:uppercase;color:#c9d8ff;">Apostolado de Garabandal</td>
      <td align="right"><span style="display:inline-block;padding:4px 10px;border-radius:999px;background:rgba(255,255,255,0.16);font-family:${FONT};font-size:11px;line-height:16px;font-weight:600;color:#ffffff;">&#10003; ${t.active}</span></td>
    </tr></table>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:34px;"><tr>
      <td valign="bottom">
        <p style="margin:0;font-family:${FONT};font-size:11px;line-height:16px;font-weight:600;letter-spacing:1.6px;text-transform:uppercase;color:#c9d8ff;">${t.member}</p>
        <p style="margin:4px 0 0;font-family:${FONT};font-size:32px;line-height:36px;font-weight:600;letter-spacing:-0.6px;color:#ffffff;">${p.memberNumber ? `#${p.memberNumber}` : '—'}</p>
      </td>
      <td valign="bottom" align="right" style="font-family:${FONT};font-size:11px;line-height:16px;font-weight:600;letter-spacing:1.6px;text-transform:uppercase;color:#c9d8ff;">${t.since} <span style="letter-spacing:0;font-size:14px;color:#ffffff;">${year}</span></td>
    </tr></table>`);

  const diploma = p.hasDiploma ? row(`
    <p style="margin:0;font-family:${FONT};font-size:14px;line-height:22px;color:${C.muted};"><strong style="color:${C.text};font-weight:600;">${t.diplomaTitle}.</strong> ${t.diploma}</p>`, '16px 28px 0') : '';

  const waIcon = `<img src="${ASSETS_URL}${MEMBER_WHATSAPP_ICON}" width="20" height="20" alt="" style="vertical-align:-4px;border:0;margin-right:8px;">`;
  const steps = isNew ? [
    sectionTitle(t.stepsTitle),
    stepCard(1, t.appTitle, t.appBody,
      `<img src="${ASSETS_URL}/images/email/app-garabandal.jpg" width="476" alt="${t.appAlt}" style="display:block;width:100%;max-width:476px;height:auto;border:0;border-radius:14px;margin:0 0 16px;">`
      + pill(app.button, appShortLink(locale, 'membership_email')) + miniSteps(app.steps) + smallNote(t.qr, 'left')),
    stepCard(2, t.waTitle, wa.description, pill(wa.button, memberWhatsAppInviteUrl(locale), 'whatsapp', waIcon) + smallNote(wa.hint) + smallNote(wa.emailDecline)),
    stepCard(3, t.areaTitle, t.areaBody, pill(t.areaCta, memberUrl, 'ghost')),
  ].join('') : row(pill(t.areaCta, memberUrl), '8px 28px 0');

  const benefits = isNew ? sectionTitle(t.benefitsTitle) + row(`
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%;">
      ${[0, 2, 4].map(i => `<tr>${[i, i + 1].map(k => `
        <td class="col" width="50%" valign="top" style="width:50%;padding:0 ${k % 2 ? '0' : '6px'} 10px ${k % 2 ? '6px' : '0'};">
          <div style="padding:14px 16px;border:1px solid ${C.line};border-radius:16px;background:${C.surface};font-family:${FONT};font-size:14px;line-height:20px;font-weight:600;color:${C.text};"><span style="color:${C.accent};">&#10003;</span>&nbsp; ${t.benefits[k]}</div>
        </td>`).join('')}</tr>`).join('')}
    </table>`) : '';

  const receipt = sectionTitle(t.receiptTitle) + detailRows([
    [t.rows[0], p.memberNumber ? String(p.memberNumber) : '-'],
    [t.rows[1], money(p.amount, p.currency || 'EUR', locale)],
    [t.rows[2], escapeHtml(p.paymentMethod)],
    [t.rows[3], escapeHtml(p.paymentReference || '-')],
    [t.rows[4], shortDate(p.paidAt, locale)],
  ]);

  const blessing = row(`<p style="margin:0;font-family:${FONT};font-size:14px;line-height:22px;font-style:italic;color:${C.muted};text-align:center;">${t.blessing}</p>`, '28px 28px 0');

  return {
    subject: t.subject,
    html: shell({
      title: t.kicker,
      preview: t.preview,
      locale,
      hero: '/images/email/membro-boas-vindas.jpg',
      children: intro(t.kicker, t.title, t.lead) + card + diploma + steps + benefits + receipt + blessing,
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
    lead: `Your registration for <strong style="color:${C.text};font-weight:600;">${pilgrimage}</strong> has been recorded.`,
    feeLabel: 'Registration Fee', remaining: 'Remaining Amount', total: 'Total',
    warning: 'If the registration fee is not paid, your place is not confirmed and you may lose it.',
    cta: hasAutoLogin
      ? 'Use the secure button below. It signs you in automatically and opens the payment area.'
      : 'Use the secure button below to open your registration and complete the payment.',
    ctaButton: fee > 0 ? 'Pay Registration Fee Now' : 'Open My Registration',
    fallback: (url: string) => `If the button has expired or does not work, <a href="${url}" style="color:${C.accent};font-weight:600;text-decoration:underline;">open your registration directly here</a>. This alternative still lets you pay without signing in.`,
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
    lead: `Sua inscrição em <strong style="color:${C.text};font-weight:600;">${pilgrimage}</strong> foi registrada.`,
    feeLabel: 'Taxa de Inscrição', remaining: 'Valor Restante', total: 'Total',
    warning: 'Se a taxa de inscrição não for paga, a vaga não fica confirmada e você pode perdê-la.',
    cta: hasAutoLogin
      ? 'Use o botão seguro abaixo. Ele inicia a sessão automaticamente e abre a área de pagamentos.'
      : 'Use o botão seguro abaixo para abrir a sua inscrição e concluir o pagamento.',
    ctaButton: fee > 0 ? 'Pagar Sinal Agora' : 'Abrir a Minha Inscrição',
    fallback: (url: string) => `Se o botão tiver expirado ou não funcionar, <a href="${url}" style="color:${C.accent};font-weight:600;text-decoration:underline;">abra diretamente a sua inscrição aqui</a>. Esta alternativa continua permitindo pagar sem iniciar sessão.`,
    waysTitle: 'Como voltar para pagar',
    waysLead: 'Não há cobrança automática. Pague cada parcela por um destes caminhos:',
    emailTitle: 'Pelo email', emailBody: 'Abra este email e toque no botão de pagamento. Guarde-o, e se não o achar, veja em Spam ou Promoções.',
    appTitle: 'Pelo app Garabandal+', appBody: 'Inscrição, pagamentos e prazos sempre à mão.',
    siteTitle: 'Pelo site', siteBody: 'Entre com o mesmo email → Menu → Minhas inscrições → Pagar agora.', siteCta: 'Abrir Minhas inscrições',
    transfer: 'Vai pagar por transferência? Volte e envie o comprovante para validarmos.',
  };

  const ticket = blueCard(`
    <p style="margin:0;font-family:${FONT};font-size:11px;line-height:16px;font-weight:600;letter-spacing:1.6px;text-transform:uppercase;color:#c9d8ff;">${t.feeLabel}</p>
    <p style="margin:6px 0 0;font-family:${FONT};font-size:36px;line-height:40px;font-weight:600;letter-spacing:-1px;color:#ffffff;">${money(fee, 'EUR', locale)}</p>
    <div style="margin:20px 0 0;border-top:1px dashed rgba(255,255,255,0.35);font-size:0;line-height:0;">&nbsp;</div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:14px;"><tr>
      <td style="font-family:${FONT};font-size:13px;line-height:20px;color:#c9d8ff;">${t.remaining}<br><span style="font-size:16px;font-weight:600;color:#ffffff;">${money(remaining, 'EUR', locale)}</span></td>
      <td align="right" style="font-family:${FONT};font-size:13px;line-height:20px;color:#c9d8ff;">${t.total}<br><span style="font-size:16px;font-weight:600;color:#ffffff;">${money(total, 'EUR', locale)}</span></td>
    </tr></table>`);

  const pay = row(`
    <p style="margin:0;font-family:${FONT};font-size:14px;line-height:22px;color:${C.danger};">${t.warning}</p>
    <p style="margin:14px 0 0;font-family:${FONT};font-size:15px;line-height:23px;color:${C.muted};">${t.cta}</p>
    ${pill(t.ctaButton, p.magicLink)}
    ${hasAutoLogin && p.directBookingUrl ? smallNote(t.fallback(escapeHtml(p.directBookingUrl))) : ''}`, '20px 28px 0');

  const ways = sectionTitle(t.waysTitle)
    + row(`<p style="margin:0;font-family:${FONT};font-size:15px;line-height:23px;color:${C.muted};">${t.waysLead}</p>`, '0 28px 16px')
    + stepCard(1, t.emailTitle, t.emailBody)
    + stepCard(2, t.appTitle, t.appBody, pill(app.button, appShortLink(locale, 'booking_email')) + miniSteps(app.steps))
    + stepCard(3, t.siteTitle, t.siteBody, pill(t.siteCta, sitePath, 'ghost'))
    + row(smallNote(t.transfer, 'left'), '4px 28px 0');

  return {
    subject: t.subject,
    html: shell({
      title: t.kicker,
      preview: t.preview,
      locale,
      hero: '/images/email/peregrinacao-inscricao.jpg',
      children: intro(t.kicker, t.title, t.lead) + ticket + pay + ways,
    }),
  };
}
