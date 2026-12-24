/** Recibo da adesão ou renovação, com as boas-vindas. */
import { APP_URL, ASSETS_URL } from '../config';
import { Button, Card, Header, HeadingSmall, InfoRow, Layout, MemberCard, Note, Photo, Section, Text, escapeHtml, type EmailLocale as Locale } from './ui';
import { getAppInstallCopy } from '../app-install-copy';
import { appShortLink } from '../app-links';
import { MEMBER_WHATSAPP_COPY } from '../member-whatsapp-copy';
import { memberWhatsAppInviteUrl } from '../member-whatsapp-invite';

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
  /** Fim do período pago. Sem data, o cartão não mostra validade. */
  nextQuotaDate?: string | null;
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
    title: isNew ? `Welcome to the family${name ? `, ${name}` : ''}` : `Thank you for staying with us${name ? `, ${name}` : ''}`,
    lead: isNew ? 'You are now a member of the Garabandal Apostolate.' : 'Your membership is renewed and all your benefits remain active.',
    member: 'Member', number: 'Member No.', since: 'Member since', until: 'Valid until',
    diplomaTitle: 'Member Certificate.', diploma: 'It is attached to this email, ready to save or print.',
    stepsLead: 'Three steps to begin:',
    appTitle: '1. Install the Garabandal+ app', appBody: 'The members’ community, hundreds of prayers, novenas and the rosary. Plus <strong>Rezar+</strong>, a members-only subscription: ask the Catechism and prepare for confession.', appAlt: 'Garabandal+ app screens: community, prayers, Catechism and rosary',
    qr: 'On a computer? Open the link and scan the QR code with your phone camera.',
    waTitle: '2. Join the members’ group',
    areaTitle: '3. Explore your member area', areaBody: 'Private archive, exclusive videos, the altar of intentions and Masses for your intentions. Also €50 off pilgrimages and 5% off books.', areaCta: 'Go to Member Area',
    receiptTitle: 'Receipt',
    rows: ['Amount', 'Method', 'Reference', 'Date'],
    blessing: 'May Our Lady of Garabandal bless you.',
  } : {
    subject: isNew ? 'Bem-vindo à família! Sua anuidade está confirmada' : 'Sua anuidade está confirmada — recibo',
    preview: isNew ? 'Bem-vindo à família. Três passos rápidos para aproveitar tudo.' : 'Sua anuidade foi renovada. Obrigado.',
    kicker: 'Pagamento confirmado',
    title: isNew ? `Que alegria ter você na família${name ? `, ${name}` : ''}` : `Obrigado por continuar com a gente${name ? `, ${name}` : ''}`,
    lead: isNew ? 'Você agora é membro do Apostolado de Garabandal.' : 'Sua anuidade foi renovada e todos os seus benefícios continuam ativos.',
    member: 'Membro', number: 'Nº de membro', since: 'Membro desde', until: 'Válido até',
    diplomaTitle: 'Diploma de Membro.', diploma: 'Está em anexo neste email, pronto para guardar ou imprimir.',
    stepsLead: 'Três passos para começar:',
    appTitle: '1. Instale a app Garabandal+', appBody: 'Comunidade dos membros, centenas de orações, novenas e o terço. E o <strong>Rezar+</strong>, assinatura exclusiva de membro: pergunte ao Catecismo e prepare sua confissão.', appAlt: 'Telas da app Garabandal+: comunidade, orações, Catecismo e terço',
    qr: 'Está no computador? Abra o link e aponte a câmera do celular para o código QR.',
    waTitle: '2. Entre no grupo dos membros',
    areaTitle: '3. Conheça sua área de membro', areaBody: 'Arquivo privado, vídeos exclusivos, altar de intenções e Missas pelas suas intenções. E também 50€ nas peregrinações e 5% nos livros.', areaCta: 'Acessar a Área de Membro',
    receiptTitle: 'Recibo',
    rows: ['Valor', 'Método', 'Referência', 'Data'],
    blessing: 'Que Nossa Senhora de Garabandal abençoe você.',
  };

  const card = MemberCard({
    name: p.memberName?.trim() ? escapeHtml(p.memberName.trim()) : t.member,
    locale,
    facts: [
      ...(p.memberNumber ? [{ label: t.number, value: String(p.memberNumber) }] : []),
      ...(p.nextQuotaDate ? [{ label: t.until, value: shortDate(p.nextQuotaDate, locale) }]
        : isNew ? [{ label: t.since, value: String(year) }] : []),
    ],
  });

  const steps = isNew ? [
    HeadingSmall(t.appTitle),
    Text(t.appBody),
    Photo(`${ASSETS_URL}/images/email/app-garabandal-claro.jpg`, t.appAlt),
    Button({ label: app.button, url: appShortLink(locale, 'membership_email') }),
    Note([...app.steps.slice(1), t.qr].join(' ')),
    HeadingSmall(t.waTitle),
    Text(wa.description),
    Button({ label: wa.button, url: memberWhatsAppInviteUrl(locale), variant: 'outline' }),
    Note(`${wa.hint} ${wa.emailDecline}`),
    HeadingSmall(t.areaTitle),
    Text(t.areaBody),
    Button({ label: t.areaCta, url: memberUrl, variant: 'outline' }),
  ].join('') : Button({ label: t.areaCta, url: memberUrl });

  const receipt = HeadingSmall(t.receiptTitle) + Text(`${t.kicker}.`, 'margin-bottom:0;') + rows([
    [t.rows[0], money(p.amount, p.currency || 'EUR', locale)],
    [t.rows[1], escapeHtml(p.paymentMethod || '-')],
    [t.rows[2], escapeHtml(p.paymentReference || '-')],
    [t.rows[3], shortDate(p.paidAt, locale)],
  ]);

  return {
    subject: t.subject,
    html: Layout({
      title: t.kicker,
      preview: t.preview,
      locale,
      children: Header({ title: t.title, subtitle: t.lead }) + Section({
        children: [
          card,
          p.hasDiploma ? Text(`<strong>${t.diplomaTitle}</strong> ${t.diploma}`) : '',
          isNew ? Text(t.stepsLead, 'margin-bottom:-8px;') : '',
          steps,
          receipt,
          Text(t.blessing),
        ].join(''),
      }),
    }),
  };
}
