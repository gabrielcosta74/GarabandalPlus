import { APP_URL, resolveAuthPublicUrl } from '../config';
import { Button, Card, Header, InfoRow, Layout, LINK_STYLE, Note, Section, Text, escapeHtml } from '../email/ui';

/**
 * Base URL for every link in this email.
 *
 * `APP_URL` legitimately resolves to `http://localhost:3000` in development, but
 * a marketing email that ships a loopback URL is dead on arrival in the
 * recipient's inbox. `resolveAuthPublicUrl` drops local URLs and falls back to
 * the canonical production domain, so a campaign dispatched from a local shell
 * still links to apostoladodegarabandal.com.
 */
const EMAIL_BASE_URL = resolveAuthPublicUrl(APP_URL);

/* -------------------------------------------------------------------------- */
/*                         Early-access invite email                          */
/*                                                                            */
/*  PT copy is PT-BR (audience is majority Brazilian); EN copy mirrors the    */
/*  English landing page.                                                     */
/* -------------------------------------------------------------------------- */

export type EarlyAccessInviteLocale = 'pt' | 'en';

export type EarlyAccessInviteInput = {
  /** Language of the email. Defaults to 'pt'. */
  locale?: EarlyAccessInviteLocale;
  /** First name of the invited person (optional). */
  recipientName?: string | null;
  /** CTA destination. Defaults to the early-access landing page for the locale. */
  ctaUrl?: string;
  /** Privacy link shown in the footer. */
  privacyUrl?: string;
  /**
   * Per-recipient unsubscribe link. Required for bulk marketing sends: the
   * footer only renders the opt-out when this is supplied, so a one-off
   * transactional render stays clean while a campaign stays GDPR-compliant.
   */
  unsubscribeUrl?: string;
};

type InviteCopy = {
  htmlLang: string;
  subject: string;
  preheader: string;
  greeting: (name: string) => string;
  invitedLine: string;
  stats: Array<{ value: string; label: string }>;
  accessLine: string;
  dateAccess: { value: string; label: string };
  datePublic: { value: string; label: string };
  cta: string;
  scarcity: string;
  missionNote: string;
  privacy: string;
  defaultPath: string;
  privacyPath: string;
};

const COPY: Record<EarlyAccessInviteLocale, InviteCopy> = {
  pt: {
    htmlLang: 'pt',
    subject: 'Seu convite VIP — Caminho Mariano 2027',
    preheader:
      'A lista privada recebe acesso às inscrições a 13 de outubro — 48h antes da abertura pública.',
    greeting: (name) => (name ? `Olá, ${name}.` : 'Olá.'),
    invitedLine: `<strong>O Apostolado de Garabandal</strong> convidou você para a lista privada do`,
    stats: [
      { value: '14', label: 'dias' },
      { value: '3', label: 'países' },
      { value: '13', label: 'santuários' },
    ],
    accessLine: `A lista privada recebe acesso às inscrições a <strong>13 de outubro</strong> — <strong>48 horas antes</strong> da abertura pública, a 15 de outubro.`,
    dateAccess: { value: '13 Out', label: 'Seu acesso' },
    datePublic: { value: '15 Out', label: 'Abertura pública' },
    cta: 'Garantir o meu acesso',
    scarcity: 'Vagas limitadas · muita procura',
    missionNote:
      'O Apostolado de Garabandal é uma Associação sem fins lucrativos. As doações desta peregrinação revertem para as obras da Casa do Apostolado.',
    privacy: 'Privacidade',
    defaultPath: '/acesso-antecipado',
    privacyPath: '/privacidade',
  },
  en: {
    htmlLang: 'en',
    subject: 'Your VIP invitation — Marian Way 2027',
    preheader:
      'The private list gets access to registration on 13 October — 48h before the public opening.',
    greeting: (name) => (name ? `Hello, ${name}.` : 'Hello.'),
    invitedLine: `<strong>The Apostolate of Garabandal</strong> has invited you to the private list of the`,
    stats: [
      { value: '14', label: 'days' },
      { value: '3', label: 'countries' },
      { value: '13', label: 'sanctuaries' },
    ],
    accessLine: `The private list gets access to registration on <strong>13 October</strong> — <strong>48 hours before</strong> the public opening, on 15 October.`,
    dateAccess: { value: '13 Oct', label: 'Your access' },
    datePublic: { value: '15 Oct', label: 'Public opening' },
    cta: 'Secure my access',
    scarcity: 'Limited places · highly sought after',
    missionNote:
      'The Apostolate of Garabandal is a non-profit association. Donations from this pilgrimage support the works of the House of the Apostolate.',
    privacy: 'Privacy',
    defaultPath: '/en/early-access',
    privacyPath: '/en/privacy',
  },
};

const TITLE = 'Caminho Mariano 2027';
const TITLE_EN = 'Marian Way 2027';

export function renderEarlyAccessInviteEmail(
  input: EarlyAccessInviteInput = {},
): { subject: string; html: string } {
  const locale: EarlyAccessInviteLocale = input.locale === 'en' ? 'en' : 'pt';
  const c = COPY[locale];
  const ctaUrl = input.ctaUrl || `${EMAIL_BASE_URL}${c.defaultPath}`;
  const privacyUrl = input.privacyUrl || `${EMAIL_BASE_URL}${c.privacyPath}`;
  const unsubscribeUrl = input.unsubscribeUrl || '';
  const recipient = (input.recipientName || '').trim();
  const scriptTitle = locale === 'en' ? TITLE_EN : TITLE;

  const greeting = c.greeting(recipient ? escapeHtml(recipient) : '');
  const subject = c.subject;

  const facts = c.stats.map((stat) => `${stat.value} ${stat.label}`).join(' · ');

  const html = Layout({
    title: subject,
    preview: c.preheader,
    locale,
    unsubscribeUrl: unsubscribeUrl || null,
    children: `${Header({ title: scriptTitle, subtitle: facts })}
      ${Section({
        children: `
          ${Text(greeting)}
          ${Text(`${c.invitedLine} ${scriptTitle}.`)}
          ${Text(c.accessLine)}
          ${Card({
            children: `
              ${InfoRow({ label: c.dateAccess.label, value: c.dateAccess.value })}
              ${InfoRow({ label: c.datePublic.label, value: c.datePublic.value, isLast: true })}`,
          })}
          ${Button({ label: c.cta, url: ctaUrl })}
          ${Note(`${c.scarcity}. ${c.missionNote} <a href="${privacyUrl}" style="${LINK_STYLE}">${c.privacy}</a>.`)}`,
      })}`,
  });

  return { subject, html };
}
