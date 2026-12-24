/** Família: peregrinações (inscrição, pagamentos, lista de espera, campanhas). */
import { Button, Card, Code, Header, HeadingSmall, Highlight, InfoRow, Layout, LINK_STYLE, List, Note, NotePanel, Progress, Quote, Section, Steps, Text, Ticket, TitledList, contactMail, contactWa, escapeHtml, WHATSAPP_CONTACT_URL } from './ui';
import { emailPhoto, type EmailPhotoName } from './photos';
import { EMAIL_FONT_STACK, EMAIL_THEME } from './theme';
import { renderShowroomBookingConfirmation } from './booking-confirmation';
import { APP_URL } from '../config';
import type { EmailLocale, PilgrimagePaymentReminderInput, BrochureEmailInput, AbandonmentRecoveryInput, RegistrationRecoveryStep, BookingPaymentPlanUpdatedInput, EarlyAccessCodeEmailInput, MarketingTemplateKey, MarketingTemplatePayload, MarketingTemplateDefinition, MarketingTemplateLocalizedContent } from './types';
import { COLORS, formatCurrency, supportSentence, marketingUrl } from './helpers';

const DirectBookingFallback = ({
  primaryUrl,
  directUrl,
  locale,
}: {
  primaryUrl: string;
  directUrl?: string | null;
  locale: EmailLocale;
}) => {
  if (!directUrl || directUrl === primaryUrl) return '';

  const safeUrl = escapeHtml(directUrl);
  return Note(
    locale === 'en'
      ? `If the button has expired or does not work, <a href="${safeUrl}" style="${LINK_STYLE}">open your registration directly here</a>. This alternative still lets you pay without signing in.`
      : `Se o botão tiver expirado ou não funcionar, <a href="${safeUrl}" style="${LINK_STYLE}">abra diretamente a sua inscrição aqui</a>. Esta alternativa continua permitindo pagar sem iniciar sessão.`,
  );
};

// Real pilgrim testimonials (source: Supabase `testimonials` table). Native PT-BR + EN.
const REAL_TESTIMONIALS: { pt: string; en: string; author: string }[] = [
  {
    pt: 'Esta peregrinação aprofundou o meu encontro com Jesus e Maria. Uma viagem transformadora.',
    en: 'This pilgrimage deepened my encounter with Jesus and Mary. A truly transformative journey.',
    author: 'Danielle · Florianópolis',
  },
  {
    pt: 'Super recomendo. Itinerário perfeito, hospedagem excelente e presença real de Jesus e Nossa Senhora.',
    en: 'I highly recommend it. Perfect itinerary, excellent accommodation, and the real presence of Jesus and Our Lady.',
    author: 'Dani Silva · Curitiba',
  },
  {
    pt: 'Organização impecável, lugares lindos e muita fé. Não nos preocupamos com nada, só vivemos a graça!',
    en: 'Impeccable organization, beautiful places, and so much faith. We did not have to worry about anything; we simply lived the grace.',
    author: 'Mardja Cássia · Brasil',
  },
  {
    pt: 'Senti a presença forte de Maria e a alegria dos peregrinos. Minha fé foi profundamente fortalecida.',
    en: "I felt Mary's strong presence and the joy of the pilgrims. My faith was deeply strengthened.",
    author: 'Simone · Brasil',
  },
];

/* ------------------------- Peças só desta família ------------------------- */

const FONT = `font-family:${EMAIL_FONT_STACK};`;
const TABLE = 'role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"';
type Photo = { src: string; alt: string };
type ComposeContext = Parameters<NonNullable<MarketingTemplateDefinition['customHtml']>>[0];

const photo = (name: EmailPhotoName) => (locale: EmailLocale) => emailPhoto(name, locale);

/** Abertura com a fotografia própria do email e, quando ajuda, uma legenda por baixo. */
const Opening = ({ image, caption = '', title, subtitle }: { image: Photo; caption?: string; title: string; subtitle?: string }) =>
  caption
    ? `<table ${TABLE}><tr><td class="px" style="padding:28px 32px 0;">
        <img src="${image.src}" width="536" alt="${image.alt}" style="display:block;width:100%;max-width:536px;height:auto;border:0;border-radius:16px;">
        <p style="margin:10px 0 0;${FONT}font-size:14px;line-height:21px;color:${COLORS.textLight};">${caption}</p>
      </td></tr></table>${Header({ title, subtitle })}`
    : Header({ title, subtitle, image: image.src, imageAlt: image.alt });

/** Abertura curta: título à esquerda e a fotografia pequena à direita. Para pagamentos e acessos. */
const CompactOpening = ({ image, title, subtitle = '' }: { image: Photo; title: string; subtitle?: string }) => `
<table ${TABLE}><tr><td class="px" style="padding:40px 32px 0;">
  <table ${TABLE}><tr>
    <td valign="top" style="padding:0 20px 0 0;">
      <h1 class="ink" style="margin:0;${FONT}font-size:28px;line-height:34px;font-weight:600;letter-spacing:-0.7px;color:${COLORS.heading};">${title}</h1>
      ${subtitle ? `<p style="margin:8px 0 0;${FONT}font-size:16px;line-height:24px;color:${COLORS.textLight};">${subtitle}</p>` : ''}
    </td>
    <td width="120" valign="top" style="width:120px;"><img src="${image.src}" width="120" alt="${image.alt}" style="display:block;width:120px;height:auto;border:0;border-radius:12px;"></td>
  </tr></table>
</td></tr></table>`;

/** O número que decide o email, em letra muito grande. */
const BigFigure = ({ value, text = '', size = 52 }: { value: string; text?: string; size?: number }) => `
<table ${TABLE} style="margin:28px 0 24px;"><tr><td>
  <p class="ink" style="margin:0;${FONT}font-size:${size}px;line-height:${Math.round(size * 1.12)}px;font-weight:600;letter-spacing:-${(size * 0.035).toFixed(1)}px;color:${COLORS.heading};">${value}</p>
  ${text ? `<p style="margin:8px 0 0;${FONT}font-size:16px;line-height:25px;color:${COLORS.textLight};">${text}</p>` : ''}
</td></tr></table>`;

/** O caminho, paragem a paragem: dia (ou número) à esquerda, lugar e motivo à direita. */
const RouteList = (stops: { mark: string; place: string; note: string }[], markWidth = 76) => `
<table ${TABLE} style="margin:8px 0 28px;">
  ${stops.map((stop, i) => {
    const line = i === 0 ? '' : `border-top:1px solid ${COLORS.border};`;
    return `<tr>
      <td width="${markWidth}" valign="top" style="width:${markWidth}px;padding:12px 12px 12px 0;${line}${FONT}font-size:15px;line-height:23px;color:${COLORS.textLight};">${stop.mark}</td>
      <td valign="top" style="padding:12px 0;${line}${FONT}font-size:15px;line-height:23px;color:${COLORS.textLight};"><span class="ink" style="font-size:17px;font-weight:600;letter-spacing:-0.2px;color:${COLORS.heading};">${stop.place}</span><br>${stop.note}</td>
    </tr>`;
  }).join('')}
</table>`;

/** Pergunta e resposta, sem caixas. */
const Questions = (items: { q: string; a: string }[]) => TitledList(items.map((item) => ({ title: item.q, body: item.a })));

/** Testemunho em letra grande, para o email que vive das palavras dos peregrinos. */
const LargeQuote = (text: string, author: string) => `
<table ${TABLE} style="margin:34px 0;"><tr><td>
  <p class="ink" style="margin:0;${FONT}font-size:25px;line-height:34px;font-weight:600;letter-spacing:-0.6px;color:${COLORS.heading};">&ldquo;${text}&rdquo;</p>
  <p style="margin:12px 0 0;${FONT}font-size:15px;line-height:22px;color:${COLORS.textLight};">${author}</p>
</td></tr></table>`;

type Fact = { label: string; value: string };
const facts = (items: [string, string | null | undefined][]): Fact[] =>
  items.flatMap(([label, value]) => (value ? [{ label, value }] : []));

/** Valor em destaque por baixo do picotado do bilhete. */
const TicketAmount = (label: string, value: string, note = '') => `
  <p style="margin:0;${FONT}font-size:14px;line-height:20px;color:${COLORS.textLight};">${label}</p>
  <p class="ink" style="margin:2px 0 0;${FONT}font-size:32px;line-height:39px;font-weight:600;letter-spacing:-0.9px;color:${COLORS.heading};">${value}</p>
  ${note ? `<p style="margin:4px 0 0;${FONT}font-size:15px;line-height:23px;color:${COLORS.textLight};">${note}</p>` : ''}`;

// «15 de fevereiro de 2027»: mais fácil de ler do que 15/02/2027.
const longDate = (value: string | null | undefined, locale: EmailLocale) => {
  const parsed = value ? new Date(value) : null;
  if (!parsed || Number.isNaN(parsed.getTime())) return value ? escapeHtml(value) : '';
  return parsed.toLocaleDateString(locale === 'en' ? 'en-GB' : 'pt-BR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
};

const personName = (value?: string | null) => escapeHtml((value || '').trim());
const firstNameOf = (value?: string | null) => escapeHtml((value || '').trim().split(/\s+/)[0] || '');

const hello = ({ locale, payload }: Pick<ComposeContext, 'locale' | 'payload'>) => {
  const first = firstNameOf(payload.name);
  if (locale === 'en') return Text(first ? `Hello ${first},` : 'Hello, friend,');
  return Text(first ? `Olá ${first},` : 'Olá, amigo(a),');
};

/**
 * Datas e percurso das peregrinações com programa publicado, reconhecidas pelo
 * endereço que o email já leva. Sem correspondência, essas linhas não aparecem.
 */
const PUBLISHED_TRIPS: { slug: string; dates: Record<EmailLocale, string>; route: Record<EmailLocale, string[]> }[] = [
  {
    slug: 'peregrinacao-mariana-2027',
    dates: { pt: '11 a 24 de outubro de 2027', en: '11–24 October 2027' },
    route: {
      pt: ['Fátima', 'Garabandal', 'Lourdes', 'La Salette', 'Lisieux', 'Paris'],
      en: ['Fátima', 'Garabandal', 'Lourdes', 'La Salette', 'Lisieux', 'Paris'],
    },
  },
  {
    slug: 'italia-medjugorje-abril-2027',
    dates: { pt: '5 a 17 de abril de 2027', en: '5–17 April 2027' },
    route: {
      pt: ['Roma', 'Assis', 'Loreto', 'Lanciano', 'San Giovanni Rotondo', 'Medjugorje'],
      en: ['Rome', 'Assisi', 'Loreto', 'Lanciano', 'San Giovanni Rotondo', 'Medjugorje'],
    },
  },
];

const publishedTrip = (...urls: (string | null | undefined)[]) =>
  PUBLISHED_TRIPS.find((trip) => urls.some((url) => url?.includes(`/${trip.slug}`)));

// «La Salette» e «San Giovanni Rotondo» não se partem ao fim da linha.
const unbroken = (places: string[]) => places.map((place) => place.replace(/ /g, '&nbsp;'));

/** Bilhete da pessoa nos emails de marketing: só com o que o envio traz. */
const personTicket = ({ locale, payload }: ComposeContext, extra: [string, string | null | undefined][] = [], footer = '') => {
  const isEn = locale === 'en';
  const trip = publishedTrip(payload.bookingResumeUrl, payload.pilgrimageUrl);
  return Ticket({
    title: '{{pilgrimage_name}}',
    route: trip && unbroken(trip.route[locale]),
    facts: facts([
      [isEn ? 'Name' : 'Nome', personName(payload.name)],
      [isEn ? 'Dates' : 'Datas', payload.pilgrimageDates ? escapeHtml(payload.pilgrimageDates) : trip?.dates[locale]],
      ...extra,
    ]),
    footer,
  });
};

const testimonialCard = (locale: EmailLocale, index = 0) => {
  const t = REAL_TESTIMONIALS[index % REAL_TESTIMONIALS.length];
  return Quote(locale === 'en' ? t.en : t.pt, t.author);
};

/* ------------------------- Conhecer a peregrinação ------------------------- */

// Depois do roteiro: a pessoa já tem o PDF, falta-lhe ver as datas.
const brochureFollowupEmail = (ctx: ComposeContext) => {
  const isEn = ctx.locale === 'en';
  const status = ctx.payload.pilgrimageStatus === 'waitlist'
    ? (isEn ? 'Waiting list open' : 'Lista de espera aberta')
    : ctx.payload.pilgrimageStatus === 'open' ? (isEn ? 'Places open' : 'Vagas abertas') : null;
  return Opening({ image: emailPhoto('aldeia-nevoeiro', ctx.locale), title: ctx.title }) + Section({
    children: `
      ${hello(ctx)}
      ${Text(isEn
        ? 'You asked for the itinerary — and that already says something. Many who travel with us started with the same quiet curiosity.'
        : 'Você pediu o roteiro — e isso já diz muito. Muita gente que hoje viaja com a gente começou assim, com uma curiosidade simples.')}
      ${personTicket(ctx, [[isEn ? 'Registration' : 'Inscrições', status]])}
      ${Text(isEn
        ? 'If this feels like your moment, checking the dates is the natural next step. Our team accompanies the group from beginning to end.'
        : 'Se você sente que é o seu momento, ver as datas é o próximo passo natural. A nossa equipe acompanha o grupo do começo ao fim.')}
      ${Button({ label: ctx.ctaLabel, url: ctx.ctaUrl })}
      ${testimonialCard(ctx.locale, 1)}`,
  });
};

// O email é a voz dos peregrinos: uma frase em grande, outra mais discreta.
const pilgrimageTestimonyEmail = (ctx: ComposeContext) => {
  const isEn = ctx.locale === 'en';
  const main = REAL_TESTIMONIALS[3];
  return Opening({
    image: emailPhoto('grupo-pinheiros-brasil', ctx.locale),
    caption: isEn ? 'One of our groups at the Pines of Garabandal.' : 'Um dos nossos grupos nos Pinheiros de Garabandal.',
    title: ctx.title,
    subtitle: ctx.subtitle,
  }) + Section({
    children: `
      ${hello(ctx)}
      ${Text(isEn
        ? 'Garabandal is a small, hidden village in the mountains. This is what two pilgrims told us:'
        : 'Garabandal é uma aldeia pequena, escondida nas montanhas. Veja o que dois peregrinos nos contaram:')}
      ${LargeQuote(isEn ? main.en : main.pt, main.author)}
      ${testimonialCard(ctx.locale, 0)}
      ${Text(isEn
        ? 'If you feel this path may be yours, take your time with the programme.'
        : 'Se você sente que esse caminho pode ser o seu, veja o programa com calma.')}
      ${Button({ label: ctx.ctaLabel, url: ctx.ctaUrl })}`,
  });
};

// Perguntas com resposta curta. As condições de cada viagem estão na página.
const pilgrimageFaqEmail = (ctx: ComposeContext) => {
  const isEn = ctx.locale === 'en';
  return Opening({ image: emailPhoto('grupo-burgos', ctx.locale), title: ctx.title, subtitle: ctx.subtitle }) + Section({
    children: `
      ${hello(ctx)}
      ${Text(isEn
        ? '“I’d love to go, but…” It is normal to want everything clear before deciding. Here are the questions we hear most:'
        : '“Adoraria ir, mas…” É normal querer ter tudo claro antes de decidir. Estas são as dúvidas que mais ouvimos:')}
      ${Questions(isEn ? [
        { q: 'Can I pay in instalments?', a: 'Yes. The full price and the payment plan are on the pilgrimage page.' },
        { q: 'I would be travelling alone. Is that all right?', a: 'Yes. You can share a room with another pilgrim in the group or ask about a single room.' },
        { q: 'Are flights included?', a: 'It depends on the country you depart from. We explain your case before you confirm.' },
        { q: 'Who accompanies the group?', a: 'The Apostolate team travels with you.' },
        { q: 'What if my plans change?', a: 'The cancellation conditions are on the page. Read them before registering.' },
      ] : [
        { q: 'Posso pagar em parcelas?', a: 'Sim. O valor total e o parcelamento estão na página da peregrinação.' },
        { q: 'Vou sozinho(a). Tem problema?', a: 'Nenhum. Você pode dividir o quarto com outro peregrino do grupo ou perguntar pelo quarto individual.' },
        { q: 'Os voos estão incluídos?', a: 'Depende do país de onde você parte. Explicamos o seu caso antes de você confirmar.' },
        { q: 'Quem acompanha o grupo?', a: 'A equipe do Apostolado viaja com você.' },
        { q: 'E se os meus planos mudarem?', a: 'As condições de cancelamento estão na página. Leia antes de se inscrever.' },
      ])}
      ${Button({ label: ctx.ctaLabel, url: ctx.ctaUrl })}
      ${Text(isEn
        ? `Is your question not here? Message us on ${contactWa}. No pressure of any kind.`
        : `Sua dúvida não está aqui? Fale com a gente pelo ${contactWa}. Sem pressão nenhuma.`)}`,
  });
};

/* ------------------------------- Pagamento ------------------------------- */

const paymentSupportEmail = (ctx: ComposeContext) => {
  const isEn = ctx.locale === 'en';
  return CompactOpening({ image: emailPhoto('lourdes-gruta', ctx.locale), title: ctx.title }) + Section({
    children: `
      ${hello(ctx)}
      ${Text(isEn
        ? 'There may be a payment pending on your registration. We do not want you to lose your place over a small detail.'
        : 'Pode haver um pagamento pendente na sua inscrição. Não queremos que você perca a vaga por um detalhe.')}
      ${personTicket(ctx)}
      ${Button({ label: ctx.ctaLabel, url: ctx.ctaUrl })}
      ${Questions(isEn ? [
        { q: 'Not paid yet?', a: 'Open your registration and choose how you want to pay.' },
        { q: 'Already paid by bank transfer?', a: 'Upload the receipt in the same place and our team will confirm it.' },
        { q: 'Something not working?', a: `Message us on ${contactWa} and we will sort it out together.` },
      ] : [
        { q: 'Ainda não pagou?', a: 'Abra a sua inscrição e escolha como quer pagar.' },
        { q: 'Já pagou por transferência?', a: 'Envie o comprovante no mesmo lugar e a nossa equipe confirma.' },
        { q: 'Algo não funcionou?', a: `Fale com a gente pelo ${contactWa} e resolvemos juntos.` },
      ])}`,
  });
};

// Primeiro email de recuperação adaptado ao passo onde a pessoa parou. Cada
// texto só promete o que o formulário oferece de facto (prestações, formas de
// pagamento, opções de quarto); dúvidas de voos seguem para a equipa.
const REGISTRATION_STEP_RECOVERY: Record<RegistrationRecoveryStep, Record<EmailLocale, { intro: string; title: string; desc: string; checklistTitle: string; items: string[] }>> = {
  dados: {
    pt: {
      intro: 'Você começou a inscrição para <strong>{{pilgrimage_name}}</strong> e já deu o primeiro passo. Faltam só os dados de cada peregrino — leva poucos minutos.',
      title: 'Faltam só os seus dados',
      desc: 'Nome, data de nascimento e endereço de cada pessoa. Pode retomar exatamente onde parou.',
      checklistTitle: 'Tenha em mãos',
      items: ['Nome completo de cada peregrino', 'Data de nascimento', 'Endereço completo', 'CPF ou NIF, se quiser a nota no seu nome'],
    },
    en: {
      intro: 'You started registering for <strong>{{pilgrimage_name}}</strong> and already took the first step. Only each pilgrim’s details are missing — it takes a few minutes.',
      title: 'Only your details are missing',
      desc: 'Name, date of birth and address for each person. You can pick up exactly where you left off.',
      checklistTitle: 'Have this at hand',
      items: ['Full name of each pilgrim', 'Date of birth', 'Full address', 'Tax number, if you want the invoice in your name'],
    },
  },
  quartos: {
    pt: {
      intro: 'Sua inscrição para <strong>{{pilgrimage_name}}</strong> ficou na escolha do quarto. Os seus dados já estão preenchidos — falta pouco.',
      title: 'Falta só escolher o quarto',
      desc: 'Pode escolher cama de casal ou camas separadas e indicar com quem quer ficar. Se viaja sozinho, pode dividir o quarto com outro peregrino do grupo.',
      checklistTitle: 'Opções de quarto',
      items: ['Cama de casal ou camas separadas', 'Ficar com um amigo ou familiar do grupo', 'Dividir com outro peregrino, se viaja sozinho'],
    },
    en: {
      intro: 'Your registration for <strong>{{pilgrimage_name}}</strong> stopped at the room choice. Your details are already filled in — you are almost there.',
      title: 'Only the room is left',
      desc: 'Choose a double bed or twin beds and tell us who you want to share with. If you travel alone, you can share with another pilgrim in the group.',
      checklistTitle: 'Room options',
      items: ['Double bed or twin beds', 'Stay with a friend or relative in the group', 'Share with another pilgrim if you travel alone'],
    },
  },
  voos: {
    pt: {
      intro: 'Sua inscrição para <strong>{{pilgrimage_name}}</strong> ficou na parte dos voos. É normal ter dúvidas aqui: o que está incluído depende do país de onde você parte.',
      title: 'Dúvidas sobre os voos?',
      desc: 'Conte pra gente de onde vai partir e explicamos o seu caso antes de confirmar.',
      checklistTitle: 'A gente ajuda com',
      items: ['O que está incluído para o seu país', 'Como chegar ao ponto de encontro do grupo', 'Datas e horários de chegada e volta'],
    },
    en: {
      intro: 'Your registration for <strong>{{pilgrimage_name}}</strong> stopped at the flights section. Questions here are normal: what is included depends on the country you depart from.',
      title: 'Questions about flights?',
      desc: 'Tell us where you will depart from and we will explain your specific case before you confirm.',
      checklistTitle: 'We can help with',
      items: ['What is included for your country', 'How to reach the group meeting point', 'Arrival and return dates and times'],
    },
  },
  pagamento: {
    pt: {
      intro: 'Você estava quase lá: sua inscrição para <strong>{{pilgrimage_name}}</strong> chegou ao pagamento. Falta só escolher como quer pagar.',
      title: 'Falta só o último passo',
      desc: 'Pode pagar por PIX, cartão, MB WAY ou transferência, e dividir o valor em prestações.',
      checklistTitle: 'Formas de pagar',
      items: ['Pagamento em prestações', 'PIX, cartão, MB WAY ou transferência', 'A equipe confirma tudo com você depois da inscrição'],
    },
    en: {
      intro: 'You were almost there: your registration for <strong>{{pilgrimage_name}}</strong> reached the payment step. Only the payment method is left.',
      title: 'Just the last step left',
      desc: 'You can pay by card, MB WAY or bank transfer, and split the amount into instalments.',
      checklistTitle: 'Ways to pay',
      items: ['Payment in instalments', 'Card, MB WAY or bank transfer', 'The team confirms everything with you after registration'],
    },
  },
};

// Onde a pessoa parou, passo a passo. O passo dos voos só existe em algumas inscrições.
const registrationProgress = (locale: EmailLocale, step: RegistrationRecoveryStep) => {
  const isEn = locale === 'en';
  const labels: Record<RegistrationRecoveryStep, string> = isEn
    ? { dados: 'Details', quartos: 'Room', voos: 'Flights', pagamento: 'Payment' }
    : { dados: 'Dados', quartos: 'Quarto', voos: 'Voos', pagamento: 'Pagamento' };
  const order: RegistrationRecoveryStep[] = step === 'voos' ? ['dados', 'quartos', 'voos', 'pagamento'] : ['dados', 'quartos', 'pagamento'];
  const current = order.indexOf(step);
  return `<table ${TABLE}><tr>${order.map((key, i) => {
    const color = i < current ? EMAIL_THEME.brand : i === current ? COLORS.heading : '#dbe2ee';
    const state = i < current ? (isEn ? 'Done' : 'Feito') : i === current ? (isEn ? 'You are here' : 'Você está aqui') : '&nbsp;';
    return `<td width="${Math.floor(100 / order.length)}%" valign="top" style="width:${Math.floor(100 / order.length)}%;padding:0 ${i === order.length - 1 ? 0 : 6}px 0 0;">
      <table ${TABLE}><tr><td height="6" bgcolor="${color}" style="height:6px;line-height:6px;font-size:0;background:${color};border-radius:3px;">&nbsp;</td></tr></table>
      <p class="ink" style="margin:9px 0 0;${FONT}font-size:14px;line-height:20px;font-weight:600;letter-spacing:-0.2px;color:${i > current ? COLORS.textLight : COLORS.heading};">${labels[key]}</p>
      <p style="margin:1px 0 0;${FONT}font-size:13px;line-height:18px;color:${COLORS.textLight};">${state}</p>
    </td>`;
  }).join('')}</tr></table>`;
};

/* --------------------------- Inscrição por acabar --------------------------- */

// 1.º email: o bilhete da pessoa, ainda por concluir, e o caminho de volta.
const abandonedStartEmail = (ctx: ComposeContext) => {
  const isEn = ctx.locale === 'en';
  const step = ctx.payload.registrationStep;
  const copy = step ? REGISTRATION_STEP_RECOVERY[step]?.[ctx.locale] : undefined;
  const opening = Opening({ image: emailPhoto('aldeia-por-do-sol', ctx.locale), title: ctx.title });
  if (step && copy) {
    return opening + Section({
      children: `
        ${hello(ctx)}
        ${Text(copy.intro)}
        ${personTicket(ctx, [], registrationProgress(ctx.locale, step))}
        ${HeadingSmall(copy.title)}
        ${Text(copy.desc)}
        ${Button({ label: ctx.ctaLabel, url: ctx.ctaUrl })}
        ${List(copy.checklistTitle, copy.items)}
        ${Text(supportSentence(ctx.locale))}`,
    });
  }
  return opening + Section({
    children: `
      ${hello(ctx)}
      ${Text(isEn
        ? 'You started registering but did not finish. It happens — an interruption, a question, a little more time to decide.'
        : 'Você começou a inscrição, mas não concluiu. Acontece — uma interrupção, uma dúvida, um tempo a mais para decidir.')}
      ${personTicket(ctx, [[isEn ? 'Registration' : 'Inscrição', isEn ? 'Not finished yet' : 'Por concluir']])}
      ${Text(isEn
        ? 'Places are limited, but yours can still be secured. Pick up where you left off.'
        : 'As vagas são limitadas, mas a sua ainda pode ser garantida. Retome de onde parou.')}
      ${Button({ label: ctx.ctaLabel, url: ctx.ctaUrl })}
      ${Steps(isEn ? 'Three quick steps' : 'Três passos rápidos', isEn
        ? ['Resume the registration.', 'Confirm your details, room and payment method.', 'Our team confirms everything with you.']
        : ['Retome a inscrição.', 'Confirme seus dados, o quarto e a forma de pagamento.', 'A nossa equipe confirma tudo com você.'])}
      ${Text(supportSentence(ctx.locale))}`,
  });
};

// 2.º email: só respostas, para quem parou numa dúvida.
const abandonedFaqEmail = (ctx: ComposeContext) => {
  const isEn = ctx.locale === 'en';
  return Opening({ image: emailPhoto('grupo-capela', ctx.locale), title: ctx.title, subtitle: ctx.subtitle }) + Section({
    children: `
      ${hello(ctx)}
      ${Text(isEn
        ? 'When a registration for <strong>{{pilgrimage_name}}</strong> is left unfinished, there is often one concrete question behind it. Is yours here?'
        : 'Quando uma inscrição para <strong>{{pilgrimage_name}}</strong> fica pela metade, quase sempre há uma dúvida concreta por trás. A sua está aqui?')}
      ${Questions(isEn ? [
        { q: 'How can I pay?', a: 'In full or in instalments. You see every option before you confirm.' },
        { q: 'Who will I share a room with?', a: 'With whoever you choose. If you travel alone, you can share with another pilgrim in the group.' },
        { q: 'How do I get there?', a: 'Tell us where you depart from and we explain your case, flights included.' },
        { q: 'And if my plans change?', a: 'Ask us about the conditions before confirming. We prefer you to decide in peace.' },
      ] : [
        { q: 'Como posso pagar?', a: 'De uma vez ou em parcelas. Você vê todas as opções antes de confirmar.' },
        { q: 'Com quem vou dividir o quarto?', a: 'Com quem você escolher. Se viaja sozinho(a), pode dividir com outro peregrino do grupo.' },
        { q: 'Como chego até lá?', a: 'Conte de onde você parte e explicamos o seu caso, incluindo os voos.' },
        { q: 'E se os meus planos mudarem?', a: 'Pergunte pelas condições antes de confirmar. Preferimos que você decida em paz.' },
      ])}
      ${Button({ label: ctx.ctaLabel, url: ctx.ctaUrl })}
      ${Text(supportSentence(ctx.locale))}`,
  });
};

// 3.º email: uma carta curta, sem listas nem insistência.
const abandonedFinalEmail = (ctx: ComposeContext) => {
  const isEn = ctx.locale === 'en';
  return Opening({ image: emailPhoto('nossa-senhora', ctx.locale), title: ctx.title }) + Section({
    children: `
      ${hello(ctx)}
      ${Text(isEn
        ? 'This is the last email we will send about your registration for <strong>{{pilgrimage_name}}</strong>. If this is not the right moment, we leave it here with respect.'
        : 'Este é o último email que enviamos sobre a sua inscrição em <strong>{{pilgrimage_name}}</strong>. Se este não for o momento certo, ficamos por aqui com respeito.')}
      ${Text(isEn
        ? 'If this pilgrimage still speaks to your heart, your registration is waiting where you left it.'
        : 'Se essa peregrinação ainda fala ao seu coração, a sua inscrição está esperando onde você a deixou.')}
      ${Button({ label: ctx.ctaLabel, url: ctx.ctaUrl })}
      ${testimonialCard(ctx.locale, 0)}
      ${Text(isEn
        ? `Would you rather talk first? We are on ${contactWa}, without pressure.`
        : `Prefere conversar antes? Estamos no ${contactWa}, sem pressão.`)}`,
  });
};

/* ---------------------------- Itália e Medjugorje ---------------------------- */

// Números reais da peregrinação (tabela `pilgrimages`, slug abaixo). O
// `pricing_config.scarcity_fill_pct` do site está alinhado com `scarcityPct`
// para que email e página pública nunca digam coisas diferentes.
const ITALY_CAMPAIGN = {
  slug: 'italia-medjugorje-abril-2027',
  scarcityPct: 75,
  landPriceEur: 1850,
  depositEur: 500,
  singleSupplementEur: 950,
  installments: 10,
  path: { pt: '/peregrinacoes/italia-medjugorje-abril-2027', en: '/en/pilgrimages/italia-medjugorje-abril-2027' },
  dates: { pt: '5 a 17 de abril de 2027', en: '5–17 April 2027' },
  deadline: { pt: '30 de novembro de 2026', en: '30 November 2026' },
  price: { pt: '1.850 €', en: '€1,850' },
  deposit: { pt: '500 €', en: '€500' },
  single: { pt: '950 €', en: '€950' },
  stops: [
    { pt: 'Roma', en: 'Rome', note: { pt: 'Vaticano e Basílicas Maiores', en: 'The Vatican and the Major Basilicas' } },
    { pt: 'Cássia', en: 'Cascia', note: { pt: 'Santa Rita', en: 'Saint Rita' } },
    { pt: 'Perúgia', en: 'Perugia', note: { pt: 'coração da Úmbria', en: 'the heart of Umbria' } },
    { pt: 'Assis', en: 'Assisi', note: { pt: 'São Francisco e Santa Clara', en: 'Saint Francis and Saint Clare' } },
    { pt: 'Loreto', en: 'Loreto', note: { pt: 'a Santa Casa de Nazaré', en: 'the Holy House of Nazareth' } },
    { pt: 'Lanciano', en: 'Lanciano', note: { pt: 'o milagre eucarístico', en: 'the Eucharistic miracle' } },
    { pt: 'San Giovanni Rotondo', en: 'San Giovanni Rotondo', note: { pt: 'Padre Pio', en: 'Padre Pio' } },
    { pt: 'Monte Gargano', en: 'Monte Gargano', note: { pt: 'gruta de São Miguel Arcanjo', en: 'the cave of Saint Michael the Archangel' } },
    { pt: 'Pompeia', en: 'Pompeii', note: { pt: 'Nossa Senhora do Rosário', en: 'Our Lady of the Rosary' } },
    { pt: 'Medjugorje', en: 'Medjugorje', note: { pt: 'onde a peregrinação termina', en: 'where the pilgrimage ends' } },
  ],
};

const italyUrl = (locale: EmailLocale) => `${APP_URL}${ITALY_CAMPAIGN.path[locale === 'en' ? 'en' : 'pt']}`;

// Conversão de moeda para leitura: o valor cobrado é sempre o de EUR, por isso
// a conversão aparece sempre ao lado e marcada como aproximada.
const italyLocalPrice = (eur: number, payload: MarketingTemplatePayload) => {
  const rate = Number(payload.localCurrency?.rate || 0);
  const code = String(payload.localCurrency?.code || '');
  if (!rate || !code || code === 'EUR') return '';
  const localeTag = code === 'BRL' ? 'pt-BR' : 'en-US';
  return new Intl.NumberFormat(localeTag, {
    style: 'currency',
    currency: code,
    maximumFractionDigits: 0,
  }).format(eur * rate);
};

// A única fotografia de Itália que temos (Roma), reduzida pelo nosso Supabase.
const italyRomePhoto = (locale: EmailLocale): Photo => ({
  src: 'https://pntzzuxzjnzksubbjfvj.supabase.co/storage/v1/render/image/public/site-content/pilgrimages/itinerary/1784892781055_6huve4m.jpg?width=1072&quality=75',
  alt: locale === 'en' ? 'The Trevi Fountain in Rome' : 'A Fontana di Trevi, em Roma',
});

// Vagas — a percentagem é a mesma que o site mostra na pill.
const italyScarcityBar = (locale: EmailLocale) => {
  const isEn = locale === 'en';
  const pct = ITALY_CAMPAIGN.scarcityPct;
  return Highlight({
    value: isEn ? `${pct}% of the places are gone` : `${pct}% das vagas já foram`,
    text: isEn
      ? 'The remaining places are the last of this pilgrimage. There is no second departure in 2027.'
      : 'As vagas que restam são as últimas desta peregrinação. Não há uma segunda saída em 2027.',
    extra: `<div style="margin:18px 0 0;">${Progress({ percent: pct })}</div>
      <p style="margin:14px 0 0;${FONT}font-size:15px;line-height:22px;"><a href="${italyUrl(locale)}" style="${LINK_STYLE}">${isEn ? 'See the remaining places' : 'Ver as vagas que restam'}</a></p>`,
  });
};

const italyTicket = (ctx: ComposeContext, extra: [string, string | null | undefined][] = [], footer = '') => {
  const isEn = ctx.locale === 'en';
  return Ticket({
    title: isEn ? 'Italy and Medjugorje' : 'Itália e Medjugorje',
    route: unbroken(PUBLISHED_TRIPS[1].route[ctx.locale]),
    facts: facts([
      [isEn ? 'Name' : 'Nome', personName(ctx.payload.name)],
      [isEn ? 'Dates' : 'Datas', ITALY_CAMPAIGN.dates[ctx.locale]],
      ...extra,
    ]),
    footer,
  });
};

// CTA secundário: quem tem dúvida raramente clica no botão principal, mas fala
// no WhatsApp. Os emails saem de no-reply@, por isso nunca pedimos resposta.
const italyTalkToUs = (locale: EmailLocale) => Text(locale === 'en'
  ? `Any question — flights, rooms, travelling alone, instalments — message us on ${contactWa} or email ${contactMail}. A real person answers.`
  : `Qualquer dúvida — voos, quarto, viajar sozinho(a), parcelamento — fale com a gente pelo ${contactWa} ou por ${contactMail}. Quem responde é uma pessoa de verdade.`);

// 1. O roteiro é o email: dez paragens, numeradas.
const italyLaunchEmail = (ctx: ComposeContext) => {
  const isEn = ctx.locale === 'en';
  return Opening({ image: italyRomePhoto(ctx.locale), title: ctx.title, subtitle: ctx.subtitle }) + Section({
    children: `
      ${hello(ctx)}
      ${Text(isEn
        ? 'In April 2027 the Garabandal Apostolate is taking a group from Rome to Medjugorje, passing by the tomb of Padre Pio.'
        : 'Em abril de 2027 o Apostolado de Garabandal leva um grupo de Roma a Medjugorje, passando pelo túmulo do Padre Pio.')}
      ${italyScarcityBar(ctx.locale)}
      ${Button({ label: ctx.ctaLabel, url: ctx.ctaUrl })}
      ${HeadingSmall(isEn ? 'From Rome to Medjugorje' : 'De Roma a Medjugorje')}
      ${RouteList(ITALY_CAMPAIGN.stops.map((stop, i) => ({ mark: String(i + 1), place: stop[ctx.locale], note: stop.note[ctx.locale].replace(/^./, (letter) => letter.toUpperCase()) })), 32)}
      ${testimonialCard(ctx.locale, 1)}`,
  });
};

// 2. A ligação a Garabandal: as meninas, Conchita e o Padre Pio.
const italyStoryEmail = (ctx: ComposeContext) => {
  const isEn = ctx.locale === 'en';
  return Opening({
    image: emailPhoto('meninas', ctx.locale),
    caption: isEn ? 'The girls of Garabandal in the 1960s.' : 'As meninas de Garabandal nos anos 60.',
    title: ctx.title,
    subtitle: ctx.subtitle,
  }) + Section({
    children: `
      ${hello(ctx)}
      ${Text(isEn
        ? 'There is a reason this pilgrimage goes to Italy — and it is not tourism.'
        : 'Existe um motivo para esta peregrinação passar pela Itália — e não é turismo.')}
      ${Text(isEn
        ? 'When Conchita went to San Giovanni Rotondo, <strong>Padre Pio</strong> had already died. Even so, she was given his veil and the message he had left for her.'
        : 'Quando Conchita foi a San Giovanni Rotondo, o <strong>Padre Pio</strong> já tinha morrido. Ainda assim, entregaram a ela o véu dele e a mensagem que ele havia deixado.')}
      ${Text(isEn
        ? 'The two stories are tied together. Medjugorje continues the same call to prayer, fasting and conversion.'
        : 'As duas histórias estão ligadas. E Medjugorje continua o mesmo chamado à oração, ao jejum e à conversão.')}
      ${Button({ label: ctx.ctaLabel, url: ctx.ctaUrl })}
      ${HeadingSmall(isEn ? 'Four moments of this journey' : 'Quatro momentos deste caminho')}
      ${TitledList(isEn ? [
        { title: 'San Giovanni Rotondo', body: 'Mass at the tomb of Padre Pio.' },
        { title: 'Lanciano', body: 'The Eucharistic miracle, still visible today.' },
        { title: 'Assisi', body: 'The tombs of Saint Francis and Saint Clare.' },
        { title: 'Medjugorje', body: 'Apparition Hill and the evening prayer programme.' },
      ] : [
        { title: 'San Giovanni Rotondo', body: 'Missa junto ao túmulo do Padre Pio.' },
        { title: 'Lanciano', body: 'O milagre eucarístico, visível até hoje.' },
        { title: 'Assis', body: 'Os túmulos de São Francisco e de Santa Clara.' },
        { title: 'Medjugorje', body: 'A Colina das Aparições e o programa de oração da noite.' },
      ])}`,
  });
};

// 3. O preço é a imagem deste email. Valores de leitura: nenhum cálculo de pagamento vive aqui.
const italyValueEmail = (ctx: ComposeContext) => {
  const { locale, payload } = ctx;
  const isEn = locale === 'en';
  const { landPriceEur, depositEur, singleSupplementEur, installments } = ITALY_CAMPAIGN;
  const instalment = (landPriceEur - depositEur) / installments;
  const localLand = italyLocalPrice(landPriceEur, payload);
  const beside = (eur: number) => {
    const value = italyLocalPrice(eur, payload);
    return value ? `<br><span style="color:${COLORS.textLight};font-weight:400;white-space:nowrap;">≈ ${value}</span>` : '';
  };
  return Header({ title: ctx.title, subtitle: ctx.subtitle }) + Section({
    children: `
      ${hello(ctx)}
      ${Text(isEn ? 'Here is everything, with nothing hidden.' : 'Aqui está tudo, sem letras miúdas.')}
      ${BigFigure({
        value: ITALY_CAMPAIGN.price[locale],
        size: 64,
        text: `${localLand ? `≈ ${localLand}. ` : ''}${isEn
          ? `Per person, for ${ITALY_CAMPAIGN.stops.length} shrines in 13 days. Flights not included.`
          : `Por pessoa, para ${ITALY_CAMPAIGN.stops.length} santuários em 13 dias. Sem o voo.`}`,
      })}
      ${Card({
        children: `
          ${InfoRow({ label: isEn ? 'Registration (deposit)' : 'Inscrição (entrada)', value: `${ITALY_CAMPAIGN.deposit[locale]}${beside(depositEur)}` })}
          ${InfoRow({
            label: isEn ? `The rest, in up to ${installments} interest-free instalments` : `O restante, em até ${installments}x sem juros`,
            value: `${isEn ? `€${Math.round(instalment)}` : `${Math.round(instalment)} €`}${beside(instalment)}`,
          })}
          ${InfoRow({ label: isEn ? 'Single room (optional)' : 'Quarto individual (opcional)', value: `+ ${ITALY_CAMPAIGN.single[locale]}${beside(singleSupplementEur)}`, isLast: true })}`,
      })}
      ${Note(`${isEn
        ? 'Pay by card, bank transfer, MB WAY or Multibanco (Portugal), or PIX (Brazil).'
        : 'Pague por PIX (Brasil), cartão, MB WAY, Multibanco ou transferência bancária.'}${localLand ? (isEn
        ? ' Amounts are charged in euros; the conversion is approximate.'
        : ' Os valores são cobrados em euros; a conversão é aproximada.') : ''}`)}
      ${Button({ label: ctx.ctaLabel, url: ctx.ctaUrl })}
      ${List(isEn ? 'Included' : 'Está incluído', isEn
        ? ['4★ hotels', 'All meals, with drinks', 'Coach travel throughout', 'Airport transfers']
        : ['Hotéis 4★', 'Todas as refeições, com bebidas', 'Transporte de ônibus em todo o percurso', 'Traslados do aeroporto'])}
      ${List(isEn ? 'Not included' : 'Não está incluído', isEn
        ? ['Travel insurance', 'Flights. From Portugal or Brazil you travel on our agency’s flight package, paid directly to the agency. From any other country you book your own: you need to be in Rome by 10:00 on 5 April 2027.']
        : ['Seguro de viagem', 'Voos. De Portugal ou do Brasil, você viaja no pacote aéreo da nossa agência, pago direto à agência. De outro país, compra a própria passagem: precisa estar em Roma até as 10h do dia 5 de abril de 2027.'])}
      ${NotePanel(
        isEn ? 'Your place also builds something' : 'A sua vaga também constrói algo',
        isEn
          ? 'Part of what this pilgrimage raises goes to the Apostolate’s mission house project in Garabandal.'
          : 'Parte do que esta peregrinação arrecada vai para o projeto da casa de missão do Apostolado em Garabandal.',
      )}
      ${italyTalkToUs(locale)}`,
  });
};

// 4. A data-limite manda; o resto cabe no bilhete.
const italyLastCallEmail = (ctx: ComposeContext) => {
  const { locale, payload } = ctx;
  const isEn = locale === 'en';
  const localLand = italyLocalPrice(ITALY_CAMPAIGN.landPriceEur, payload);
  return Opening({
    image: emailPhoto('rosario-murillo', locale),
    caption: isEn
      ? 'Our Lady of the Rosary, by Murillo. Her shrine in Pompeii is one of the stops.'
      : 'Nossa Senhora do Rosário, de Murillo. O santuário dela em Pompeia é uma das paradas.',
    title: ctx.title,
    subtitle: isEn ? 'Italy and Medjugorje' : 'Itália e Medjugorje',
  }) + Section({
    children: `
      ${hello(ctx)}
      ${Text(isEn
        ? 'This is the last email we will send you about this pilgrimage. If the timing is not right, we leave it here with respect.'
        : 'Este é o último email que enviamos sobre esta peregrinação. Se o momento não for o certo, ficamos por aqui com respeito.')}
      ${BigFigure({
        value: isEn ? '30 November' : '30 de novembro',
        size: 42,
        text: isEn
          ? 'Registrations close. After that the group is closed with the travel agency and no one else can be added.'
          : 'As inscrições fecham. Depois disso o grupo é fechado com a agência e não é possível acrescentar mais ninguém.',
      })}
      ${italyTicket(ctx, [
        [isEn ? 'Price, without flights' : 'Valor, sem o voo', `${ITALY_CAMPAIGN.price[locale]}${localLand ? `<br><span style="font-weight:400;color:${COLORS.textLight};">≈ ${localLand}</span>` : ''}`],
        [isEn ? 'Payment' : 'Pagamento', isEn ? `Up to ${ITALY_CAMPAIGN.installments} interest-free instalments` : `Em até ${ITALY_CAMPAIGN.installments}x sem juros`],
      ], Progress({
        percent: ITALY_CAMPAIGN.scarcityPct,
        left: isEn ? `${ITALY_CAMPAIGN.scarcityPct}% of the places are gone` : `${ITALY_CAMPAIGN.scarcityPct}% das vagas já foram`,
      }))}
      ${Button({ label: ctx.ctaLabel, url: ctx.ctaUrl })}
      ${testimonialCard(locale, 2)}
      ${italyTalkToUs(locale)}`,
  });
};

// Email curto de propósito: o número de vagas e o botão. Quem quiser datas,
// roteiro e preço detalhado clica e lê na página da peregrinação.
const italyMoreSpotsEmail = (ctx: ComposeContext) => {
  const { locale, payload } = ctx;
  const isEn = locale === 'en';
  const spots = Math.max(0, Number(payload.pilgrimageVacancies ?? 0));
  const headline = isEn
    ? `${spots} special ${spots === 1 ? 'place' : 'places'}`
    : `${spots} ${spots === 1 ? 'vaga especial' : 'vagas especiais'}`;
  return Opening({ image: italyRomePhoto(locale), title: ctx.title }) + Section({
    children: `
      ${hello(ctx)}
      ${Text(isEn
        ? 'You are on the waiting list, so you are hearing first. We have opened:'
        : 'Você está na lista de espera, por isso fica sabendo primeiro. Abrimos:')}
      ${spots > 0 ? BigFigure({ value: headline, size: 40 }) : ''}
      ${italyTicket(ctx, [
        [isEn ? 'Price, without flights' : 'Valor, sem o voo', ITALY_CAMPAIGN.price[locale]],
        [isEn ? 'Payment' : 'Pagamento', isEn ? `Up to ${ITALY_CAMPAIGN.installments} interest-free instalments` : `Em até ${ITALY_CAMPAIGN.installments}x sem juros`],
      ])}
      ${Button({ label: ctx.ctaLabel, url: ctx.ctaUrl, size: 'lg' })}`,
  });
};

// Aviso factual de encerramento. Não reutiliza a barra de escassez nem qualquer
// percentagem manual: esta comunicação só afirma que o grupo está completo e
// não promete vagas adicionais.
const italySoldOutEmail = (ctx: ComposeContext) => {
  const isEn = ctx.locale === 'en';
  return Opening({ image: emailPhoto('nossa-senhora', ctx.locale), title: ctx.title, subtitle: ctx.subtitle }) + Section({
    children: `
      ${hello(ctx)}
      ${Text(isEn
        ? 'The group for <strong>Italy and Medjugorje 2027</strong> is complete, and there are no additional confirmed places at this time.'
        : 'O grupo da <strong>Itália e Medjugorje 2027</strong> está completo e, neste momento, não há vagas adicionais confirmadas.')}
      ${Text(isEn
        ? 'We are grateful for the trust of everyone who hoped to go. We will announce the next pilgrimage as soon as its programme and registration details are ready.'
        : 'Agradecemos a confiança de todos os que desejaram ir. Anunciaremos a próxima peregrinação assim que o programa e as condições de inscrição estiverem prontos.')}
      ${Button({ label: ctx.ctaLabel, url: ctx.ctaUrl })}
      ${Text(isEn ? 'Thank you for walking with the Apostolate. You remain in our prayers.' : 'Obrigado por caminhar com o Apostolado. Você continua nas nossas orações.')}`,
  });
};

/* ------------------------------ Lista de espera ------------------------------ */

// Confirmação tranquila: o que ficou guardado e o que acontece a seguir.
const waitlistWelcomeEmail = (ctx: ComposeContext) => {
  const { payload } = ctx;
  const isEn = ctx.locale === 'en';
  const saved = facts([
    [isEn ? 'Name' : 'Nome', personName(payload.name)],
    [isEn ? 'We will write to' : 'Avisamos em', payload.email ? `<span style="word-break:break-word;">${escapeHtml(payload.email).replace('@', '<wbr>@')}</span>` : ''],
    [isEn ? 'Dates' : 'Datas', payload.pilgrimageDates ? escapeHtml(payload.pilgrimageDates) : ''],
  ]);
  return Opening({ image: emailPhoto('irmas-pinheiros', ctx.locale), title: ctx.title }) + Section({
    children: `
      ${hello(ctx)}
      ${Text(isEn
        ? 'Your interest has been registered. You do not need to do anything else.'
        : 'Seu interesse ficou registrado. Você não precisa fazer mais nada.')}
      ${Ticket({
        title: payload.pilgrimageName ? '{{pilgrimage_name}}' : (isEn ? 'Waiting list' : 'Lista de espera'),
        route: payload.pilgrimageName ? [isEn ? 'Waiting list' : 'Lista de espera'] : undefined,
        facts: saved,
      })}
      ${Steps(isEn ? 'What happens now' : 'O que acontece agora', isEn
        ? ['We keep your interest on the list.', 'If a place or a new date opens, we write to you.', 'You decide calmly whether it is the right moment.']
        : ['Guardamos o seu interesse na lista.', 'Se abrir uma vaga ou uma nova data, escrevemos para você.', 'Você decide com calma se é o momento certo.'])}
      ${Text(isEn
        ? 'Meanwhile, another date or group may suit you.'
        : 'Enquanto isso, talvez outra data ou outro grupo sirva para você.')}
      ${Button({ label: ctx.ctaLabel, url: ctx.ctaUrl })}
      ${Text(supportSentence(ctx.locale))}`,
  });
};

// Alerta: o número real de vagas dentro do bilhete da pessoa e o botão logo a seguir.
const waitlistOpenSpotEmail = (ctx: ComposeContext) => {
  const { payload } = ctx;
  const isEn = ctx.locale === 'en';
  const spots = Math.max(0, Number(payload.pilgrimageVacancies || 0));
  const count = isEn
    ? `${spots} ${spots === 1 ? 'place' : 'places'} left`
    : `${spots} ${spots === 1 ? 'vaga restante' : 'vagas restantes'}`;
  return Opening({ image: emailPhoto('grupo-pinheiros', ctx.locale), title: ctx.title }) + Section({
    children: `
      ${hello(ctx)}
      ${Text(isEn
        ? 'You asked us to let you know. Right now, <strong>{{vacancies_phrase}}</strong>.'
        : 'Você pediu para ser avisado(a). Neste momento, <strong>{{vacancies_phrase}}</strong>.')}
      ${personTicket(ctx, [], spots > 0 ? TicketAmount(isEn ? 'Available now' : 'Disponível agora', count) : '')}
      ${Button({ label: ctx.ctaLabel, url: ctx.ctaUrl })}
      ${Steps(isEn ? 'How to secure yours' : 'Como garantir a sua', isEn
        ? ['Open the page and check the programme and dates.', 'If it suits you, register while there are places.', `Any question, message us on ${contactWa}.`]
        : ['Abra a página e veja o programa e as datas.', 'Se fizer sentido para você, inscreva-se enquanto há vagas.', `Qualquer dúvida, fale com a gente pelo ${contactWa}.`])}
      ${testimonialCard(ctx.locale, 3)}
      ${Text(isEn ? 'If this is not the right moment, that is all right.' : 'Se este não for o momento certo, tudo bem.')}`,
  });
};

// Uma conversa: ainda não há vaga, por isso o email só pede um contacto.
const waitlistMoreSpotsEmail = (ctx: ComposeContext) => {
  const isEn = ctx.locale === 'en';
  return Opening({ image: emailPhoto('aldeia-por-do-sol', ctx.locale), title: ctx.title, subtitle: ctx.subtitle }) + Section({
    children: `
      ${hello(ctx)}
      ${Text(isEn
        ? 'The places sold out, but because of the demand the Apostolate is studying the <strong>possibility of releasing a few more</strong>.'
        : 'As vagas esgotaram, mas, por causa da procura, o Apostolado está avaliando a <strong>possibilidade de abrir mais alguns lugares</strong>.')}
      ${Text(isEn
        ? 'We cannot promise a place to everyone. You are on the waiting list, so you have priority. Tell us that you would like to go.'
        : 'Não podemos prometer vaga a todos. Você está na lista de espera e, por isso, tem prioridade. Conte para a gente que quer ir.')}
      ${Button({ label: ctx.ctaLabel, url: ctx.ctaUrl })}
      ${Steps(isEn ? 'It takes one minute' : 'Leva um minuto', isEn
        ? ['Tap the button. The message is already written.', 'Tell us how many of you would like to go.', 'If a place opens, we contact people in order.']
        : ['Toque no botão. A mensagem já vai escrita.', 'Diga quantas pessoas gostariam de ir.', 'Se abrir um lugar, avisamos por ordem.'])}
      ${testimonialCard(ctx.locale, 2)}`,
  });
};

export const renderBookingConfirmationEmail = (payload: {
  bookingId: string;
  email: string;
  pilgrimageName: string;
  amount: number;
  totalAmount: number;
  paymentMethod: string;
  magicLink: string;
  directBookingUrl?: string | null;
  locale?: 'pt' | 'en';
}) => renderShowroomBookingConfirmation(payload);

export const renderPilgrimagePaymentReminderEmail = (
  payload: PilgrimagePaymentReminderInput,
) => {
  const locale: EmailLocale = payload.locale === 'en' ? 'en' : 'pt';
  const isEn = locale === 'en';

  // O título diz logo quanto tempo falta; uma frase explica; o bilhete tem os números.
  const copy: Record<PilgrimagePaymentReminderInput['stage'], { title: string; intro: string }> = isEn
    ? {
        upcoming_7d: { title: 'Your payment is due in 7 days', intro: 'An early reminder, so you can organise it calmly.' },
        upcoming_3d: { title: 'Your deposit is due in 3 days', intro: 'The registration deposit is due 5 days after booking.' },
        upcoming_2d: { title: 'Your payment is due in 2 days', intro: 'If you have not paid yet, this is a good moment to do it.' },
        upcoming_1d: { title: 'Your deposit is due tomorrow', intro: 'If you have not paid the registration deposit yet, we recommend doing it today.' },
        due_today: { title: 'Your payment is due today', intro: 'This payment is still pending on your registration.' },
        overdue_2d: { title: 'Your deposit is overdue', intro: 'The 5-day deadline for the registration deposit has passed.' },
        overdue_3d: { title: 'Your payment is overdue', intro: 'We have not recorded this payment yet.' },
        overdue_5d: { title: 'Your deposit is still pending', intro: 'Please pay the registration deposit so your place is not at risk.' },
        overdue_10d: { title: 'This payment is still pending', intro: 'Please pay as soon as you can to keep your registration in good standing.' },
      }
    : {
        upcoming_7d: { title: 'Seu pagamento vence em 7 dias', intro: 'Avisamos com antecedência para você se organizar com calma.' },
        upcoming_3d: { title: 'Seu sinal vence em 3 dias', intro: 'O sinal de inscrição tem prazo de 5 dias após a reserva.' },
        upcoming_2d: { title: 'Seu pagamento vence em 2 dias', intro: 'Se ainda não pagou, este é um bom momento.' },
        upcoming_1d: { title: 'Seu sinal vence amanhã', intro: 'Se ainda não pagou o sinal de inscrição, recomendamos fazer isso hoje.' },
        due_today: { title: 'Seu pagamento vence hoje', intro: 'Este pagamento continua pendente na sua inscrição.' },
        overdue_2d: { title: 'Seu sinal está em atraso', intro: 'O prazo de 5 dias para pagar o sinal de inscrição já passou.' },
        overdue_3d: { title: 'Seu pagamento está em atraso', intro: 'Este pagamento ainda não foi registrado.' },
        overdue_5d: { title: 'Seu sinal continua pendente', intro: 'Pedimos que pague o sinal de inscrição para não comprometer a sua vaga.' },
        overdue_10d: { title: 'Este pagamento continua pendente', intro: 'Pedimos que pague assim que possível para manter a sua inscrição em dia.' },
      };

  const isOverdue = payload.stage.startsWith('overdue');
  const heading = isOverdue
    ? isEn ? 'Outstanding Payment' : 'Pagamento em Falta'
    : isEn ? 'Payment Reminder' : 'Lembrete de Pagamento';
  const { title, intro } = copy[payload.stage];
  const firstName = firstNameOf(payload.recipientName) || (isEn ? 'pilgrim' : 'peregrino(a)');
  const dueDate = longDate(payload.dueDate, locale);
  const amountDue = Number(payload.amountDue) || 0;
  const totalRemaining = Number(payload.totalRemaining) || 0;

  return {
    subject: isOverdue
      ? isEn
        ? `Pilgrimage payment pending: ${payload.pilgrimageName}`
        : `Pagamento pendente da peregrinação: ${payload.pilgrimageName}`
      : isEn
        ? `Pilgrimage payment reminder: ${payload.pilgrimageName}`
        : `Lembrete de pagamento da peregrinação: ${payload.pilgrimageName}`,
    html: Layout({
      title: heading,
      preview: `${title}: ${formatCurrency(amountDue, 'EUR', locale)}.`,
      locale,
      children: CompactOpening({ image: emailPhoto('nossa-senhora', locale), title }) + Section({
        children: `
          ${Text(`${isEn ? 'Hello' : 'Olá'} ${firstName},`)}
          ${Text(intro)}
          ${Ticket({
            title: escapeHtml(payload.pilgrimageName),
            facts: facts([
              [isEn ? 'Name' : 'Nome', personName(payload.recipientName)],
              [isEn ? 'Concerning' : 'Referente a', escapeHtml(payload.obligationLabel)],
              [isEn ? 'Due date' : 'Vencimento', isOverdue && dueDate ? `<span style="color:${COLORS.error};">${dueDate}</span>` : dueDate],
            ]),
            footer: TicketAmount(
              isEn ? 'To pay now' : 'A pagar agora',
              formatCurrency(amountDue, 'EUR', locale),
              totalRemaining > amountDue
                ? `${isEn ? 'Total still outstanding' : 'Total ainda em falta'}: ${formatCurrency(totalRemaining, 'EUR', locale)}`
                : '',
            ),
          })}
          ${Button({
            label: isEn ? 'Pay Now' : 'Pagar Agora',
            url: payload.autoLoginUrl || payload.bookingUrl,
          })}
          ${Text(isEn
            ? 'Paid by bank transfer? Upload the receipt in the same place. If you have already sorted this out, you can disregard this notice.'
            : 'Pagou por transferência? Envie o comprovante no mesmo lugar. Se já resolveu, pode desconsiderar este aviso.')}
          ${DirectBookingFallback({
            primaryUrl: payload.autoLoginUrl || payload.bookingUrl,
            directUrl: payload.bookingUrl,
            locale,
          })}
        `,
      }),
    }),
  };
};

export const renderBookingPaymentPlanUpdatedEmail = (
  payload: BookingPaymentPlanUpdatedInput,
) => {
  const locale: EmailLocale = payload.locale === 'en' ? 'en' : 'pt';
  const isEn = locale === 'en';
  const installments = payload.installments || [];
  const installmentsTotal = installments.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
  const firstDueDate = installments[0]?.date;
  const heading = isEn ? 'Instalment Plan Activated' : 'Pagamento Parcelado Ativado';
  const firstName = firstNameOf(payload.recipientName) || (isEn ? 'pilgrim' : 'peregrino(a)');
  const total = Number(payload.totalAmount) || 0;
  const deposit = Number(payload.depositAmount) || 0;
  const money = (value: number) => formatCurrency(value, 'EUR', locale);
  // A barra só aparece com o pago e o total certos: sinal confirmado e contas que batem.
  const paidKnown = payload.depositPending === false && deposit > 0 && Math.abs(deposit + installmentsTotal - total) < 1;

  return {
    subject: isEn
      ? `Your registration now pays in instalments: ${payload.pilgrimageName}`
      : `Sua inscrição passou para pagamento parcelado: ${payload.pilgrimageName}`,
    html: Layout({
      title: heading,
      preview: isEn
        ? 'Your registration was updated to monthly instalments.'
        : 'Sua inscrição foi atualizada para parcelas mensais.',
      locale,
      children: CompactOpening({ image: emailPhoto('rosario-murillo', locale), title: heading }) + Section({
        children: `
          ${Text(`${isEn ? 'Hello' : 'Olá'} ${firstName},`)}
          ${Text(
            isEn
              ? 'As you asked, the amount of your registration is now split into monthly instalments.'
              : 'Conforme o seu pedido, o valor da sua inscrição agora está dividido em parcelas mensais.',
          )}
          ${Ticket({
            title: escapeHtml(payload.pilgrimageName),
            facts: facts([
              [isEn ? 'Name' : 'Nome', personName(payload.recipientName)],
              [isEn ? 'Pilgrims' : 'Peregrinos', payload.pilgrimCount ? String(payload.pilgrimCount) : ''],
              [isEn ? 'Total amount' : 'Valor total', money(total)],
              [isEn ? 'Registration deposit' : 'Sinal de inscrição', money(deposit)],
            ]),
            footer: paidKnown
              ? Progress({
                  percent: (deposit / total) * 100,
                  left: isEn ? `${money(deposit)} paid` : `${money(deposit)} já pagos`,
                  right: isEn ? `${money(installmentsTotal)} to go` : `Faltam ${money(installmentsTotal)}`,
                })
              : TicketAmount(
                  isEn ? 'Split into instalments' : 'Dividido em parcelas',
                  isEn ? `${money(installmentsTotal)} in ${installments.length}x` : `${money(installmentsTotal)} em ${installments.length}x`,
                ),
          })}
          ${payload.depositPending
            ? Text(
                isEn
                  ? `<strong>The registration deposit of ${money(deposit)} is still pending.</strong> It is what confirms your place, and it is paid separately from the instalments.`
                  : `<strong>O sinal de inscrição de ${money(deposit)} continua pendente.</strong> É ele que garante a sua vaga, e é pago separadamente das parcelas.`,
              )
            : ''}
          ${Button({
            label: isEn ? 'Pay My Registration' : 'Pagar a Minha Inscrição',
            url: payload.autoLoginUrl || payload.bookingUrl,
          })}
          ${HeadingSmall(isEn ? 'Instalment schedule' : 'Calendário das parcelas')}
          ${installments
            .map((item, index) =>
              InfoRow({
                label: `<span style="color:${COLORS.heading};font-weight:600;">${isEn ? `Instalment ${index + 1}` : `${index + 1}ª parcela`}</span><br>${longDate(item.date, locale)}`,
                value: money(Number(item.amount) || 0),
                isLast: index === installments.length - 1,
              }),
            )
            .join('')}
          <div style="height:20px;line-height:20px;font-size:0;">&nbsp;</div>
          ${Text(
            isEn
              ? `We will send a reminder before each due date${firstDueDate ? `, starting with ${longDate(firstDueDate, locale)}` : ''}. If anything looks wrong, message us on ${contactWa}.`
              : `Enviaremos um lembrete antes de cada vencimento${firstDueDate ? `, a começar pelo de ${longDate(firstDueDate, locale)}` : ''}. Se algo não estiver certo, fale com a gente pelo ${contactWa}.`,
          )}
          ${DirectBookingFallback({
            primaryUrl: payload.autoLoginUrl || payload.bookingUrl,
            directUrl: payload.bookingUrl,
            locale,
          })}
        `,
      }),
    }),
  };
};

// Early-access invitation (Caminho Mariano 2027): link + shared access code.
// Qualitative urgency only — never exact vacancy numbers.
export const renderEarlyAccessCodeEmail = (payload: EarlyAccessCodeEmailInput) => {
  const locale = payload.locale === 'en' ? 'en' : 'pt';
  const isEn = locale === 'en';
  const firstName = (payload.name || '').trim().split(' ')[0] || '';
  const greeting = isEn
    ? `Hello${firstName ? ` <strong>${escapeHtml(firstName)}</strong>` : ''},`
    : `Olá${firstName ? ` <strong>${escapeHtml(firstName)}</strong>` : ''}!`;
  const code = escapeHtml(payload.accessCode);

  return {
    subject: isEn
      ? 'You’re in: Marian Way 2027 early access'
      : 'Já pode se inscrever: Caminho Mariano 2027 (acesso antecipado)',
    html: Layout({
      title: isEn ? 'Early access' : 'Acesso antecipado',
      preview: isEn
        ? 'Your access code is inside. Demand is high.'
        : 'Seu código de acesso está aqui dentro. A procura está alta.',
      locale,
      unsubscribeUrl: payload.unsubscribeUrl,
      children: `
        ${Opening({
          image: emailPhoto('irmas-pinheiros', locale),
          title: isEn ? 'Your early access is open' : 'Seu acesso antecipado está aberto',
        })}
        ${Section({
          children: `
            ${Text(greeting)}
            ${Text(isEn
              ? 'You asked for early access to the <strong>Marian Way 2027</strong>. You can see the pilgrimage and register before it opens to the public.'
              : 'Você pediu acesso antecipado ao <strong>Caminho Mariano 2027</strong>. Já pode ver a peregrinação e se inscrever, antes de abrir ao público.')}
            ${Code(code, isEn ? 'Your access code' : 'Seu código de acesso')}
            ${Button({ label: isEn ? 'Access and register' : 'Acessar e me inscrever', url: payload.pilgrimageUrl, size: 'lg' })}
            ${Steps(isEn ? 'How to get in' : 'Como entrar', isEn
              ? ['Tap the button above', 'Enter the code', 'Choose your place and start your registration']
              : ['Toque no botão acima', 'Digite o código', 'Escolha o seu lugar e comece a inscrição'])}
            ${Ticket({
              title: isEn ? 'Pilgrimage to Garabandal – Marian Way' : 'Peregrinação a Garabandal – Caminho Mariano',
              route: unbroken(PUBLISHED_TRIPS[0].route[locale]),
              facts: facts([
                [isEn ? 'Name' : 'Nome', personName(payload.name)],
                [isEn ? 'Dates' : 'Datas', isEn ? 'October 11–24, 2027' : '11 a 24 de outubro de 2027'],
                [isEn ? 'Instalments' : 'Parcelamento', isEn ? 'Up to August 15, 2027' : 'Até 15 de agosto de 2027'],
                [isEn ? 'Opens to the public' : 'Abre ao público', isEn ? 'October 16, 11:00 UTC' : '16 de outubro, 12h (Portugal) / 8h (Brasília)'],
              ]),
            })}
            ${Text(isEn
              ? 'Demand is high and places can fill up quickly. Those who register first secure their place.'
              : 'A procura está alta e as vagas podem esgotar rápido. Quem se inscreve primeiro garante o seu lugar.')}
            ${Text(isEn
              ? `Questions? Message us on ${contactWa} or email ${contactMail}.`
              : `Alguma dúvida? Fale com a gente pelo ${contactWa} ou por ${contactMail}.`)}
            ${Text(isEn ? 'May Our Lady be with you,<br><strong>Garabandal Apostolate</strong>' : 'Que Nossa Senhora o(a) acompanhe,<br><strong>Apostolado de Garabandal</strong>')}
          `,
        })}
      `,
    }),
  };
};

export const renderAbandonmentRecoveryEmail = (
  payload: AbandonmentRecoveryInput,
) => {
  const firstName = (payload.name || '').split(' ')[0] || 'peregrino';
  const trip = publishedTrip(payload.recoveryLink);
  return {
  subject: `${firstName}, a sua vaga em ${payload.pilgrimageName} ficou por confirmar`,
  html: Layout({
    title: "Inscrição por Concluir",
    preview: "As vagas são limitadas — você pode retomar de onde parou com um clique.",
    children: Opening({ image: emailPhoto('aldeia-nevoeiro'), title: "Sua inscrição ficou quase pronta" }) + Section({
      children: `
        ${Text(`Olá ${escapeHtml(firstName)},`)}
        ${Text('Você começou a inscrição, mas ela ficou por concluir. As vagas são limitadas — e a sua ainda pode ser garantida.')}
        ${Ticket({
          title: escapeHtml(payload.pilgrimageName),
          route: trip && unbroken(trip.route.pt),
          facts: facts([
            ['Nome', personName(payload.name)],
            ['Datas', trip?.dates.pt],
            ['Inscrição', 'Por concluir'],
          ]),
        })}
        ${Button({ label: "Retomar e Confirmar a Minha Vaga", url: payload.recoveryLink })}
        ${Text(`Encontrou alguma dificuldade? Fale com a gente pelo ${contactWa} ou por ${contactMail} e ajudamos.`)}
      `,
    }),
  }),
};
};

export const renderBrochureEmail = (payload: BrochureEmailInput) => {
  const locale = payload.locale === 'en' ? 'en' : 'pt';
  const isEn = locale === 'en';
  const firstName = payload.name.split(' ')[0] || payload.name;
  return {
  subject: isEn
    ? `${firstName}, your brochure for ${payload.pilgrimageName} is here`
    : `${firstName}, o roteiro de ${payload.pilgrimageName} está aqui`,
  html: Layout({
    title: isEn ? "Pilgrimage Brochure" : "Roteiro da Peregrinação",
    preview: isEn
      ? `${payload.pilgrimageName} — dates, programme and how to register.`
      : `${payload.pilgrimageName} — datas, programa e como se inscrever.`,
    locale,
    children: Opening({
      image: emailPhoto('aldeia-verao', locale),
      title: isEn ? "Your pilgrimage brochure" : "O roteiro da peregrinação",
      subtitle: escapeHtml(payload.pilgrimageName),
    }) + Section({
      children: `
        ${Text(isEn ? `Hello ${escapeHtml(firstName)},` : `Olá ${escapeHtml(firstName)},`)}
        ${Text(isEn
          ? 'Here is the brochure you asked for. Save it and read it slowly.'
          : 'Aqui está o roteiro que você pediu. Guarde e leia com calma.')}
        ${Button({ label: isEn ? "Open and Download PDF" : "Abrir e Descarregar PDF", url: payload.pdfUrl })}
        ${TitledList(isEn ? [
          { title: 'The programme', body: 'What we live on each day.' },
          { title: 'The dates', body: 'When we leave and when we return.' },
          { title: 'What is included', body: 'So you can decide with everything clear.' },
        ] : [
          { title: 'O programa', body: 'O que vivemos em cada dia.' },
          { title: 'As datas', body: 'Quando partimos e quando voltamos.' },
          { title: 'O que está incluído', body: 'Para você decidir com tudo claro.' },
        ])}
        ${Text(isEn
          ? `Questions, or ready for the next step? Message us on ${contactWa} or email ${contactMail}.`
          : `Ficou com dúvidas ou quer dar o próximo passo? Fale com a gente pelo ${contactWa} ou por ${contactMail}.`)}
      `,
    }),
  }),
};
};

export const renderBookingAccessLinkEmail = (payload: {
  accessLink: string;
  directAccessLink?: string | null;
  pilgrimageName?: string | null;
  locale?: EmailLocale;
}) => {
  const locale: EmailLocale = payload.locale === 'en' ? 'en' : 'pt';
  const isEn = locale === 'en';
  const hasAutoLogin = Boolean(
    payload.directAccessLink && payload.directAccessLink !== payload.accessLink,
  );
  const title = payload.pilgrimageName
    ? isEn
      ? `Access your registration - ${payload.pilgrimageName}`
      : `Acesso à sua inscrição - ${payload.pilgrimageName}`
    : isEn
      ? 'Access your registration'
      : 'Acesso à sua inscrição';

  return {
    subject: title,
    html: Layout({
      title,
      preview: isEn ? 'Open your pilgrimage registration securely.' : 'Abra a sua inscrição de peregrinação em segurança.',
      locale,
      children: `
        ${CompactOpening({
          image: emailPhoto('aldeia-verao', locale),
          title: isEn ? 'Your registration link' : 'O link da sua inscrição',
          subtitle: payload.pilgrimageName ? escapeHtml(payload.pilgrimageName) : (isEn ? 'Pilgrimage registration' : 'Inscrição de peregrinação'),
        })}
        ${Section({
          children: `
            ${Text(
              hasAutoLogin
                ? isEn
                  ? 'Use the button below to sign in automatically and open your registration.'
                  : 'Toque no botão abaixo para entrar automaticamente e abrir a sua inscrição.'
                : isEn
                  ? 'Use the secure button below to open your registration.'
                  : 'Use o botão seguro abaixo para abrir a sua inscrição.',
            )}
            ${Button({ label: isEn ? 'View My Registration' : 'Ver a minha inscrição', url: payload.accessLink })}
            ${DirectBookingFallback({
              primaryUrl: payload.accessLink,
              directUrl: payload.directAccessLink,
              locale,
            })}
            ${Note(isEn ? 'If you did not request this access, you can ignore this email.' : 'Se você não pediu este acesso, pode ignorar este email.')}
          `,
        })}
      `,
    }),
  };
};

export const pilgrimageTemplates = {
  marian_2027_invitation: {
    key: 'marian_2027_invitation',
    name: 'Caminho Mariano 2027 — convite',
    category: 'Peregrinações',
    goal: 'Apresentar a peregrinação e levar ao programa oficial.',
    defaultSubject: 'Um caminho de fé pela Europa — Caminho Mariano 2027',
    previewText: 'De 11 a 24 de outubro de 2027, de Fátima a Garabandal, Lourdes e Paris.',
    ctaLabel: 'Conhecer a peregrinação',
    ctaUrl: (payload) => payload.pilgrimageUrl || marketingUrl('/peregrinacoes/peregrinacao-mariana-2027', payload),
    title: 'Há viagens que se tornam caminho',
    subtitle: 'Caminho Mariano · 11 a 24 de outubro de 2027',
    requiredVariables: ['pilgrimage_url'],
    ctaSize: 'lg',
    paragraphs: [],
  },
  marian_2027_journey: {
    key: 'marian_2027_journey',
    name: 'Caminho Mariano 2027 — itinerário',
    category: 'Peregrinações',
    goal: 'Mostrar o valor do percurso sem criar testemunhos ou urgência artificiais.',
    defaultSubject: 'De Garabandal a Lourdes: conheça o Caminho Mariano 2027',
    previewText: 'Um percurso de oração por Fátima, Garabandal, Lourdes, La Salette e mais.',
    ctaLabel: 'Explorar o itinerário completo',
    ctaUrl: (payload) => payload.pilgrimageUrl || marketingUrl('/peregrinacoes/peregrinacao-mariana-2027', payload),
    title: 'Cada lugar tem uma história',
    subtitle: '11 a 24 de outubro de 2027 · Um percurso para viver com sentido',
    requiredVariables: ['pilgrimage_url'],
    ctaSize: 'lg',
    paragraphs: [],
  },
  marian_2027_practical: {
    key: 'marian_2027_practical',
    name: 'Caminho Mariano 2027 — preparar a inscrição',
    category: 'Peregrinações',
    goal: 'Ajudar o contacto a consultar condições e decidir sobre a inscrição.',
    defaultSubject: 'Caminho Mariano 2027: o que saber antes de se inscrever',
    previewText: 'Datas, programa e condições da peregrinação reunidos numa só página.',
    ctaLabel: 'Ver programa e condições',
    ctaUrl: (payload) => payload.pilgrimageUrl || marketingUrl('/peregrinacoes/peregrinacao-mariana-2027', payload),
    title: 'Prepare o seu caminho',
    subtitle: 'Os detalhes para decidir com tranquilidade',
    requiredVariables: ['pilgrimage_url'],
    ctaSize: 'lg',
    paragraphs: [],
  },
  brochure_followup_1: {
    key: 'brochure_followup_1',
    name: 'Brochure follow-up',
    category: 'Peregrinações',
    goal: 'Converter pedido de roteiro em inscrição.',
    defaultSubject: '{{first_name}}, você tem o roteiro — falta só um passo',
    previewText: 'Muitos peregrinos começaram exatamente aqui. Veja datas e disponibilidade.',
    ctaLabel: 'Ver Datas e Reservar',
    ctaUrl: (payload) => payload.pilgrimageUrl || marketingUrl('/peregrinacoes', payload),
    title: 'Uma peregrinação que pode mudar muito',
    subtitle: '{{pilgrimage_name}} — próximas datas',
    requiredVariables: ['name', 'pilgrimage_name', 'pilgrimage_url'],
    hero: photo('aldeia-nevoeiro'),
    customHtml: brochureFollowupEmail,
    paragraphs: [
      '{{greeting}},',
      'Você pediu o roteiro de <strong>{{pilgrimage_name}}</strong> — e isso já diz muito.',
      'Muita gente que hoje viaja com a gente começou exatamente assim: com uma curiosidade simples que foi crescendo. Se você sente que é o seu momento, ver as datas é o próximo passo natural.',
    ],
  },
  pilgrimage_testimony: {
    key: 'pilgrimage_testimony',
    name: 'Testemunho da peregrinação',
    category: 'Peregrinações',
    goal: 'Aumentar confiança e desejo espiritual.',
    defaultSubject: 'Garabandal não é uma viagem — é um encontro',
    previewText: 'Veja o que peregrinos brasileiros viveram em Garabandal.',
    ctaLabel: 'Ver Peregrinações Disponíveis',
    ctaUrl: (payload) => payload.pilgrimageUrl || marketingUrl('/peregrinacoes', payload),
    title: 'Uma experiência que transforma',
    subtitle: 'O que peregrinos viveram em Garabandal',
    requiredVariables: ['name', 'pilgrimage_url'],
    hero: photo('grupo-pinheiros-brasil'),
    customHtml: pilgrimageTestimonyEmail,
    paragraphs: [
      '{{greeting}},',
      'Garabandal é um lugarejo pequeno e escondido. E, ainda assim, a mensagem de Nossa Senhora aqui tocou milhões.',
      'Quem vai, dificilmente volta o mesmo. Se você sente que esse caminho pode ser o seu, veja o programa com calma.',
    ],
  },
  pilgrimage_faq_objections: {
    key: 'pilgrimage_faq_objections',
    name: 'Dúvidas comuns da peregrinação',
    category: 'Peregrinações',
    goal: 'Remover objeções antes da inscrição.',
    defaultSubject: '"Adoraria ir, mas..." — {{first_name}}, vamos falar disso',
    previewText: 'Custo, hospedagem, viagem, pagamento parcelado — tudo respondido.',
    ctaLabel: 'Ver Detalhes e Tirar Dúvidas',
    ctaUrl: (payload) => payload.pilgrimageUrl || marketingUrl('/peregrinacoes', payload),
    title: 'As dúvidas mais comuns antes de partir',
    subtitle: '{{pilgrimage_name}}',
    requiredVariables: ['name', 'pilgrimage_name', 'pilgrimage_url'],
    hero: photo('grupo-burgos'),
    customHtml: pilgrimageFaqEmail,
    paragraphs: [
      '{{greeting}},',
      '"Adoraria ir, mas não sei se consigo..." — reconhece esse pensamento? É completamente normal querer ter tudo claro antes de decidir.',
      'As dúvidas mais frequentes — valor total, quartos individuais ou compartilhados, viagem incluída, pagamento parcelado, cancelamento, quem acompanha o grupo — têm resposta na página da peregrinação.',
      `Se algo continuar em aberto, fale com a gente pelo ${contactWa} ou por ${contactMail}. Queremos que você decida com clareza, confiança e paz. Sem pressão de nenhum tipo.`,
    ],
  },
  italy_medjugorje_launch: {
    key: 'italy_medjugorje_launch',
    name: 'Itália + Medjugorje · 1. Lançamento',
    category: 'Peregrinações',
    goal: 'Apresentar a peregrinação de Itália e Medjugorje e criar urgência com as vagas restantes.',
    defaultSubject: 'Itália e Medjugorje 2027: 75% das vagas já foram',
    previewText: '13 dias, 10 santuários, do túmulo do Padre Pio a Medjugorje. Veja o roteiro.',
    ctaLabel: 'Ver Roteiro e Garantir a Minha Vaga',
    ctaUrl: (payload) => payload.pilgrimageUrl || italyUrl(payload.language === 'en' ? 'en' : 'pt'),
    title: 'Itália e Medjugorje',
    subtitle: '5 a 17 de abril de 2027 · 13 dias · 10 santuários',
    requiredVariables: ['name', 'pilgrimage_url'],
    hero: italyRomePhoto,
    customHtml: italyLaunchEmail,
    paragraphs: [
      '{{greeting}},',
      'Em abril de 2027 o Apostolado de Garabandal leva um grupo à <strong>Itália e a Medjugorje</strong> — 13 dias, 10 santuários, do túmulo do Padre Pio à colina das aparições.',
      'As vagas estão saindo rápido: 75% já foram. Veja o programa completo, dia a dia, sem compromisso.',
    ],
  },
  italy_medjugorje_story: {
    key: 'italy_medjugorje_story',
    name: 'Itália + Medjugorje · 2. Padre Pio e Garabandal',
    category: 'Peregrinações',
    goal: 'Construir desejo espiritual ligando Garabandal, Padre Pio e Medjugorje.',
    defaultSubject: 'O Padre Pio viu Garabandal antes de morrer',
    previewText: 'Existe um motivo para esta peregrinação passar pela Itália — e não é turismo.',
    ctaLabel: 'Ver a Peregrinação Completa',
    ctaUrl: (payload) => payload.pilgrimageUrl || italyUrl(payload.language === 'en' ? 'en' : 'pt'),
    title: 'Onde Garabandal e o Padre Pio se encontram',
    subtitle: 'Itália e Medjugorje · abril de 2027',
    requiredVariables: ['name', 'pilgrimage_url'],
    hero: photo('meninas'),
    customHtml: italyStoryEmail,
    paragraphs: [
      '{{greeting}},',
      'Quando Conchita foi a San Giovanni Rotondo, o <strong>Padre Pio</strong> já tinha morrido — e ainda assim entregaram a ela o véu dele e a mensagem que havia deixado.',
      'A história de Garabandal e a da Itália estão amarradas. E Medjugorje continua o mesmo chamado à oração e à conversão.',
    ],
  },
  italy_medjugorje_value: {
    key: 'italy_medjugorje_value',
    name: 'Itália + Medjugorje · 3. Preço e parcelamento',
    category: 'Peregrinações',
    goal: 'Remover a objeção financeira: preço claro, 10x sem juros, o que está incluído.',
    defaultSubject: '1.850 € com tudo incluído — e dá para parcelar em 10x',
    previewText: 'Hotel, alimentação, bebidas e transporte incluídos, em até 10x sem juros.',
    ctaLabel: 'Ver Valores e Fazer a Minha Inscrição',
    ctaUrl: (payload) => payload.pilgrimageUrl || italyUrl(payload.language === 'en' ? 'en' : 'pt'),
    title: 'Quanto custa, de verdade',
    subtitle: 'Itália e Medjugorje · 5 a 17 de abril de 2027',
    requiredVariables: ['name', 'pilgrimage_url'],
    hero: italyRomePhoto,
    customHtml: italyValueEmail,
    paragraphs: [
      '{{greeting}},',
      'A pergunta que mais recebemos é sempre a mesma: "quanto custa, de verdade?"',
      'São 1.850 € no terrestre, com hotel, alimentação completa, bebidas e transporte incluídos — em até 10x sem juros.',
    ],
  },
  italy_medjugorje_more_spots: {
    key: 'italy_medjugorje_more_spots',
    name: 'Itália + Medjugorje · Vagas extra (lista de espera)',
    category: 'Peregrinações',
    goal: 'Avisar quem está na lista de espera de que abriram vagas extra e levar à inscrição imediata.',
    defaultSubject: 'Abriram vagas para a Itália — você está na lista de espera',
    previewText: 'O grupo estava lotado. Conseguimos mais alguns lugares e você soube primeiro.',
    ctaLabel: 'Garantir a Minha Vaga Agora',
    ctaUrl: (payload) => payload.pilgrimageUrl || italyUrl(payload.language === 'en' ? 'en' : 'pt'),
    title: 'Abriram vagas extra',
    subtitle: 'Itália e Medjugorje · 5 a 17 de abril de 2027',
    requiredVariables: ['name', 'pilgrimage_url'],
    ctaSize: 'lg',
    hero: italyRomePhoto,
    customHtml: italyMoreSpotsEmail,
    paragraphs: [
      '{{greeting}},',
      'Você entrou na lista de espera da <strong>Itália e Medjugorje, abril de 2027</strong> porque o grupo já estava lotado.',
      'Conseguimos garantir mais alguns quartos. As vagas ainda não foram anunciadas publicamente — a lista de espera vem primeiro.',
    ],
  },
  italy_medjugorje_sold_out: {
    key: 'italy_medjugorje_sold_out',
    name: 'Itália + Medjugorje · Esgotada',
    category: 'Peregrinações',
    goal: 'Comunicar de forma transparente que a peregrinação esgotou e preparar interesse pela próxima saída.',
    defaultSubject: 'Informação importante: Itália e Medjugorje 2027 estão esgotadas',
    previewText: 'O grupo está completo. Em breve compartilharemos informação sobre uma nova peregrinação.',
    ctaLabel: 'Ver peregrinações e novidades',
    ctaUrl: (payload) => marketingUrl('/peregrinacoes', payload),
    title: 'Itália e Medjugorje estão esgotadas',
    subtitle: 'Abril de 2027 · grupo completo',
    requiredVariables: ['name'],
    hero: photo('nossa-senhora'),
    customHtml: italySoldOutEmail,
    paragraphs: [
      '{{greeting}},',
      'A peregrinação a <strong>Itália e Medjugorje 2027 está esgotada.</strong> Em breve compartilharemos informação sobre uma nova peregrinação.',
    ],
  },
  italy_medjugorje_last_call: {
    key: 'italy_medjugorje_last_call',
    name: 'Itália + Medjugorje · 4. Última chamada',
    category: 'Peregrinações',
    goal: 'Fechar as últimas vagas antes do prazo de inscrição.',
    defaultSubject: 'Últimas vagas para Itália e Medjugorje',
    previewText: 'As inscrições fecham a 30 de novembro. Depois disso o grupo é fechado.',
    ctaLabel: 'Garantir a Última Vaga',
    ctaUrl: (payload) => payload.pilgrimageUrl || italyUrl(payload.language === 'en' ? 'en' : 'pt'),
    title: 'Últimas vagas',
    subtitle: 'Itália e Medjugorje · inscrições até 30 de novembro de 2026',
    requiredVariables: ['name', 'pilgrimage_url'],
    hero: photo('rosario-murillo'),
    customHtml: italyLastCallEmail,
    paragraphs: [
      '{{greeting}},',
      'Este é o último email que enviamos sobre a <strong>Itália e Medjugorje 2027</strong>. Se o momento não for o certo, ficamos por aqui com respeito.',
      'As inscrições fecham a 30 de novembro de 2026 — depois disso o grupo é fechado junto da agência e não é possível acrescentar mais ninguém.',
    ],
  },
  abandoned_registration_1: {
    key: 'abandoned_registration_1',
    name: 'Recuperação de inscrição',
    category: 'Peregrinações',
    goal: 'Recuperar inscrição iniciada e não concluída.',
    defaultSubject: '{{first_name}}, sua vaga em {{pilgrimage_name}} está quase garantida',
    previewText: 'As vagas são limitadas — você ainda pode retomar de onde parou.',
    ctaLabel: 'Retomar e Confirmar a Minha Vaga',
    ctaUrl: (payload) => payload.bookingResumeUrl || payload.pilgrimageUrl || marketingUrl('/peregrinacoes', payload),
    title: 'Sua inscrição ficou quase pronta',
    subtitle: '{{pilgrimage_name}}',
    requiredVariables: ['name', 'booking_resume_url'],
    hero: photo('aldeia-por-do-sol'),
    customHtml: abandonedStartEmail,
    paragraphs: [
      '{{greeting}},',
      'Você iniciou a inscrição para <strong>{{pilgrimage_name}}</strong>, mas o processo ficou por concluir. As vagas são limitadas — e a sua pode ainda ser garantida.',
      `Se foi uma simples interrupção, pode retomar exatamente onde ficou com um clique. Se encontrou alguma dificuldade com o pagamento, os dados ou a disponibilidade, fale com a gente pelo ${contactWa} ou por ${contactMail} e ajudamos a resolver.`,
    ],
  },
  abandoned_registration_faq: {
    key: 'abandoned_registration_faq',
    name: 'Recuperação com esclarecimento',
    category: 'Peregrinações',
    goal: 'Ajudar leads bloqueados por dúvidas.',
    defaultSubject: '{{first_name}}, ficou com alguma dúvida na inscrição?',
    previewText: 'Pagamento, quartos, viagem, documentos — estamos aqui para ajudar.',
    ctaLabel: 'Retomar a Inscrição',
    ctaUrl: (payload) => payload.bookingResumeUrl || payload.pilgrimageUrl || marketingUrl('/peregrinacoes', payload),
    title: 'Pode ser mais simples do que parece',
    subtitle: 'Estamos aqui para ajudar',
    requiredVariables: ['name', 'booking_resume_url'],
    hero: photo('grupo-capela'),
    customHtml: abandonedFaqEmail,
    paragraphs: [
      '{{greeting}},',
      'Quando uma inscrição fica a meio, quase sempre é por uma dúvida concreta: como pagar em prestações, quarto individual ou compartilhado, viajar sozinho ou acompanhado, ou simplesmente dados em falta.',
      `Você não precisa resolver tudo sozinho. Pode falar com a gente pelo ${contactWa} ou por ${contactMail} com a sua dúvida — temos toda a disponibilidade para ajudar. Se já está pronto para continuar, o botão abaixo leva você de volta ao processo em segundos.`,
    ],
  },
  abandoned_registration_final: {
    key: 'abandoned_registration_final',
    name: 'Último lembrete de inscrição',
    category: 'Peregrinações',
    goal: 'Criar urgência moderada antes de encerrar follow-up.',
    defaultSubject: '{{first_name}}, um último convite sobre sua inscrição',
    previewText: 'Se esse caminho ainda faz sentido para você, este é o momento.',
    ctaLabel: 'Concluir a Minha Inscrição',
    ctaUrl: (payload) => payload.bookingResumeUrl || payload.pilgrimageUrl || marketingUrl('/peregrinacoes', payload),
    title: 'Um último convite, com todo o respeito',
    subtitle: '{{pilgrimage_name}}',
    requiredVariables: ['name', 'booking_resume_url'],
    hero: photo('nossa-senhora'),
    customHtml: abandonedFinalEmail,
    paragraphs: [
      '{{greeting}},',
      'Este é o último email que enviamos sobre sua inscrição em <strong>{{pilgrimage_name}}</strong>. Se este não for o momento certo, ficamos por aqui com todo o respeito pela sua escolha — e estaremos sempre disponíveis quando quiser.',
      'Mas se este caminho ainda faz sentido para você — e muitas vezes é quando menos esperamos que estas portas se abrem — pode concluir a inscrição com um clique. As vagas são limitadas e a equipe fica no aguardo, com alegria, a sua confirmação.',
    ],
  },
  waitlist_welcome: {
    key: 'waitlist_welcome',
    name: 'Boas-vindas à lista de espera',
    category: 'Peregrinações',
    goal: 'Confirmar interesse e manter contacto quente.',
    defaultSubject: '{{first_name}}, você está na lista — avisamos assim que abrir vaga',
    previewText: 'Você será um dos primeiros a saber quando abrir data ou vaga.',
    ctaLabel: 'Ver Peregrinações Disponíveis',
    ctaUrl: (payload) => marketingUrl('/peregrinacoes', payload),
    title: 'Você está na lista — avisamos quando houver vagas',
    subtitle: 'Apostolado de Garabandal',
    requiredVariables: ['name'],
    hero: photo('irmas-pinheiros'),
    customHtml: waitlistWelcomeEmail,
    paragraphs: [
      '{{greeting}},',
      'Confirmamos que o seu interesse ficou registrado. Quando existirem novas datas, vagas ou peregrinações relacionadas, entraremos diretamente em contato com você — antes de anunciarmos ao público em geral.',
      `Entretanto, pode ver as peregrinações que estão abertas. E se tiver questões antes de qualquer vaga abrir, fale com a gente pelo ${contactWa} ou por ${contactMail}.`,
    ],
  },
  waitlist_open_spot: {
    key: 'waitlist_open_spot',
    name: 'Vaga disponível',
    category: 'Peregrinações',
    goal: 'Converter lista de espera quando há disponibilidade — sempre com o número real de vagas.',
    defaultSubject: '{{first_name}}, {{vacancies_phrase}} na peregrinação a Garabandal',
    previewText: 'Boa notícia: {{vacancies_phrase}} em {{pilgrimage_name}}.',
    ctaLabel: 'Garantir a Minha Vaga',
    ctaUrl: (payload) => payload.pilgrimageUrl || marketingUrl('/peregrinacoes', payload),
    title: 'Há vagas na sua peregrinação',
    subtitle: '{{pilgrimage_name}}',
    requiredVariables: ['name', 'pilgrimage_url'],
    hero: photo('grupo-pinheiros'),
    customHtml: waitlistOpenSpotEmail,
    paragraphs: [
      '{{greeting}},',
      'Estamos entrando em contato com você porque entrou na lista de espera — e neste momento {{vacancies_phrase}} na peregrinação <strong>{{pilgrimage_name}}</strong>.',
      'As vagas preenchem rapidamente. Se esta data faz sentido para você, recomendamos ver os detalhes agora e avançar com a inscrição. Ficamos à sua disposição para qualquer ajuda necessária.',
    ],
  },
  waitlist_more_spots: {
    key: 'waitlist_more_spots',
    name: 'Lista de espera — possibilidade de mais lugares (urgente)',
    category: 'Peregrinações',
    goal: 'Ativar a lista de espera com urgência honesta quando pode haver abertura de mais lugares.',
    defaultSubject: '{{first_name}}, podem abrir mais lugares em novembro',
    previewText: 'A procura foi enorme. O Apostolado pode abrir mais lugares — mas só alguns serão escolhidos.',
    ctaLabel: 'Falar já no WhatsApp',
    ctaUrl: (payload) => {
      const isEn = payload.language === 'en';
      const name = payload.pilgrimageName || (isEn ? 'the November pilgrimage to Garabandal' : 'a peregrinação de novembro a Garabandal');
      const msg = isEn
        ? `Hello 🙏 I'm on the waiting list for ${name} and I'm really interested in going. I understand only a limited number will be selected — I'd love to be considered. Is there a possibility?`
        : `Olá 🙏 Estou na lista de espera da ${name} e estou muito interessado(a) em ir. Sei que só um número limitado será selecionado — gostaria muito de ser considerado(a). Há possibilidade?`;
      return `${WHATSAPP_CONTACT_URL}?text=${encodeURIComponent(msg)}`;
    },
    title: 'Pode haver mais lugares — e você está na frente',
    subtitle: '{{pilgrimage_name}}',
    requiredVariables: ['name'],
    hero: photo('aldeia-por-do-sol'),
    customHtml: waitlistMoreSpotsEmail,
    paragraphs: [
      '{{greeting}},',
      'A procura pela <strong>{{pilgrimage_name}}</strong> foi tão grande que as vagas esgotaram. Justamente por isso, o Apostolado está avaliando a possibilidade de disponibilizar mais alguns lugares — e só um número limitado de pessoas poderá ser escolhido.',
      `Você está na lista de espera, por isso tem prioridade para ser considerado. Se sente este chamado, fale conosco com urgência pelo ${contactWa}: quem mostra interesse primeiro entra na frente da seleção.`,
    ],
  },
  payment_support: {
    key: 'payment_support',
    name: 'Apoio ao pagamento',
    category: 'Peregrinações',
    goal: 'Ajudar reservas com pagamentos pendentes.',
    defaultSubject: '{{first_name}}, vamos concluir seu pagamento juntos',
    previewText: 'Um pagamento pendente — mas é simples de resolver. A gente ajuda.',
    ctaLabel: 'Gerenciar Minha Inscrição',
    ctaUrl: (payload) => payload.bookingResumeUrl || payload.pilgrimageUrl || marketingUrl('/peregrinacoes', payload),
    title: 'Falta pouco para garantir sua vaga',
    subtitle: '{{pilgrimage_name}}',
    requiredVariables: ['name', 'booking_resume_url'],
    hero: photo('lourdes-gruta'),
    customHtml: paymentSupportEmail,
    paragraphs: [
      '{{greeting}},',
      'Estamos acompanhando sua inscrição e notamos que um pagamento pode estar pendente. Não queremos que você perca a vaga por um detalhe.',
      'Você gerencia tudo pela sua inscrição em um clique. Já pagou por transferência? É só enviar o comprovante e nossa equipe cuida do resto.',
    ],
  },
} satisfies Partial<Record<MarketingTemplateKey, MarketingTemplateDefinition>>;

export const pilgrimageTemplatesEn = {
  marian_2027_invitation: {
    goal: 'Introduce the pilgrimage and invite readers to view the official programme.',
    defaultSubject: 'A journey of faith across Europe — Marian Way 2027',
    previewText: '11–24 October 2027: Fátima, Garabandal, Lourdes and more.',
    ctaLabel: 'Discover the pilgrimage',
    title: 'Where the journey becomes prayer.',
    subtitle: 'Marian Way · 11–24 October 2027',
    paragraphs: [],
  },
  marian_2027_journey: {
    goal: 'Show the places and meaning of the journey.',
    defaultSubject: 'From Garabandal to Lourdes: discover Marian Way 2027',
    previewText: 'Explore the route through Fátima, Garabandal, Lourdes, La Salette and beyond.',
    ctaLabel: 'Explore the itinerary',
    title: 'Every place has a story.',
    subtitle: '11–24 October 2027 · A journey with purpose',
    paragraphs: [],
  },
  marian_2027_practical: {
    goal: 'Help readers review the details and decide whether to register.',
    defaultSubject: 'Marian Way 2027: what to know before you register',
    previewText: 'Dates, programme and registration details in one place.',
    ctaLabel: 'View programme and details',
    title: 'Prepare for the journey.',
    subtitle: '11–24 October 2027 · Decide with confidence',
    paragraphs: [],
  },
  brochure_followup_1: {
    goal: 'Convert brochure request into a pilgrimage registration.',
    defaultSubject: '{{first_name}}, you have the brochure — one step left',
    previewText: 'Many of our pilgrims started exactly here. View dates and availability.',
    ctaLabel: 'View Dates and Book',
    title: 'A pilgrimage that can change much',
    subtitle: '{{pilgrimage_name}} — upcoming dates',
    paragraphs: [
      'Hello <strong>{{first_name}}</strong>,',
      'You requested the brochure for <strong>{{pilgrimage_name}}</strong> — and that already says something. Many of the people who travel with us today started exactly here, with a simple curiosity that slowly grew.',
      'Places are limited and accompanied by our team to ensure an experience of prayer, community and faith. If you feel this may be your moment, checking dates and availability is the most natural next step.',
      `If you have any questions before deciding — about the programme, costs, accommodation, or simply whether this path is right for you — message us on ${contactWa} or email ${contactMail}. We are here.`,
    ],
  },
  pilgrimage_testimony: {
    goal: 'Build trust and spiritual desire.',
    defaultSubject: 'Garabandal is not a trip — it is an encounter',
    previewText: 'Many pilgrims return with a peace hard to explain. See the pilgrimage.',
    ctaLabel: 'Discover the Pilgrimage',
    title: 'An experience that transforms',
    subtitle: 'What many experience in Garabandal',
    paragraphs: [
      '{{greeting}},',
      'Many pilgrims share that they arrive in Garabandal with a heavy heart and return with a peace that is hard to explain. It is a small and hidden village — and yet Our Lady\'s message here has touched millions of souls.',
      'People arrive carrying questions they cannot quite formulate. They find silence, prayer, sharing among brothers and sisters in faith — and a presence that so many describe as unmistakable.',
      `If you feel this path may be for you, review the programme at your own pace. And if you need to understand more before deciding, message us on ${contactWa} or email ${contactMail}.`,
    ],
  },
  pilgrimage_faq_objections: {
    goal: 'Answer common questions before registration.',
    defaultSubject: '"I\'d love to go, but..." — {{first_name}}, let\'s talk about it',
    previewText: 'Cost, accommodation, travel, payment plans — all answered.',
    ctaLabel: 'View Details and Get Answers',
    title: 'The most common questions before departing',
    subtitle: '{{pilgrimage_name}}',
    paragraphs: [
      'Hello <strong>{{first_name}}</strong>,',
      '"I\'d really love to go, but I\'m not sure if..." — do you recognise this thought? It is completely normal to want clarity before moving forward.',
      'The most common questions — total cost, single or shared rooms, travel included, instalment payments, cancellation, who accompanies the group — are all answered on the pilgrimage page.',
      `If anything is still unclear, message us on ${contactWa} or email ${contactMail}. We want you to decide with clarity, confidence and peace. No pressure of any kind.`,
    ],
  },
  italy_medjugorje_launch: {
    goal: 'Introduce the Italy and Medjugorje pilgrimage and create urgency around the remaining places.',
    defaultSubject: 'Italy and Medjugorje 2027: 75% of the places are gone',
    previewText: '13 days, 10 shrines, from the tomb of Padre Pio to Medjugorje. See the route.',
    ctaLabel: 'See the Route and Secure My Place',
    title: 'Italy and Medjugorje',
    subtitle: '5–17 April 2027 · 13 days · 10 shrines',
    paragraphs: [
      '{{greeting}},',
      'In April 2027 the Garabandal Apostolate is taking a group to <strong>Italy and Medjugorje</strong> — 13 days, 10 shrines, from the tomb of Padre Pio to the hill of the apparitions.',
      'Places are going quickly: 75% are already taken. Take a look at the full day-by-day programme, with no commitment.',
    ],
  },
  italy_medjugorje_story: {
    goal: 'Build spiritual desire by connecting Garabandal, Padre Pio and Medjugorje.',
    defaultSubject: 'Padre Pio saw Garabandal before he died',
    previewText: 'There is a reason this pilgrimage goes to Italy — and it is not tourism.',
    ctaLabel: 'See the Full Pilgrimage',
    title: 'Where Garabandal and Padre Pio meet',
    subtitle: 'Italy and Medjugorje · April 2027',
    paragraphs: [
      '{{greeting}},',
      'When Conchita reached San Giovanni Rotondo, <strong>Padre Pio</strong> had already died — and still she was given his veil and the message he had left for her.',
      'The story of Garabandal and the story of Italy are tied together. And Medjugorje carries on the same call to prayer and conversion.',
    ],
  },
  italy_medjugorje_value: {
    goal: 'Remove the financial objection: clear price, interest-free instalments, what is included.',
    defaultSubject: '€1,850 all-in — and you can split it into 10',
    previewText: 'Hotel, all meals, drinks and travel included, in up to 10 interest-free instalments.',
    ctaLabel: 'See the Full Cost and Register',
    title: 'What it really costs',
    subtitle: 'Italy and Medjugorje · 5–17 April 2027',
    paragraphs: [
      '{{greeting}},',
      'The question we are asked most is always the same: "how much is it, really?"',
      'It is €1,850 for the land package, with hotel, all meals, drinks and travel included — payable in up to 10 interest-free instalments.',
    ],
  },
  italy_medjugorje_more_spots: {
    goal: 'Tell the waiting list that extra places have opened and drive immediate registration.',
    defaultSubject: 'Places have opened for Italy — you are on the waiting list',
    previewText: 'The group was full. We secured a few more rooms and you are hearing first.',
    ctaLabel: 'Secure My Place Now',
    title: 'Extra places have opened',
    subtitle: 'Italy and Medjugorje · 5-17 April 2027',
    paragraphs: [
      '{{greeting}},',
      'You joined the waiting list for <strong>Italy and Medjugorje, April 2027</strong> because the group was already full.',
      'We managed to secure a few more rooms. These places have not been announced publicly yet — the waiting list comes first.',
    ],
  },
  italy_medjugorje_sold_out: {
    goal: 'Clearly communicate that the pilgrimage is fully booked and prepare interest for the next departure.',
    defaultSubject: 'Important update: Italy and Medjugorje 2027 are fully booked',
    previewText: 'The group is complete. We will share information about another pilgrimage soon.',
    ctaLabel: 'View pilgrimages and news',
    title: 'Italy and Medjugorje are fully booked',
    subtitle: 'April 2027 · group complete',
    paragraphs: [
      '{{greeting}},',
      '<strong>Italy and Medjugorje 2027 are fully booked.</strong> We will share information about another pilgrimage soon.',
    ],
  },
  italy_medjugorje_last_call: {
    goal: 'Close the final places before the registration deadline.',
    defaultSubject: 'Final places for Italy and Medjugorje',
    previewText: 'Registrations close on 30 November. After that the group is closed.',
    ctaLabel: 'Secure the Last Place',
    title: 'Final places',
    subtitle: 'Italy and Medjugorje · registrations until 30 November 2026',
    paragraphs: [
      '{{greeting}},',
      'This is the last email we will send you about <strong>Italy and Medjugorje 2027</strong>. If the timing is not right, we leave it here with respect.',
      'Registrations close on 30 November 2026 — after that the group is closed with the agency and no one else can be added.',
    ],
  },
  abandoned_registration_1: {
    goal: 'Recover a started but unfinished pilgrimage registration.',
    defaultSubject: '{{first_name}}, your spot in {{pilgrimage_name}} is almost secured',
    previewText: 'Places are limited — you can still pick up right where you left off.',
    ctaLabel: 'Resume and Confirm My Spot',
    title: 'Your registration was left unfinished',
    subtitle: '{{pilgrimage_name}}',
    paragraphs: [
      'Hello <strong>{{first_name}}</strong>,',
      'You started registering for <strong>{{pilgrimage_name}}</strong>, but the process was not completed. Places are limited — and yours can still be secured.',
      `If you were simply interrupted, you can resume exactly where you left off with one click. If you ran into any difficulty with payment, details or availability, message us on ${contactWa} or email ${contactMail} and we will help resolve it.`,
    ],
  },
  abandoned_registration_faq: {
    goal: 'Help leads blocked by questions.',
    defaultSubject: 'Did something stop you during registration, {{first_name}}?',
    previewText: 'Payment, rooms, travel, documents — we are here to help.',
    ctaLabel: 'Resume My Registration',
    title: 'It may be simpler than it seems',
    subtitle: 'We are here to help',
    paragraphs: [
      'Hello <strong>{{first_name}}</strong>,',
      'When a registration is left unfinished, it is almost always because of a specific question: instalment payment, single or shared room, travelling alone or in a group, or simply missing details.',
      `You do not need to work it out alone. Message us on ${contactWa} or email ${contactMail} with your question — we are fully available to help. If you are already ready to continue, the button below takes you back to the process in seconds.`,
    ],
  },
  abandoned_registration_final: {
    goal: 'Create moderate urgency before ending follow-up.',
    defaultSubject: '{{first_name}}, a final invitation about your registration',
    previewText: 'If this path still makes sense for you, this is a good moment.',
    ctaLabel: 'Complete My Registration',
    title: 'A final invitation, with all respect',
    subtitle: '{{pilgrimage_name}}',
    paragraphs: [
      '{{greeting}},',
      'This is the last email we will send about the registration for <strong>{{pilgrimage_name}}</strong>. If this is not the right time, we leave it here with full respect for your decision — and we will always be available whenever you wish.',
      'But if this path still makes sense to you — and it is often when we least expect it that these doors open — you can complete your registration with one click. Places are limited and the team will be glad to confirm your booking.',
    ],
  },
  waitlist_welcome: {
    goal: 'Confirm interest and keep the contact warm.',
    defaultSubject: '{{first_name}}, you are on the list — we will alert you the moment a place opens',
    previewText: 'You will be among the first to know when a date or place opens.',
    ctaLabel: 'View Available Pilgrimages',
    title: 'You are on the list — we will alert you when places open',
    subtitle: 'Apostolate of Garabandal',
    paragraphs: [
      'Hello <strong>{{first_name}}</strong>,',
      'We confirm that your interest has been registered. When there are new dates, places or related pilgrimages, we will contact you directly — before we announce to the general public.',
      `In the meantime, you can view the pilgrimages that are currently open. And if you have questions before any place becomes available, message us on ${contactWa} or email ${contactMail}.`,
    ],
  },
  waitlist_open_spot: {
    goal: 'Convert waiting-list contacts when availability opens — always with the real number of places.',
    defaultSubject: '{{first_name}}, {{vacancies_phrase}} on the pilgrimage to Garabandal',
    previewText: 'Good news: {{vacancies_phrase}} on {{pilgrimage_name}}.',
    ctaLabel: 'Secure My Place',
    title: 'There are places on your pilgrimage',
    subtitle: '{{pilgrimage_name}}',
    paragraphs: [
      '{{greeting}},',
      'We are contacting you because you joined the waiting list — and right now {{vacancies_phrase}} on the pilgrimage <strong>{{pilgrimage_name}}</strong>.',
      'Places fill quickly. If this date makes sense for you, we recommend viewing the details now and moving forward with registration. We are here for any help you may need.',
    ],
  },
  waitlist_more_spots: {
    goal: 'Activate the waiting list with honest urgency when more places may open.',
    defaultSubject: '{{first_name}}, more places may open in November',
    previewText: 'Demand was enormous. The Apostolate may open more places — but only a few will be chosen.',
    ctaLabel: 'Message us now on WhatsApp',
    title: 'There may be more places — and you are first in line',
    subtitle: '{{pilgrimage_name}}',
    paragraphs: [
      '{{greeting}},',
      'Demand for <strong>{{pilgrimage_name}}</strong> was so great that the places sold out. Precisely for that reason, the Apostolate is studying the possibility of releasing a few more places — and only a limited number of people can be chosen.',
      `You are on the waiting list, so you have priority to be considered. If you feel this call, contact us urgently on ${contactWa}: those who show interest first move to the front of the selection.`,
    ],
  },
  payment_support: {
    goal: 'Support bookings with pending payments.',
    defaultSubject: '{{first_name}}, we can help you complete the payment',
    previewText: 'A pending payment — but simple to resolve. We can help.',
    ctaLabel: 'Manage My Registration',
    title: 'Payment still pending',
    subtitle: '{{pilgrimage_name}}',
    paragraphs: [
      'Hello <strong>{{first_name}}</strong>,',
      'We are following your registration and noticed there may still be a pending payment or proof of payment to register. We do not want you to lose your place over a technical matter.',
      `You can manage everything from your registration with one click. If you have already made the bank transfer, simply send the proof and the team will take care of the rest. If you have any difficulty, message us on ${contactWa} or email ${contactMail}.`,
    ],
  },
} satisfies Partial<Record<MarketingTemplateKey, MarketingTemplateLocalizedContent>>;
