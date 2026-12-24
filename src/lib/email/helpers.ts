/** O que mais do que uma família de emails usa. */
import { EMAIL_THEME } from './theme';
import { Feature, List, NotePanel, Steps, contactMail, contactWa } from './ui';
import { APP_URL } from '../config';
import type { EmailLocale, MarketingTemplatePayload } from './types';

export const COLORS = {
  text: EMAIL_THEME.inkSoft,
  textLight: EMAIL_THEME.muted,
  heading: EMAIL_THEME.ink,
  border: EMAIL_THEME.line,
  success: EMAIL_THEME.success,
  error: EMAIL_THEME.error,
};

export const formatCurrency = (value: number, currency = "EUR", locale: EmailLocale = "pt") =>
  new Intl.NumberFormat(locale === "en" ? "en-GB" : "pt-PT", { style: "currency", currency }).format(value);

export const formatDate = (value?: string | null, locale: EmailLocale = "pt") => {
  if (!value) return "-";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleDateString(locale === "en" ? "en-GB" : "pt-PT");
};

// Uses .png/.jpg (not .webp) so cards render in Outlook too.
export const BENEFIT_IMG = {
  archive: `${APP_URL}/images/igrejagarabandal.jpg`,
  videos: `${APP_URL}/images/multimedia_background.png`,
  books: `${APP_URL}/images/descontoslivros.png`,
  masses: `${APP_URL}/images/padrerezar.png`,
  association: `${APP_URL}/images/associacao.webp`,
  houseVillage: `${APP_URL}/images/aldeiadacasa.webp`,
  houseBefore: `${APP_URL}/images/casaantes1.webp`,
  houseAfter: `${APP_URL}/images/casaafter.webp`,
};

export const benefitChecklist = List;

export const emailNotePanel = NotePanel;

export const emailSteps = Steps;

export const emailFeatureBlock = Feature;

export const supportSentence = (locale: EmailLocale) =>
  locale === 'en'
    ? `If you need help before deciding, message us on ${contactWa} or email ${contactMail}.`
    : `Se precisar de ajuda antes de decidir, fale com a gente pelo ${contactWa} ou por ${contactMail}.`;

const localizeMarketingPath = (path: string, locale: EmailLocale) => {
  if (locale !== 'en') return path;
  const map: Record<string, string> = {
    '/peregrinacoes': '/en/pilgrimages',
    '/tornar-membro': '/en/become-member',
    '/sobre-nos': '/en/about',
    '/donations': '/en/donations',
    '/loja': '/en/store',
    '/member': '/en/member',
    '/member/quota': '/en/member/quota',
    '/member/velas': '/en/member/candles',
    '/member/novenas': '/en/member/novenas',
    '/member/live': '/en/member/live',
    '/member/academy': '/en/member/academy',
  };
  return map[path] || (path.startsWith('/en/') ? path : path);
};

export const marketingUrl = (path: string, payload: MarketingTemplatePayload) =>
  `${APP_URL}${localizeMarketingPath(path, payload.language === 'en' ? 'en' : 'pt')}`;
