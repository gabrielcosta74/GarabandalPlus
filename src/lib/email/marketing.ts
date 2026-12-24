/** Junta os templates de marketing das famílias e desenha-os. */
import { Button, Header, Layout, Section, Text, escapeHtml } from './ui';
import { APP_URL } from '../config';
import { renderMarian2027EditorialEmail } from '../marian-2027-email-design';
import { MARIAN_2027_STEPS } from '../marian-2027-campaign';
import type { EmailLocale, MarketingTemplateKey, MarketingTemplatePayload, MarketingTemplateDefinition, MarketingTemplateLocalizedContent } from './types';
import { marketingUrl } from './helpers';
import { emailPhoto } from './photos';
import { pilgrimageTemplates, pilgrimageTemplatesEn } from './pilgrimages';
import { memberTemplates, memberTemplatesEn } from './members';
import { ProductCard, PromoProductCard, WAITLIST_RECOMMENDED_PRODUCTS, donationStoreTemplates, donationStoreTemplatesEn } from './donations-store';
import { NewsletterArticleCard, editorialTemplates, editorialTemplatesEn } from './editorial';

const localizeMarketingUrl = (url: string, locale: EmailLocale) => {
  if (locale !== 'en') return url;
  return url
    .replace(`${APP_URL}/peregrinacoes`, `${APP_URL}/en/pilgrimages`)
    .replace(`${APP_URL}/tornar-membro`, `${APP_URL}/en/become-member`)
    .replace(`${APP_URL}/sobre-nos`, `${APP_URL}/en/about`)
    .replace(`${APP_URL}/donations`, `${APP_URL}/en/donations`)
    .replace(`${APP_URL}/loja`, `${APP_URL}/en/store`)
    .replace(`${APP_URL}/member`, `${APP_URL}/en/member`);
};

/** `html`: os nomes escritos por pessoas vão escapados. No assunto (texto simples), não. */
const fillMarketingVariables = (value: string, payload: MarketingTemplatePayload, html = true) => {
  const safe = (text: string) => (html ? escapeHtml(text) : text);
  const locale = payload.language === 'en' ? 'en' : 'pt';
  // When there is no real name, fall back to a respectful generic form.
  // `greeting` is the full salutation (e.g. "Olá João" / "Olá, amigo(a)")
  // and is what templates use in the body. `first_name` is still used in
  // subjects but takes a graceful fallback like "amigo(a)" / "friend".
  const fallbackFirstName = locale === 'en' ? 'friend' : 'amigo(a)';
  const fallbackFullName = locale === 'en' ? 'friend of Garabandal' : 'amigo(a) de Garabandal';
  const trimmedName = safe((payload.name || '').trim());
  const firstName = trimmedName.split(/\s+/)[0] || fallbackFirstName;
  const greeting = trimmedName
    ? (locale === 'en' ? `Hello ${firstName}` : `Olá ${firstName}`)
    : (locale === 'en' ? `Hello, ${fallbackFirstName}` : `Olá, ${fallbackFirstName}`);
  const isWaitlist = payload.pilgrimageStatus === 'waitlist';
  // Nº de vagas explícito (pedido do operador): "restam apenas 5 vagas" em vez
  // de "vaga aberta" genérico. Com fallback honesto quando não há contagem.
  const vacancies = Number(payload.pilgrimageVacancies || 0);
  const vacanciesPhrase = vacancies > 0
    ? locale === 'en'
      ? (vacancies === 1 ? 'there is only 1 place left' : `there are only ${vacancies} places left`)
      : (vacancies === 1 ? 'resta apenas 1 vaga' : `restam apenas ${vacancies} vagas`)
    : (locale === 'en' ? 'there are places open' : 'há vagas abertas');
  const statusLabel = payload.pilgrimageStatus
    ? isWaitlist
      ? (locale === 'en' ? 'Waiting list open' : 'Lista de espera aberta')
      : (locale === 'en' ? 'Places open' : 'Vagas abertas')
    : '';
  const variables: Record<string, string> = {
    name: trimmedName || fallbackFullName,
    first_name: trimmedName ? firstName : fallbackFirstName,
    greeting,
    pilgrimage_name: safe(payload.pilgrimageName || 'Garabandal'),
    pilgrimage_url: payload.pilgrimageUrl || marketingUrl('/peregrinacoes', payload),
    pilgrimage_image_url: payload.pilgrimageImageUrl || emailPhoto('aldeia-verao').src,
    pilgrimage_dates: payload.pilgrimageDates || '',
    // Datas e estado numa só linha, por baixo do nome.
    pilgrimage_facts: [payload.pilgrimageDates, statusLabel].filter(Boolean).join(' · '),
    pilgrimage_vacancies: vacancies > 0 ? String(vacancies) : '',
    vacancies_phrase: vacanciesPhrase,
    booking_resume_url: payload.bookingResumeUrl || payload.pilgrimageUrl || marketingUrl('/peregrinacoes', payload),
    brochure_url: payload.brochureUrl || payload.pilgrimageUrl || marketingUrl('/peregrinacoes', payload),
    member_url: payload.memberUrl || marketingUrl('/tornar-membro', payload),
    donation_url: payload.donationUrl || marketingUrl('/donations', payload),
    referral_url: payload.referralUrl || marketingUrl('/member', payload),
    referral_code: payload.referralCode || '',
    invitee_name: safe(payload.inviteeName || '') || (locale === 'en' ? 'your friend' : 'a pessoa convidada'),
    inviter_name: safe(payload.inviterName || '') || (locale === 'en' ? 'your inviter' : 'quem convidou você'),
    store_credit: payload.storeCredit || (locale === 'en' ? '€2.50' : '€2,50'),
    product_title: payload.productTitle || '',
    product_price: payload.productPrice || '',
    product_url: payload.productUrl || '',
    product_image_url: payload.productImageUrl || '',
    member_area_url: marketingUrl('/member', payload),
    candles_url: marketingUrl('/member/velas', payload),
    novenas_url: marketingUrl('/member/novenas', payload),
    live_url: marketingUrl('/member/live', payload),
    learn_url: marketingUrl('/member/academy', payload),
    referral_reward: locale === 'en' ? '€2.50' : '€2,50',
    recommendation: payload.recommendation || '',
    app_url: APP_URL,
  };

  return value.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_, key: string) => variables[key] || '');
};

// Atribuição: todos os links do site em emails de marketing levam UTM
// (utm_campaign = template_key). Links de unsubscribe ficam limpos.
const MARKETING_UTM_SKIP = /unsubscribe|cancelar-subscricao/i;

const addMarketingUtm = (html: string, templateKey: string) =>
  html.replace(/href="([^"]+)"/g, (match, url: string) => {
    if (!url.startsWith(APP_URL)) return match;
    if (MARKETING_UTM_SKIP.test(url) || url.includes('utm_')) return match;
    const separator = url.includes('?') ? '&' : '?';
    return `href="${url}${separator}utm_source=email&utm_medium=marketing&utm_campaign=${encodeURIComponent(templateKey)}"`;
  });

export const renderMarketingTemplateEmail = (input: MarketingTemplatePayload) => {
  // O convite pessoal chega com o endereço português; em inglês abre a página inglesa.
  const payload: MarketingTemplatePayload = input.language === 'en' && input.referralUrl
    ? { ...input, referralUrl: input.referralUrl.replace(`${APP_URL}/convite/`, `${APP_URL}/en/invite/`) }
    : input;
  const baseTemplate =
    MARKETING_EMAIL_TEMPLATES[payload.templateKey as MarketingTemplateKey] ||
    MARKETING_EMAIL_TEMPLATES.brochure_followup_1;
  const locale = payload.language === 'en' ? 'en' : 'pt';
  const template =
    locale === 'en'
      ? { ...baseTemplate, ...MARKETING_EMAIL_TEMPLATE_EN[baseTemplate.key] }
      : baseTemplate;
  const subject = fillMarketingVariables(payload.subjectOverride || template.defaultSubject, payload, false);
  const bodyParagraphs = payload.bodyOverride
    ? payload.bodyOverride.split('\n').filter(Boolean)
    : template.paragraphs;
  const ctaUrl = localizeMarketingUrl(fillMarketingVariables(baseTemplate.ctaUrl(payload), payload), locale);
  if (baseTemplate.key === 'marian_2027_invitation' || baseTemplate.key === 'marian_2027_journey' || baseTemplate.key === 'marian_2027_practical') {
    return {
      subject,
      html: addMarketingUtm(renderMarian2027EditorialEmail({
        step: baseTemplate.key,
        locale,
        subject,
        preview: template.previewText,
        name: payload.name,
        image: payload.pilgrimageImageUrl || MARIAN_2027_STEPS.find((step) => step.key === baseTemplate.key)!.image,
        pilgrimageUrl: ctaUrl,
        unsubscribeUrl: payload.unsubscribeUrl,
      }), payload.utmCampaign || template.key),
      templateKey: template.key,
    };
  }
  // For pilgrimage-recommendation emails, adapt the main CTA to the pilgrimage state:
  // when the pilgrimage is on a waiting list, invite the reader to join the list.
  const RECOMMENDATION_KEYS = new Set(['brochure_followup_1', 'pilgrimage_testimony', 'pilgrimage_faq_objections']);
  const ctaLabel =
    RECOMMENDATION_KEYS.has(baseTemplate.key) && payload.pilgrimageStatus === 'waitlist'
      ? (locale === 'en' ? 'Join the Waiting List' : 'Entrar na Lista de Espera')
      : template.ctaLabel;
  const richContent =
    !payload.bodyOverride && baseTemplate.contentHtml
      ? fillMarketingVariables(baseTemplate.contentHtml(locale, payload), payload)
      : null;
  const productItems =
    Array.isArray(payload.products) && payload.products.length
      ? payload.products
      : baseTemplate.key === 'waitlist_book_recommendation' || baseTemplate.key === 'store_book_flash_sale'
        ? WAITLIST_RECOMMENDED_PRODUCTS
      : payload.productTitle || payload.productUrl
        ? [{
            title: payload.productTitle || null,
            price: payload.productPrice || null,
            imageUrl: payload.productImageUrl || null,
            url: payload.productUrl || null,
          }]
        : [];
  const productCard =
    baseTemplate.category === 'Loja'
      ? productItems
          .map((product) => (baseTemplate.key === 'store_book_flash_sale' ? PromoProductCard : ProductCard)({
            title: product.title || null,
            price: product.price || null,
            imageUrl: product.imageUrl || null,
            url: product.url || null,
            label: product.label || null,
            locale,
          }))
          .join('')
      : "";
  const articleCards =
    Array.isArray(payload.articles) && payload.articles.length
      ? payload.articles.map((article) => NewsletterArticleCard(article, locale)).join('')
      : '';

  const title = fillMarketingVariables(template.title, payload);
  const subtitle = fillMarketingVariables(template.subtitle, payload);
  const hero = baseTemplate.hero?.(locale, payload)
    || (baseTemplate.useHeroImage && payload.pilgrimageImageUrl ? { src: payload.pilgrimageImageUrl, alt: '' } : null);
  // A newsletter leva sempre o desenho de revista: a abertura da edição vem em bodyOverride.
  const customHtml = (!payload.bodyOverride || baseTemplate.key === 'newsletter_monthly') && baseTemplate.customHtml
    ? fillMarketingVariables(baseTemplate.customHtml({ locale, payload, title, subtitle, ctaLabel, ctaUrl }), payload)
    : null;

  return {
    subject,
    html: addMarketingUtm(Layout({
      title,
      preview: fillMarketingVariables(template.previewText, payload),
      locale,
      unsubscribeUrl: payload.unsubscribeUrl || null,
      children: customHtml ?? `
        ${Header({ title, subtitle, ...(hero ? { image: hero.src, imageAlt: hero.alt } : {}) })}
        ${Section({
          children: `
            ${richContent ?? bodyParagraphs.map((paragraph) => Text(fillMarketingVariables(paragraph, payload))).join('')}
            ${articleCards}
            ${productCard}
            ${Button({ label: ctaLabel, url: ctaUrl, size: baseTemplate.ctaSize || 'md' })}
          `,
        })}
      `,
    }), payload.utmCampaign || template.key),
    templateKey: template.key,
  };
};

// A ordem é a que o admin mostra.
export const MARKETING_EMAIL_TEMPLATES: Record<MarketingTemplateKey, MarketingTemplateDefinition> = {
  marian_2027_invitation: pilgrimageTemplates.marian_2027_invitation,
  marian_2027_journey: pilgrimageTemplates.marian_2027_journey,
  marian_2027_practical: pilgrimageTemplates.marian_2027_practical,
  brochure_followup_1: pilgrimageTemplates.brochure_followup_1,
  pilgrimage_testimony: pilgrimageTemplates.pilgrimage_testimony,
  pilgrimage_faq_objections: pilgrimageTemplates.pilgrimage_faq_objections,
  italy_medjugorje_launch: pilgrimageTemplates.italy_medjugorje_launch,
  italy_medjugorje_story: pilgrimageTemplates.italy_medjugorje_story,
  italy_medjugorje_value: pilgrimageTemplates.italy_medjugorje_value,
  italy_medjugorje_more_spots: pilgrimageTemplates.italy_medjugorje_more_spots,
  italy_medjugorje_sold_out: pilgrimageTemplates.italy_medjugorje_sold_out,
  italy_medjugorje_last_call: pilgrimageTemplates.italy_medjugorje_last_call,
  abandoned_registration_1: pilgrimageTemplates.abandoned_registration_1,
  abandoned_registration_faq: pilgrimageTemplates.abandoned_registration_faq,
  abandoned_registration_final: pilgrimageTemplates.abandoned_registration_final,
  waitlist_welcome: pilgrimageTemplates.waitlist_welcome,
  waitlist_open_spot: pilgrimageTemplates.waitlist_open_spot,
  waitlist_more_spots: pilgrimageTemplates.waitlist_more_spots,
  waitlist_garabandal_story: editorialTemplates.waitlist_garabandal_story,
  waitlist_book_recommendation: donationStoreTemplates.waitlist_book_recommendation,
  waitlist_mission_support: donationStoreTemplates.waitlist_mission_support,
  waitlist_member_invitation: memberTemplates.waitlist_member_invitation,
  payment_support: pilgrimageTemplates.payment_support,
  donation_thank_you: donationStoreTemplates.donation_thank_you,
  donation_thank_you_story: donationStoreTemplates.donation_thank_you_story,
  donor_to_member: memberTemplates.donor_to_member,
  member_invitation: memberTemplates.member_invitation,
  store_book_recommendation: donationStoreTemplates.store_book_recommendation,
  store_book_flash_sale: donationStoreTemplates.store_book_flash_sale,
  lead_to_member_welcome: memberTemplates.lead_to_member_welcome,
  lead_to_member_followup: memberTemplates.lead_to_member_followup,
  membership_renewal: memberTemplates.membership_renewal,
  member_referral_activation: memberTemplates.member_referral_activation,
  referral_activation: memberTemplates.referral_activation,
  share_mission: memberTemplates.share_mission,
  referral_reward_inviter: memberTemplates.referral_reward_inviter,
  referral_reward_invitee: memberTemplates.referral_reward_invitee,
  member_welcome: memberTemplates.member_welcome,
  member_pray_intentions: editorialTemplates.member_pray_intentions,
  member_novena_invite: editorialTemplates.member_novena_invite,
  newsletter_monthly: editorialTemplates.newsletter_monthly,
  member_learn_garabandal: editorialTemplates.member_learn_garabandal,
};

const MARKETING_EMAIL_TEMPLATE_EN: Partial<Record<MarketingTemplateKey, MarketingTemplateLocalizedContent>> = {
  ...pilgrimageTemplatesEn,
  ...editorialTemplatesEn,
  ...donationStoreTemplatesEn,
  ...memberTemplatesEn,
};
