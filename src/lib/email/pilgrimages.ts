/** Família: peregrinações (inscrição, pagamentos, lista de espera, campanhas). */
import { Button, Header, HeadingSmall, InfoRow, Layout, LINK_STYLE, List, Note, Progress, Quote, Section, Steps, Text, Ticket, TitledList, contactMail, contactWa, escapeHtml, } from './ui';
import { emailPhoto, type EmailPhotoName } from './photos';
import { EMAIL_FONT_STACK, EMAIL_THEME } from './theme';
import { renderShowroomBookingConfirmation } from './booking-confirmation';
import type { EmailLocale, BookingAutopayEmailInput, PilgrimagePaymentReminderInput, AbandonmentRecoveryInput, RegistrationRecoveryStep, BookingPaymentPlanUpdatedInput, MarketingTemplateKey, MarketingTemplateDefinition, MarketingTemplateLocalizedContent } from './types';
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

/** Prestações automáticas no cartão: ligadas, a caminho, pagas, recusadas ou desligadas. */
export const renderBookingAutopayEmail = (payload: BookingAutopayEmailInput) => {
  const { locale, kind, upcoming } = payload;
  const isEn = locale === 'en';
  const t = (pt: string, en: string) => (isEn ? en : pt);
  const money = (value: number) => formatCurrency(value, 'EUR', locale);
  const day = longDate(payload.chargeOn, locale);
  const next = upcoming[0];
  const last = upcoming.length === 1;
  const off = t('Você não precisa fazer nada. Para trocar o cartão ou desligar, use o botão acima.', 'You do not need to do anything. To change your card or turn this off, use the button above.');
  const copy: Record<BookingAutopayEmailInput['kind'], { title: string; text: string; button: string; note?: string }> = {
    started: {
      title: t('Suas parcelas agora são automáticas', 'Your instalments are now automatic'),
      text: t('Seu cartão ficou guardado na Reduniq. Vamos cobrar cada parcela no dia certo, e avisamos 3 dias antes.', 'Your card is stored by Reduniq. We will charge each instalment on its due date, and let you know 3 days before.'),
      button: t('Ver minha inscrição', 'View my registration'),
      note: t('Depois da última parcela, tudo para sozinho e seu cartão é apagado. Para desligar antes, use o botão acima.', 'After the last instalment it all stops by itself and your card is deleted. To turn it off sooner, use the button above.'),
    },
    not_saved: {
      title: t('Seu cartão não ficou guardado', 'Your card was not saved'),
      text: t('Seu pagamento foi recebido, mas o banco não deixou guardar o cartão. As próximas parcelas não serão cobradas automaticamente: você paga cada uma na página da inscrição.', 'Your payment was received, but your bank did not allow the card to be saved. The next instalments will not be charged automatically: you pay each one on your registration page.'),
      button: t('Ver minha inscrição', 'View my registration'),
    },
    notice: {
      title: t(`Sua parcela será cobrada em ${day}`, `Your instalment will be charged on ${day}`),
      text: t('A cobrança sai do cartão que você guardou.', 'It will be charged to the card you saved.'),
      button: t('Ver minha inscrição', 'View my registration'),
      note: t(`${off} Se já pagou esta parcela de outra forma, o cartão não será cobrado.`, `${off} If you have already paid this instalment another way, your card will not be charged.`),
    },
    paid: {
      title: t('Recebemos sua parcela', 'We received your instalment'),
      text: next
        ? t(`Obrigado. A próxima é de ${money(next.amount)}, em ${longDate(next.date, locale)}.`, `Thank you. The next one is ${money(next.amount)}, on ${longDate(next.date, locale)}.`)
        : t('Obrigado.', 'Thank you.'),
      button: t('Ver minha inscrição', 'View my registration'),
      note: t('A fatura chega em outro email.', 'Your invoice comes in a separate email.'),
    },
    failed: {
      title: t('Seu cartão não foi cobrado', 'Your card was not charged'),
      text: t(`O banco não aceitou a parcela de ${day}. Não vamos tentar de novo sozinhos. Você pode usar outro cartão ou pagar de outra forma.`, `Your bank did not accept the instalment due on ${day}. We will not try again on our own. You can use another card or pay another way.`),
      button: t('Pagar esta parcela', 'Pay this instalment'),
    },
    stopped: {
      title: t('O pagamento automático está desligado', 'Automatic payment is off'),
      text: next
        ? t('Não vamos cobrar mais o seu cartão, e ele foi retirado da sua inscrição. As datas e os valores das parcelas continuam iguais: você paga na página da inscrição.', 'We will not charge your card again, and it has been removed from your registration. Your instalment dates and amounts stay the same: you pay on your registration page.')
        : t('Não vamos cobrar mais o seu cartão, e ele foi retirado da sua inscrição.', 'We will not charge your card again, and it has been removed from your registration.'),
      button: t('Ver minha inscrição', 'View my registration'),
    },
    finished: {
      title: t('Está tudo pago', 'Everything is paid'),
      text: t('Sua peregrinação está paga por inteiro. O pagamento automático parou e seu cartão foi retirado da sua inscrição.', 'Your pilgrimage is fully paid. Automatic payment has stopped and your card has been removed from your registration.'),
      button: t('Ver minha inscrição', 'View my registration'),
    },
  };
  const { title, text, button, note } = copy[kind];
  const about = ['notice', 'paid', 'failed'].includes(kind) && payload.amount;
  const list = kind === 'started' ? upcoming : [];
  const firstName = firstNameOf(payload.recipientName);

  return {
    subject: `${title}: ${payload.pilgrimageName}`,
    html: Layout({
      title,
      preview: text,
      locale,
      children: CompactOpening({ image: emailPhoto('nossa-senhora', locale), title }) + Section({
        children: `
          ${Text(firstName ? `${t('Olá', 'Hello')} ${firstName},` : t('Olá,', 'Hello,'))}
          ${Text(text)}
          ${about || kind === 'started' ? Ticket({
            title: escapeHtml(payload.pilgrimageName),
            facts: facts([
              [t('Cartão', 'Card'), payload.cardSuffix ? t(`final ${escapeHtml(payload.cardSuffix)}`, `ending in ${escapeHtml(payload.cardSuffix)}`) : ''],
              [kind === 'paid' ? t('Data', 'Date') : t('Dia da cobrança', 'Charge date'), kind === 'failed' ? '' : day],
            ]),
            footer: TicketAmount(
              kind === 'started' ? (last ? t('Última parcela', 'Last instalment') : t('Próxima parcela', 'Next instalment'))
                : kind === 'paid' ? t('Pago', 'Paid') : kind === 'failed' ? t('Não cobrado', 'Not charged') : t('Vamos cobrar', 'We will charge'),
              money(payload.amount || 0),
              t('Já inclui a taxa de pagamento.', 'Includes the payment fee.'),
            ),
          }) : ''}
          ${payload.cardExpires && ['started', 'notice', 'paid'].includes(kind) ? Text(t(
            `<strong>Seu cartão vence em ${escapeHtml(payload.cardExpires)}, antes da última parcela.</strong> Quando receber o novo, troque na página da inscrição.`,
            `<strong>Your card expires in ${escapeHtml(payload.cardExpires)}, before the last instalment.</strong> When you get the new one, change it on your registration page.`,
          )) : ''}
          ${payload.bookingUrl ? Button({ label: button, url: payload.bookingUrl }) : ''}
          ${note && payload.bookingUrl ? Note(note) : ''}
          ${list.length > 1 ? `${HeadingSmall(t('Quando vamos cobrar', 'When we will charge'))}
          ${list.map((item, index) => InfoRow({ label: longDate(item.date, locale), value: money(item.amount), isLast: index === list.length - 1 })).join('')}` : ''}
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
} satisfies Partial<Record<MarketingTemplateKey, MarketingTemplateLocalizedContent>>;
