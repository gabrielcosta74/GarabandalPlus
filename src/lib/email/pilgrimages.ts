/** Família: peregrinações (inscrição, pagamentos, lista de espera, campanhas). */
import { Button, Card, Code, Feature, Header, HeadingSmall, Highlight, InfoRow, Layout, LINK_STYLE, List, Note, NotePanel, Quote, Section, Steps, Text, TitledList, contactMail, contactWa, escapeHtml, WHATSAPP_CONTACT_URL } from './ui';
import { renderShowroomBookingConfirmation } from './booking-confirmation';
import { APP_URL } from '../config';
import type { EmailLocale, PilgrimagePaymentReminderInput, BrochureEmailInput, AbandonmentRecoveryInput, RegistrationRecoveryStep, BookingPaymentPlanUpdatedInput, EarlyAccessCodeEmailInput, MarketingTemplateKey, MarketingTemplatePayload, MarketingTemplateDefinition, MarketingTemplateLocalizedContent } from './types';
import { COLORS, formatCurrency, formatDate, BENEFIT_IMG, benefitChecklist, emailNotePanel, emailSteps, emailFeatureBlock, supportSentence, marketingUrl } from './helpers';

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

const testimonialCard = (locale: EmailLocale, index = 0) => {
  const t = REAL_TESTIMONIALS[index % REAL_TESTIMONIALS.length];
  return Quote(locale === 'en' ? t.en : t.pt, t.author);
};

// Card dinâmico da peregrinação recomendada: imagem real + estado (vaga/lista de espera)
// + nome + datas. Nome/datas/badge são placeholders resolvidos por fillMarketingVariables.
const pilgrimageCard = () => Feature({
  image: '{{pilgrimage_image_url}}',
  title: '{{pilgrimage_name}}',
  meta: '{{pilgrimage_facts}}',
});

const pilgrimageTestimonyContent = (locale: EmailLocale) => {
  const isEn = locale === 'en';
  const intro = isEn
    ? [
        '{{greeting}},',
        'Garabandal is a small, hidden village. And yet Our Lady\'s message here has touched millions.',
        'Those who go rarely come back the same. Here is what a few pilgrims told us:',
      ]
    : [
        '{{greeting}},',
        'Garabandal é um lugarejo pequeno e escondido. E, ainda assim, a mensagem de Nossa Senhora aqui tocou milhões.',
        'Quem vai, dificilmente volta o mesmo. Veja o que alguns peregrinos nos contaram:',
      ];
  const closing = isEn
    ? 'If you feel this path may be for you, take a look at the dates below.'
    : 'Se você sente que esse caminho pode ser o seu, veja as datas logo abaixo.';
  return `${intro.map((p) => Text(p)).join('')}${pilgrimageCard()}${testimonialCard(locale, 0)}${testimonialCard(locale, 3)}${Text(closing)}`;
};

const pilgrimageFaqContent = (locale: EmailLocale) => {
  const isEn = locale === 'en';
  const intro = isEn
    ? [
        '{{greeting}},',
        '"I\'d love to go, but I\'m not sure I can..." — do you recognise this thought? It is completely normal to want everything clear before moving forward.',
      ]
    : [
        '{{greeting}},',
        '"Adoraria ir, mas não sei se consigo..." — reconhece esse pensamento? É completamente normal querer ter tudo claro antes de decidir.',
      ];
  const checklist = isEn
    ? benefitChecklist('The most common questions — all answered', [
        '<strong>Total cost</strong> and payment by instalments',
        '<strong>Single or shared</strong> room options',
        '<strong>Travel</strong> included and who accompanies the group',
        '<strong>Cancellation</strong> and what happens if plans change',
      ])
    : benefitChecklist('As dúvidas mais comuns — todas respondidas', [
        '<strong>Valor total</strong> e pagamento parcelado',
        'Quarto <strong>individual ou compartilhado</strong>',
        '<strong>Viagem</strong> incluída e quem acompanha o grupo',
        '<strong>Cancelamento</strong> e o que acontece se os planos mudarem',
      ]);
  const closing = isEn
    ? `If anything is still unclear, message us on ${contactWa}. We want you to decide with clarity, confidence and peace — no pressure of any kind.`
    : `Se ainda ficar alguma dúvida, fale com a gente pelo ${contactWa}. Queremos que você decida com clareza, confiança e paz — sem pressão de nenhum tipo.`;
  return `${intro.map((p) => Text(p)).join('')}${pilgrimageCard()}${checklist}${Text(closing)}`;
};

const brochureFollowupContent = (locale: EmailLocale) => {
  const isEn = locale === 'en';
  const intro = isEn
    ? [
        '{{greeting}},',
        'You asked for the itinerary of <strong>{{pilgrimage_name}}</strong> — and that already says something.',
        'Many who travel with us today started exactly like you: with a quiet curiosity that kept growing.',
      ]
    : [
        '{{greeting}},',
        'Você pediu o roteiro de <strong>{{pilgrimage_name}}</strong> — e isso já diz muito.',
        'Muita gente que hoje viaja com a gente começou exatamente assim: com uma curiosidade simples que foi crescendo.',
      ];
  const note = isEn
    ? emailNotePanel('Small groups, limited places', 'Each pilgrimage is guided by our team, in a spirit of prayer and fellowship. Places fill quickly.')
    : emailNotePanel('Grupos pequenos, vagas limitadas', 'Cada peregrinação é acompanhada pela nossa equipe, com espírito de oração e comunhão. As vagas se preenchem rápido.');
  const closing = isEn
    ? 'If this feels like your moment, checking the dates is the natural next step.'
    : 'Se você sente que é o seu momento, ver as datas é o próximo passo natural.';
  return `${intro.map((p) => Text(p)).join('')}${pilgrimageCard()}${testimonialCard(locale, 1)}${note}${Text(closing)}`;
};

const paymentSupportContent = (locale: EmailLocale) => {
  const isEn = locale === 'en';
  const intro = isEn
    ? [
        '{{greeting}},',
        'We are following your registration for <strong>{{pilgrimage_name}}</strong> and noticed a payment may still be pending.',
        'We do not want you to lose your place over a small detail. It is simple to sort out:',
      ]
    : [
        '{{greeting}},',
        'Estamos acompanhando sua inscrição em <strong>{{pilgrimage_name}}</strong> e notamos que um pagamento pode estar pendente.',
        'Não queremos que você perca a vaga por um detalhe. É simples de resolver:',
      ];
  const steps = isEn
    ? emailSteps('How to complete it', [
        'Open your registration using the button below.',
        'Already paid by bank transfer? Just upload the receipt.',
        'Our team confirms everything and secures your place.',
      ])
    : emailSteps('Como concluir', [
        'Abra sua inscrição no botão abaixo.',
        'Já pagou por transferência? É só enviar o comprovante.',
        'Nossa equipe confirma tudo e garante sua vaga.',
      ]);
  return `${intro.map((p) => Text(p)).join('')}${steps}`;
};

// Primeiro email de recuperação adaptado ao passo onde a pessoa parou. Cada
// texto só promete o que o formulário oferece de facto (prestações, formas de
// pagamento, opções de quarto); dúvidas de voos seguem para a equipa.
const REGISTRATION_STEP_RECOVERY: Record<RegistrationRecoveryStep, Record<EmailLocale, { intro: string; title: string; desc: string; checklistTitle: string; items: string[] }>> = {
  dados: {
    pt: {
      intro: 'Você começou a inscrição para <strong>{{pilgrimage_name}}</strong> e já deu o primeiro passo. Faltam só os dados de cada peregrino — leva poucos minutos.',
      title: 'Faltam só os seus dados',
      desc: 'Nome, data de nascimento e morada de cada pessoa. Pode retomar exatamente onde parou.',
      checklistTitle: 'Tenha em mãos',
      items: ['Nome completo de cada peregrino', 'Data de nascimento', 'Morada completa', 'CPF ou NIF, se quiser a fatura no seu nome'],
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
      desc: 'Pode escolher cama de casal ou camas separadas e indicar com quem quer ficar. Se viaja sozinho, pode partilhar com outro peregrino do grupo.',
      checklistTitle: 'Opções de quarto',
      items: ['Cama de casal ou camas separadas', 'Ficar com um amigo ou familiar do grupo', 'Partilhar com outro peregrino, se viaja sozinho'],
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
      items: ['O que está incluído para o seu país', 'Como chegar ao ponto de encontro do grupo', 'Datas e horários de chegada e regresso'],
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

const registrationStepRecoveryContent = (locale: EmailLocale, step: RegistrationRecoveryStep) => {
  const copy = REGISTRATION_STEP_RECOVERY[step][locale === 'en' ? 'en' : 'pt'];
  return `${Text('{{greeting}},')}${Text(copy.intro)}
      ${emailFeatureBlock({ image: '{{pilgrimage_image_url}}', title: copy.title, desc: copy.desc })}
      ${benefitChecklist(copy.checklistTitle, copy.items)}
      ${testimonialCard(locale, 2)}
      ${Text(supportSentence(locale))}`;
};

const pilgrimageRecoveryContent = (locale: EmailLocale, stage: 'start' | 'faq' | 'final', step?: RegistrationRecoveryStep | null) => {
  const isEn = locale === 'en';
  if (stage === 'start' && step && REGISTRATION_STEP_RECOVERY[step]) {
    return registrationStepRecoveryContent(locale, step);
  }
  if (stage === 'faq') {
    return isEn
      ? `${Text('{{greeting}},')}${Text('When a registration is left unfinished, it is often because of one concrete question. That is normal: a pilgrimage is a serious decision and you should move forward with peace.')}
        ${emailFeatureBlock({ image: '{{pilgrimage_image_url}}', title: 'You do not need to solve everything alone', desc: 'We can help with payment options, accommodation, travelling alone or with family, documents and any practical doubts before you confirm.' })}
        ${benefitChecklist('Common questions we can clarify', ['Payment by instalments or bank transfer', 'Single or shared room options', 'Travel details and group accompaniment', 'What happens if plans change before departure'])}
        ${Text(`${supportSentence(locale)} If you are ready, the button below takes you back to your registration.`)}`
      : `${Text('{{greeting}},')}${Text('Quando uma inscrição fica pela metade, quase sempre há uma dúvida concreta por trás. É normal: uma peregrinação é uma decisão importante e deve ser tomada com paz.')}
        ${emailFeatureBlock({ image: '{{pilgrimage_image_url}}', title: 'Você não precisa resolver tudo sozinho', desc: 'A gente ajuda com pagamento parcelado, hospedagem, viagem sozinho ou acompanhado, documentos e qualquer dúvida prática antes de confirmar.' })}
        ${benefitChecklist('Dúvidas que podemos esclarecer', ['Pagamento parcelado ou por transferência', 'Quarto individual ou compartilhado', 'Detalhes da viagem e acompanhamento do grupo', 'O que acontece se os planos mudarem antes da partida'])}
        ${Text(`${supportSentence(locale)} Se já está pronto, o botão abaixo leva você de volta à inscrição.`)}`;
  }

  if (stage === 'final') {
    return isEn
      ? `${Text('{{greeting}},')}${Text('This is the last email we will send about your registration for <strong>{{pilgrimage_name}}</strong>. If this is not the right moment, we leave it here with respect.')}
        ${emailFeatureBlock({ image: '{{pilgrimage_image_url}}', title: '{{pilgrimage_name}}', desc: 'If this pilgrimage still speaks to your heart, this may be the right time to finish. We only mention a place here when there is real availability.' })}
        ${testimonialCard(locale, 0)}
        ${emailSteps('Before you decide', ['Review the programme and dates one final time.', 'Confirm the details that matter most to you.', 'Continue only if you feel ready and at peace.'])}
        ${Text(`${supportSentence(locale)} We will be glad to help, without pressure.`)}`
      : `${Text('{{greeting}},')}${Text('Este é o último email que enviamos sobre sua inscrição em <strong>{{pilgrimage_name}}</strong>. Se este não for o momento certo, ficamos por aqui com respeito.')}
        ${emailFeatureBlock({ image: '{{pilgrimage_image_url}}', title: '{{pilgrimage_name}}', desc: 'Se essa peregrinação ainda fala ao seu coração, este pode ser o momento certo para concluir. Só mencionamos vaga aqui quando há disponibilidade real.' })}
        ${testimonialCard(locale, 0)}
        ${emailSteps('Antes de decidir', ['Reveja o programa e as datas uma última vez.', 'Confirme os detalhes que são mais importantes para você.', 'Avance apenas se sentir que está pronto e em paz.'])}
        ${Text(`${supportSentence(locale)} A gente ajuda com gosto, sem pressão.`)}`;
  }

  return isEn
    ? `${Text('{{greeting}},')}${Text('You started registering for <strong>{{pilgrimage_name}}</strong>, but did not finish. It happens — an interruption, a question, a little more time to decide.')}
      ${emailFeatureBlock({ image: '{{pilgrimage_image_url}}', title: '{{pilgrimage_name}}', desc: 'Places are limited, but yours can still be secured. Pick up exactly where you left off — in just a few clicks.' })}
      ${emailSteps('Three quick steps', ['Resume the registration from where you stopped.', 'Confirm your details, room preference and payment method.', 'Get confirmation and guidance from the Apostolate team.'])}
      ${testimonialCard(locale, 2)}
      ${Text(supportSentence(locale))}`
    : `${Text('{{greeting}},')}${Text('Você começou a inscrição para <strong>{{pilgrimage_name}}</strong>, mas não concluiu. Acontece — uma interrupção, uma dúvida, um tempo a mais para decidir.')}
      ${emailFeatureBlock({ image: '{{pilgrimage_image_url}}', title: '{{pilgrimage_name}}', desc: 'As vagas são limitadas, mas a sua ainda pode ser garantida. Retome exatamente de onde parou — em poucos cliques.' })}
      ${emailSteps('Três passos rápidos', ['Retome a inscrição de onde parou.', 'Confirme seus dados, preferência de quarto e forma de pagamento.', 'Receba a confirmação e o acompanhamento da equipe do Apostolado.'])}
      ${testimonialCard(locale, 2)}
      ${Text(supportSentence(locale))}`;
};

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

// Vagas — a percentagem é a mesma que o site mostra na pill.
const italyScarcityBar = (locale: EmailLocale) => {
  const isEn = locale === 'en';
  const pct = ITALY_CAMPAIGN.scarcityPct;
  const bar = `
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:18px 0 0;"><tr>
      <td width="${pct}%" height="6" bgcolor="${COLORS.heading}" style="width:${pct}%;height:6px;background:${COLORS.heading};border-radius:3px 0 0 3px;font-size:0;line-height:6px;">&nbsp;</td>
      <td width="${100 - pct}%" height="6" bgcolor="#d5dbe6" style="width:${100 - pct}%;height:6px;background:#d5dbe6;border-radius:0 3px 3px 0;font-size:0;line-height:6px;">&nbsp;</td>
    </tr></table>
    <p style="margin:16px 0 0;font-size:15px;line-height:22px;"><a href="${italyUrl(locale)}" style="${LINK_STYLE}">${isEn ? 'See the remaining places' : 'Ver as vagas que restam'}</a></p>`;
  return Highlight({
    value: isEn ? `${pct}% of the places are gone` : `${pct}% das vagas já foram`,
    text: isEn
      ? 'Only a small group travels — and the remaining places are the last of this pilgrimage. There is no second departure in 2027.'
      : 'Só um grupo pequeno viaja — e as vagas que restam são as últimas desta peregrinação. Não há uma segunda saída em 2027.',
    extra: bar,
  });
};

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

// Roteiro: cada paragem com o santuário/santo que a justifica.
const italyRouteWidget = (locale: EmailLocale) => {
  const isEn = locale === 'en';
  return `${HeadingSmall(isEn ? 'From Rome to Medjugorje' : 'De Roma a Medjugorje')}
    ${Text(isEn ? '13 days, 2 countries and 10 of the greatest shrines in Europe, in one single journey.' : '13 dias, 2 países e 10 dos maiores santuários da Europa, numa só viagem.')}
    ${Card({
      children: ITALY_CAMPAIGN.stops.map((stop, index) => InfoRow({
        label: `<span style="color:${COLORS.heading};font-weight:500;">${isEn ? stop.en : stop.pt}</span>`,
        value: `<span style="color:${COLORS.textLight};font-weight:400;">${isEn ? stop.note.en : stop.note.pt}</span>`,
        isLast: index === ITALY_CAMPAIGN.stops.length - 1,
      })).join(''),
    })}`;
};

// Cartão de preço: terrestre + inscrição + parcelamento. Valores de leitura —
// nenhum cálculo de pagamento vive aqui.
const italyPriceWidget = (locale: EmailLocale, payload: MarketingTemplatePayload) => {
  const isEn = locale === 'en';
  const price = isEn ? ITALY_CAMPAIGN.price.en : ITALY_CAMPAIGN.price.pt;
  const deposit = isEn ? ITALY_CAMPAIGN.deposit.en : ITALY_CAMPAIGN.deposit.pt;
  const localLand = italyLocalPrice(ITALY_CAMPAIGN.landPriceEur, payload);
  const localDeposit = italyLocalPrice(ITALY_CAMPAIGN.depositEur, payload);
  const localSingle = italyLocalPrice(ITALY_CAMPAIGN.singleSupplementEur, payload);
  const localInstalment = italyLocalPrice(
    (ITALY_CAMPAIGN.landPriceEur - ITALY_CAMPAIGN.depositEur) / ITALY_CAMPAIGN.installments,
    payload,
  );
  const instalmentEur = isEn
    ? `€${Math.round((ITALY_CAMPAIGN.landPriceEur - ITALY_CAMPAIGN.depositEur) / ITALY_CAMPAIGN.installments)}`
    : `${Math.round((ITALY_CAMPAIGN.landPriceEur - ITALY_CAMPAIGN.depositEur) / ITALY_CAMPAIGN.installments)} €`;
  const beside = (value: string) =>
    value ? `<span style="color:${COLORS.textLight};font-weight:400;"> (≈ ${value})</span>` : '';
  return `${Highlight({
      value: `${price}${localLand ? `<span style="font-size:17px;font-weight:400;letter-spacing:0;color:${COLORS.textLight};">&nbsp; ≈ ${localLand}</span>` : ''}`,
      text: isEn
        ? `Per person, land package (no flight). Hotel, all meals, drinks and coach travel included, for ${ITALY_CAMPAIGN.stops.length} shrines across 13 days.`
        : `Por pessoa, terrestre (sem voo). Hotel, alimentação completa, bebidas e transporte incluídos, para ${ITALY_CAMPAIGN.stops.length} santuários em 13 dias.`,
      extra: `<div style="margin:14px 0 0;border-top:1px solid ${COLORS.border};">
        ${InfoRow({ label: isEn ? 'Registration (deposit)' : 'Inscrição (entrada)', value: `${deposit}${beside(localDeposit)}` })}
        ${InfoRow({
          label: isEn ? `The rest, in up to ${ITALY_CAMPAIGN.installments} interest-free instalments` : `O restante, em até ${ITALY_CAMPAIGN.installments}x sem juros`,
          value: `${instalmentEur}${beside(localInstalment)}`,
        })}
        ${InfoRow({ label: isEn ? 'Single room (optional)' : 'Quarto individual (opcional)', value: `+ ${isEn ? ITALY_CAMPAIGN.single.en : ITALY_CAMPAIGN.single.pt}${beside(localSingle)}`, isLast: true })}
      </div>`,
    })}
    ${Note(isEn
      ? 'Pay by card, bank transfer, MB WAY or Multibanco (Portugal), or PIX (Brazil).'
      : 'Pague por PIX (Brasil), cartão, MB WAY, Multibanco ou transferência bancária.')}
    ${localLand ? Note(isEn
      ? 'Amounts are charged in euros; the conversion shown is indicative and follows the exchange rate of the day.'
      : 'Os valores são cobrados em euros; a conversão indicada é aproximada e segue o câmbio do dia.') : ''}`;
};

// Incluído / não incluído lado a lado. A honestidade sobre o voo evita a
// objeção surgir depois, já dentro do formulário de inscrição.
const italyIncludedWidget = (locale: EmailLocale) => {
  const isEn = locale === 'en';
  const included = isEn
    ? ['4★ hotels', 'All meals', 'Drinks with meals', 'Coach travel throughout', 'Airport transfers']
    : ['Hotéis 4★', 'Alimentação completa', 'Bebidas às refeições', 'Transporte em autocarro', 'Transferes de aeroporto'];
  const excluded = isEn
    ? ['Flights', 'Travel insurance']
    : ['Bilhetes de avião', 'Seguro de viagem'];
  return Card({
    children: `
      ${InfoRow({ label: isEn ? 'Included' : 'Incluído', value: included.join('<br>') })}
      ${InfoRow({ label: isEn ? 'Not included' : 'Não incluído', value: excluded.join('<br>'), isLast: true })}`,
  });
};

const italyDeadlineWidget = (locale: EmailLocale) => {
  const isEn = locale === 'en';
  return emailNotePanel(
    isEn ? `Registrations close on ${ITALY_CAMPAIGN.deadline.en}` : `As inscrições fecham a ${ITALY_CAMPAIGN.deadline.pt}`,
    isEn
      ? 'After that date the group is closed with the travel agency and no further places can be added — not even if someone cancels. Departure is on 5 April 2027.'
      : 'Depois dessa data o grupo é fechado junto da agência e não é possível acrescentar mais ninguém — nem se alguém desistir. A partida é a 5 de abril de 2027.',
  );
};

const italyFlightNote = (locale: EmailLocale) =>
  locale === 'en'
    ? emailNotePanel(
        'About the flights',
        'Pilgrims living in Portugal or Brazil travel on the flight package arranged by our travel agency (paid directly to the agency, never added to the land price). From any other country you book your own flights — you only need to be in Rome by 10:00 on 5 April 2027. We tell you exactly what to book.',
      )
    : emailNotePanel(
        'Sobre os voos',
        'Quem mora em Portugal ou no Brasil viaja no pacote aéreo da nossa agência (pago direto à agência, nunca somado ao terrestre). De qualquer outro país, você compra a própria passagem — só precisa estar em Roma até às 10:00 do dia 5 de abril de 2027. A gente diz exatamente o que reservar.',
      );

// CTA secundário: quem tem dúvida raramente clica no botão principal, mas fala
// no WhatsApp. Os emails saem de no-reply@, por isso nunca pedimos resposta.
const italyTalkToUs = (locale: EmailLocale) =>
  locale === 'en'
    ? `${Text(`Any question at all — flights, rooms, travelling alone, paying in instalments — message us on ${contactWa} or email ${contactMail}. A real person answers.`)}`
    : `${Text(`Qualquer dúvida — voos, quarto, viajar sozinho(a), parcelamento — fale com a gente pelo ${contactWa} ou por ${contactMail}. Quem responde é uma pessoa de verdade.`)}`;

// Vagas extra: um único bloco, com o número grande e a data/preço numa linha.
// Deliberadamente curto — este email vive da capa da peregrinação e do botão,
// não de widgets. Quem quiser o detalhe todo clica e lê na página.
const italyExtraSpotsBar = (locale: EmailLocale, payload: MarketingTemplatePayload) => {
  const isEn = locale === 'en';
  const spots = Math.max(0, Number(payload.pilgrimageVacancies ?? 0));
  const headline = isEn
    ? spots === 1 ? 'special place' : 'special places'
    : spots === 1 ? 'vaga especial' : 'vagas especiais';
  const essentials = isEn
    ? `${ITALY_CAMPAIGN.dates.en} · ${ITALY_CAMPAIGN.price.en} · up to ${ITALY_CAMPAIGN.installments} interest-free instalments`
    : `${ITALY_CAMPAIGN.dates.pt} · ${ITALY_CAMPAIGN.price.pt} · em até ${ITALY_CAMPAIGN.installments}x sem juros`;
  return Highlight({ value: `${spots} ${headline}`, text: essentials });
};

// Email curto de propósito: capa, uma frase, o número e o botão. Quem quiser
// datas, roteiro e preço detalhado clica e lê na página da peregrinação.
const italyMoreSpotsContent = (locale: EmailLocale, payload: MarketingTemplatePayload) => {
  const isEn = locale === 'en';
  const spots = Math.max(0, Number(payload.pilgrimageVacancies ?? 0));
  const line = isEn
    ? `We have opened <strong>${spots} special places</strong> for those on the waiting list for <strong>Italy and Medjugorje</strong>. You are hearing first.`
    : `Abrimos <strong>${spots} vagas especiais</strong> para quem está na lista de espera da <strong>Itália e Medjugorje</strong>. Você é o primeiro a saber.`;
  return `${Text('{{greeting}},')}${Text(line)}
    ${italyExtraSpotsBar(locale, payload)}`;
};

// Aviso factual de encerramento. Não reutiliza a barra de escassez nem qualquer
// percentagem manual: esta comunicação só afirma que o grupo está completo e
// não promete vagas adicionais.
const italySoldOutContent = (locale: EmailLocale) => {
  const isEn = locale === 'en';
  const paragraphs = isEn
    ? [
        '{{greeting}},',
        'We are writing with an important update: <strong>Italy and Medjugorje 2027 are now fully booked.</strong>',
        'We are grateful for the trust of everyone who hoped to make this pilgrimage. At this time, there are no additional confirmed places for this group.',
        'The Apostolate will share information about another pilgrimage soon. Keep an eye on our website and communications so you can be among the first to know.',
      ]
    : [
        '{{greeting}},',
        'Escrevemos-lhe com uma informação importante: a peregrinação a <strong>Itália e Medjugorje 2027 está esgotada.</strong>',
        'Agradecemos a confiança de todos os que desejaram fazer esta peregrinação. Neste momento, não existem vagas adicionais confirmadas para este grupo.',
        'O Apostolado partilhará em breve informação sobre uma nova peregrinação. Acompanhe o nosso site e as nossas comunicações para ser dos primeiros a saber.',
      ];

  return `${paragraphs.map((paragraph) => Text(paragraph)).join('')}
    ${emailNotePanel(
      isEn ? 'What happens next' : 'O que acontece agora',
      isEn
        ? 'We will announce the next pilgrimage as soon as its programme and registration details are ready.'
        : 'Anunciaremos a próxima peregrinação assim que o programa e as condições de inscrição estiverem prontos.',
    )}
    ${Text(isEn ? 'Thank you for walking with the Apostolate. You remain in our prayers.' : 'Obrigado por caminhar com o Apostolado. Continua nas nossas orações.')}`;
};

const italyLaunchContent = (locale: EmailLocale) => {
  const isEn = locale === 'en';
  const intro = isEn
    ? [
        '{{greeting}},',
        'In April 2027 the Garabandal Apostolate is taking a group to <strong>Italy and Medjugorje</strong> — 13 days, 10 shrines, from the tomb of Padre Pio to the hill of the apparitions in Medjugorje.',
        'We are writing to you because the places are going faster than we expected.',
      ]
    : [
        '{{greeting}},',
        'Em abril de 2027 o Apostolado de Garabandal leva um grupo à <strong>Itália e a Medjugorje</strong> — 13 dias, 10 santuários, do túmulo do Padre Pio à colina das aparições em Medjugorje.',
        'Estamos escrevendo porque as vagas estão saindo mais rápido do que esperávamos.',
      ];
  const closing = isEn
    ? 'Take a look at the full programme, day by day, with no commitment. If it speaks to your heart, the place is secured on the same page.'
    : 'Veja o programa completo, dia a dia, sem compromisso nenhum. Se falar ao seu coração, a vaga é garantida na mesma página.';
  return `${intro.map((paragraph) => Text(paragraph)).join('')}
    ${italyScarcityBar(locale)}
    ${italyRouteWidget(locale)}
    ${testimonialCard(locale, 1)}
    ${italyIncludedWidget(locale)}
    ${Text(closing)}`;
};

const italyStoryContent = (locale: EmailLocale) => {
  const isEn = locale === 'en';
  const intro = isEn
    ? [
        '{{greeting}},',
        'There is a reason this pilgrimage goes to Italy — and it is not tourism.',
        'When Conchita went to San Giovanni Rotondo, <strong>Padre Pio</strong> had already died. And yet she was given his veil, and the message he had left for her. The story of Garabandal and the story of Italy are tied together — and Medjugorje continues the same call to prayer, fasting and conversion.',
      ]
    : [
        '{{greeting}},',
        'Existe um motivo para esta peregrinação passar pela Itália — e não é turismo.',
        'Quando Conchita foi a San Giovanni Rotondo, o <strong>Padre Pio</strong> já tinha morrido. Ainda assim, entregaram a ela o véu dele e a mensagem que ele havia deixado. A história de Garabandal e a história da Itália estão amarradas — e Medjugorje continua o mesmo chamado à oração, ao jejum e à conversão.',
      ];
  const highlights = isEn
    ? benefitChecklist('Four moments people never forget', [
        '<strong>San Giovanni Rotondo</strong> — Mass at the tomb of Padre Pio',
        '<strong>Lanciano</strong> — the oldest Eucharistic miracle in the Church, still visible today',
        '<strong>Assisi</strong> — the tombs of Saint Francis and Saint Clare',
        '<strong>Medjugorje</strong> — Apparition Hill and the evening prayer programme',
      ])
    : benefitChecklist('Quatro momentos que ninguém esquece', [
        '<strong>San Giovanni Rotondo</strong> — Missa junto ao túmulo do Padre Pio',
        '<strong>Lanciano</strong> — o milagre eucarístico mais antigo da Igreja, visível até hoje',
        '<strong>Assis</strong> — os túmulos de São Francisco e de Santa Clara',
        '<strong>Medjugorje</strong> — a Colina das Aparições e o programa de oração da noite',
      ]);
  const closing = isEn
    ? 'This is what we mean when we say this is not a trip. You come back different.'
    : 'É isso que queremos dizer quando falamos que não é uma viagem. Você volta diferente.';
  return `${intro.map((paragraph) => Text(paragraph)).join('')}
    ${emailFeatureBlock({
      image: '{{pilgrimage_image_url}}',
      meta: isEn ? 'Italy and Medjugorje · April 2027' : 'Itália e Medjugorje · Abril de 2027',
      title: isEn ? 'Where Garabandal and Padre Pio meet' : 'Onde Garabandal e o Padre Pio se encontram',
      desc: isEn
        ? 'Thirteen days walking through the places that shaped this message — accompanied by our team, in a spirit of prayer and fellowship.'
        : 'Treze dias percorrendo os lugares que formaram esta mensagem — acompanhado pela nossa equipe, com espírito de oração e comunhão.',
    })}
    ${highlights}
    ${testimonialCard(locale, 3)}
    ${italyScarcityBar(locale)}
    ${Text(closing)}`;
};

const italyValueContent = (locale: EmailLocale, payload: MarketingTemplatePayload) => {
  const isEn = locale === 'en';
  const intro = isEn
    ? [
        '{{greeting}},',
        'The question we get most is always the same: <em>"how much is it, really?"</em>',
        'So here is everything, with nothing hidden.',
      ]
    : [
        '{{greeting}},',
        'A pergunta que mais recebemos é sempre a mesma: <em>"quanto custa, de verdade?"</em>',
        'Então aqui está tudo, sem letras miúdas.',
      ];
  const steps = isEn
    ? emailSteps('How registration works', [
        'Open the pilgrimage page and choose your room.',
        'Complete the registration form and confirm your details.',
        `Settle the amount in up to ${ITALY_CAMPAIGN.installments} interest-free instalments, until April 2027.`,
      ])
    : emailSteps('Como funciona a inscrição', [
        'Abra a página da peregrinação e escolha o seu quarto.',
        'Preencha a inscrição e confirme os seus dados.',
        `Pague em até ${ITALY_CAMPAIGN.installments}x sem juros, até abril de 2027.`,
      ]);
  const mission = isEn
    ? emailNotePanel(
        'Your place also builds something',
        'Part of what this pilgrimage raises goes to the Apostolate\'s mission house project in Garabandal. You travel — and you leave something standing behind you.',
      )
    : emailNotePanel(
        'A sua vaga também constrói algo',
        'Parte do que esta peregrinação arrecada vai para o projeto da casa de missão do Apostolado em Garabandal. Você viaja — e deixa algo de pé atrás de si.',
      );
  return `${intro.map((paragraph) => Text(paragraph)).join('')}
    ${italyPriceWidget(locale, payload)}
    ${italyIncludedWidget(locale)}
    ${italyFlightNote(locale)}
    ${steps}
    ${mission}
    ${italyTalkToUs(locale)}`;
};

const italyLastCallContent = (locale: EmailLocale, payload: MarketingTemplatePayload) => {
  const isEn = locale === 'en';
  const intro = isEn
    ? [
        '{{greeting}},',
        'This is the last email we will send you about <strong>Italy and Medjugorje 2027</strong>. If the timing is not right, we leave it here with respect — and you stay in our prayers either way.',
        'But if this has been on your mind these past weeks, please read this one short thing:',
      ]
    : [
        '{{greeting}},',
        'Este é o último email que enviamos sobre a <strong>Itália e Medjugorje 2027</strong>. Se o momento não for o certo, ficamos por aqui com respeito — e você continua na nossa oração de qualquer forma.',
        'Mas se isso ficou na sua cabeça nas últimas semanas, leia só isto:',
      ];
  const closing = isEn
    ? 'Most people who go tell us the same sentence afterwards: <em>"I almost didn\'t come."</em> If your heart is saying yes, this is the week to answer it.'
    : 'Quase todo mundo que vai nos diz a mesma frase depois: <em>"eu quase não vim."</em> Se o seu coração está dizendo sim, esta é a semana de responder.';
  const localLand = italyLocalPrice(ITALY_CAMPAIGN.landPriceEur, payload);
  return `${intro.map((paragraph) => Text(paragraph)).join('')}
    ${italyScarcityBar(locale)}
    ${italyDeadlineWidget(locale)}
    ${emailFeatureBlock({
      image: '{{pilgrimage_image_url}}',
      meta: isEn ? `Departure ${ITALY_CAMPAIGN.dates.en}` : `Partida ${ITALY_CAMPAIGN.dates.pt}`,
      title: isEn ? 'Rome · Assisi · Padre Pio · Medjugorje' : 'Roma · Assis · Padre Pio · Medjugorje',
      desc: isEn
        ? `13 days, 10 shrines, ${ITALY_CAMPAIGN.price.en}${localLand ? ` (≈ ${localLand})` : ''} for the land package with hotel, meals and travel included — payable in up to ${ITALY_CAMPAIGN.installments} interest-free instalments.`
        : `13 dias, 10 santuários, ${ITALY_CAMPAIGN.price.pt}${localLand ? ` (≈ ${localLand})` : ''} no terrestre com hotel, alimentação e transporte incluídos — em até ${ITALY_CAMPAIGN.installments}x sem juros.`,
    })}
    ${testimonialCard(locale, 2)}
    ${italyTalkToUs(locale)}
    ${Text(closing)}`;
};

const waitlistContent = (locale: EmailLocale, variant: 'welcome' | 'open_spot' | 'more_spots') => {
  const isEn = locale === 'en';
  if (variant === 'more_spots') {
    return isEn
      ? `${Text('{{greeting}},')}${Text('We have important news for you. Demand for <strong>{{pilgrimage_name}}</strong> has been so great that the places sold out — but precisely because of that demand, the Apostolate is studying the <strong>possibility of releasing a few more places</strong>.')}
        ${emailFeatureBlock({ image: '{{pilgrimage_image_url}}', title: 'Only a limited number of people can be chosen', desc: 'Imagine arriving in the mountains of Garabandal, praying with the group, living the Holy Mass and placing your intentions in the hands of Our Lady. We cannot promise a place to everyone — but those on the waiting list who show their interest now have the greatest chance of being considered.' })}
        ${emailNotePanel('Why act now', 'This is not a generic email. You are on the waiting list for this pilgrimage, so you have priority to be considered if more places open. The people who reply first and talk to us are the first to enter the selection.')}
        ${emailSteps('What to do now — it takes 1 minute', ['Message us on WhatsApp right now and say you want to be considered to go.', 'Tell us how many people you would like to go with (alone, as a couple, or as a family).', 'Keep an eye on our messages: if a place opens, we contact people in this order.'])}
        ${testimonialCard(locale, 2)}
        ${Text('If you feel this call, do not leave it for later. An opportunity like this is a grace — and graces, once they pass, do not always return. We are waiting for you.')}`
      : `${Text('{{greeting}},')}${Text('Temos uma novidade importante para você. A procura pela <strong>{{pilgrimage_name}}</strong> foi tão grande que as vagas esgotaram — mas, justamente por causa dessa procura, o Apostolado está avaliando a <strong>possibilidade de disponibilizar mais alguns lugares</strong>.')}
        ${emailFeatureBlock({ image: '{{pilgrimage_image_url}}', title: 'Só um número limitado de pessoas poderá ser escolhido', desc: 'Imagine chegar às montanhas de Garabandal, rezar com o grupo, viver a Santa Missa e colocar as suas intenções nas mãos de Nossa Senhora. Não podemos prometer vaga a todos — mas quem está na lista de espera e mostra interesse agora tem a maior possibilidade de ser considerado.' })}
        ${emailNotePanel('Por que agir agora', 'Este não é um email genérico. Você está na lista de espera desta peregrinação e, por isso, tem prioridade para ser considerado se abrirem mais lugares. As pessoas que respondem primeiro e falam conosco são as primeiras a entrar na seleção.')}
        ${emailSteps('O que fazer agora — leva 1 minuto', ['Fale conosco no WhatsApp agora e diga que quer ser considerado(a) para ir.', 'Diga com quantas pessoas gostaria de ir (sozinho(a), casal ou família).', 'Fique atento(a) às nossas mensagens: se abrir um lugar, avisamos nesta ordem.'])}
        ${testimonialCard(locale, 2)}
        ${Text('Se você sente este chamado, não deixe para depois. Uma oportunidade destas é uma graça — e as graças, quando passam, nem sempre voltam. Estamos à sua espera.')}`;
  }
  if (variant === 'open_spot') {
    return isEn
      ? `${Text('{{greeting}},')}${Text('Right now, {{vacancies_phrase}} on the pilgrimage <strong>{{pilgrimage_name}}</strong>. You are receiving this because you were on the waiting list, and this message is only sent when the system detects real availability.')}
        ${emailFeatureBlock({ image: '{{pilgrimage_image_url}}', meta: '{{pilgrimage_vacancies}} places left', title: 'This may be the moment you were waiting for', desc: 'Imagine arriving in the mountains, praying with the group, walking the paths of Garabandal and giving God a few days that are truly set apart. If this pilgrimage is calling you, do not leave the decision for later: with so few places, they can disappear quickly.' })}
        ${emailNotePanel('Why act now', 'This is not a general newsletter. It is a direct availability alert for the pilgrimage you showed interest in — {{vacancies_phrase}}. Opening the page now is the safest way to secure yours.')}
        ${emailSteps('Your next three steps', ['Open the pilgrimage page and check the programme, dates and practical details.', 'If the date fits, confirm your registration while there is still availability.', 'If you need help, message us on WhatsApp before the opportunity closes.'])}
        ${testimonialCard(locale, 3)}
        ${Text('If this is not the right moment, no problem. But if your heart moved when you saw this message, it may be worth taking the next step today.')}`
      : `${Text('{{greeting}},')}${Text('Neste momento {{vacancies_phrase}} na peregrinação <strong>{{pilgrimage_name}}</strong>. Você está recebendo este aviso porque entrou na lista de espera, e esta mensagem só é enviada quando há disponibilidade real.')}
        ${emailFeatureBlock({ image: '{{pilgrimage_image_url}}', meta: '{{pilgrimage_vacancies}} vagas restantes', title: 'Talvez este seja o sinal que você esperava', desc: 'Imagine chegar às montanhas, rezar com o grupo, caminhar pelos lugares de Garabandal e entregar a Deus alguns dias verdadeiramente separados para a fé. Se essa peregrinação tocou seu coração, não deixe para depois: com tão poucas vagas, elas desaparecem rápido.' })}
        ${emailNotePanel('Por que agir agora', 'Este não é um email genérico. É um aviso direto de disponibilidade para a peregrinação pela qual você demonstrou interesse — {{vacancies_phrase}}. Abrir a página agora é a forma mais segura de garantir a sua.')}
        ${emailSteps('O que fazer agora', ['Abra a página da peregrinação e veja programa, datas e detalhes práticos.', 'Se a data fizer sentido para você, confirme a inscrição enquanto ainda há vagas.', 'Se precisar de ajuda, fale conosco pelo WhatsApp antes que a oportunidade feche.'])}
        ${testimonialCard(locale, 3)}
        ${Text('Se este não for o momento certo, tudo bem. Mas se seu coração se moveu ao ler este aviso, talvez valha a pena dar o passo hoje.')}`;
  }

  return isEn
    ? `${Text('{{greeting}},')}${Text('Your interest has been registered. We will only contact you about this path again when there is something relevant: a new date, a real opening, or information that helps you decide.')}
      ${emailNotePanel('No false urgency', 'Being on the waiting list does not mean you will receive pressure emails. It means we keep your interest organised and contact you when there is something useful.')}
      ${emailFeatureBlock({ image: BENEFIT_IMG.archive, title: 'You can still view open pilgrimages', desc: 'If another date or group works better for you, the pilgrimage page shows what is currently available.' })}
      ${Text(supportSentence(locale))}`
    : `${Text('{{greeting}},')}${Text('Seu interesse ficou registrado. Só voltaremos a entrar em contato com você sobre este caminho quando houver algo relevante: uma nova data, uma vaga real, ou informação que ajude você a decidir.')}
      ${emailNotePanel('Sem falsa urgência', 'Estar em lista de espera não significa receber pressão. Significa que guardamos seu interesse de forma organizada e só avisamos quando há algo útil.')}
      ${emailFeatureBlock({ image: BENEFIT_IMG.archive, title: 'Veja peregrinações abertas', desc: 'Se outra data ou outro grupo fizer mais sentido para você, a página de peregrinações mostra o que está disponível neste momento.' })}
      ${Text(supportSentence(locale))}`;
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
  const isShortDeadline =
    payload.stage === 'upcoming_3d' ||
    payload.stage === 'upcoming_1d' ||
    payload.stage === 'overdue_2d' ||
    payload.stage === 'overdue_5d';

  const subtitleMap: Record<PilgrimagePaymentReminderInput['stage'], string> = isEn
    ? {
        upcoming_3d: '3 days left to pay the registration deposit',
        upcoming_1d: '1 day left to pay the registration deposit',
        upcoming_7d: '7 days until the due date',
        upcoming_2d: '2 days until the due date',
        due_today: 'Payment is due today',
        overdue_2d: 'The registration deposit is overdue',
        overdue_5d: 'The registration deposit is still pending',
        overdue_3d: 'The payment is overdue',
        overdue_10d: 'This amount remains pending',
      }
    : {
        upcoming_3d: 'Faltam 3 dias para pagar o sinal de inscrição',
        upcoming_1d: 'Falta 1 dia para pagar o sinal de inscrição',
        upcoming_7d: 'Faltam 7 dias para o vencimento',
        upcoming_2d: 'Faltam 2 dias para o vencimento',
        due_today: 'O pagamento vence hoje',
        overdue_2d: 'O sinal de inscrição está em atraso',
        overdue_5d: 'O sinal de inscrição continua por regularizar',
        overdue_3d: 'O pagamento está em atraso',
        overdue_10d: 'Continua pendente regularizar este valor',
      };

  const introMap: Record<PilgrimagePaymentReminderInput['stage'], string> = isEn
    ? {
        upcoming_3d:
          'The registration deposit has a 5-day deadline after booking. 3 days remain until the due date.',
        upcoming_1d:
          'The deadline for the registration deposit ends tomorrow. If you have not yet regularised it, we recommend completing it today.',
        upcoming_7d:
          'We are sending an early reminder so you can organise the payment without last-minute pressure.',
        upcoming_2d:
          'The due date is very close. If you have not yet regularised, this is a good moment to complete the payment.',
        due_today:
          'Just a reminder that this payment is due today and remains pending.',
        overdue_2d:
          'The 5-day deadline for the registration deposit has passed. If you have already made the transfer, you can upload the receipt in your booking.',
        overdue_5d:
          'The registration deposit remains pending after the initial deadline. Please regularise this amount so your spot is not compromised.',
        overdue_3d:
          'We have noticed that this amount has not yet been recorded. If you have already paid, you can access your booking and upload the receipt.',
        overdue_10d:
          'This amount remains open. Please regularise it as soon as possible to keep your booking in good standing.',
      }
    : {
        upcoming_3d:
          'O sinal de inscrição tem prazo de 5 dias após a reserva. Faltam 3 dias para o vencimento.',
        upcoming_1d:
          'O prazo do sinal de inscrição termina amanhã. Se ainda não regularizou, recomendamos concluir hoje.',
        upcoming_7d:
          'Queremos lembrar com antecedência para que consiga organizar o pagamento sem pressão de última hora.',
        upcoming_2d:
          'O vencimento está muito próximo. Se ainda não regularizou, este é um bom momento para concluir o pagamento.',
        due_today:
          'Passamos só para recordar que este pagamento vence hoje e continua pendente.',
        overdue_2d:
          'O prazo de 5 dias para pagamento do sinal já passou. Se já efetuou a transferência, pode enviar o comprovativo na sua inscrição.',
        overdue_5d:
          'O sinal de inscrição continua pendente após o prazo inicial. Pedimos, por favor, que regularize este valor para não comprometer a sua vaga.',
        overdue_3d:
          'Verificámos que este valor ainda não foi registrado. Se já efetuou o pagamento, pode entrar na sua inscrição e enviar o comprovativo.',
        overdue_10d:
          'Este valor continua em aberto. Pedimos, por favor, que regularize a situação assim que possível para manter a sua inscrição sem pendências.',
      };

  const overdueStages: PilgrimagePaymentReminderInput['stage'][] = [
    'overdue_2d',
    'overdue_5d',
    'overdue_3d',
    'overdue_10d',
  ];
  const effectiveIsOverdue = overdueStages.includes(payload.stage);
  const heading = effectiveIsOverdue
    ? isEn ? 'Outstanding Payment' : 'Pagamento em Falta'
    : isEn ? 'Payment Reminder' : 'Lembrete de Pagamento';

  const greetingName = payload.recipientName
    || (isEn ? 'pilgrim' : 'peregrino(a)');

  return {
    subject: effectiveIsOverdue
      ? isEn
        ? `Pilgrimage payment pending: ${payload.pilgrimageName}`
        : `Pagamento pendente da peregrinação: ${payload.pilgrimageName}`
      : isEn
        ? `Pilgrimage payment reminder: ${payload.pilgrimageName}`
        : `Lembrete de pagamento da peregrinação: ${payload.pilgrimageName}`,
    html: Layout({
      title: heading,
      locale,
      children: `
                ${Header({
        title: heading,
        subtitle: payload.pilgrimageName,
      })}
                ${Section({
        children: `
                        ${Text(`${isEn ? 'Hello' : 'Olá'} ${greetingName},`)}
                        ${Text(introMap[payload.stage])}
                        ${Card({
          children: `
                                ${InfoRow({ label: isEn ? 'Concerning' : 'Referente a', value: payload.obligationLabel })}
                                ${InfoRow({ label: isEn ? 'Due date' : 'Vencimento', value: formatDate(payload.dueDate, locale) })}
                                ${InfoRow({ label: isEn ? 'Amount for this stage' : 'Valor desta fase', value: formatCurrency(payload.amountDue, 'EUR', locale) })}
                                ${InfoRow({ label: isEn ? 'Total still outstanding' : 'Total ainda em falta', value: formatCurrency(payload.totalRemaining, 'EUR', locale), isLast: true })}
                            `,
        })}
                        ${NotePanel(
                          effectiveIsOverdue ? `<span style="color:${COLORS.error};">${subtitleMap[payload.stage]}</span>` : subtitleMap[payload.stage],
                          isEn
                            ? 'You can access your booking to pay now, or upload the receipt if you have already made the transfer.'
                            : 'Pode entrar na sua inscrição para pagar agora ou enviar o comprovativo, caso já tenha feito a transferência.',
                        )}
                        ${Button({
                          label: isEn ? 'Pay Now' : 'Pagar Agora',
                          url: payload.autoLoginUrl || payload.bookingUrl,
                        })}
                        ${DirectBookingFallback({
                          primaryUrl: payload.autoLoginUrl || payload.bookingUrl,
                          directUrl: payload.bookingUrl,
                          locale,
                        })}
                        ${Text(
                          isShortDeadline
                            ? isEn
                              ? 'This notice refers to the short deadline of the registration deposit. If you have recently regularised this amount, you may disregard this email.'
                              : 'Este aviso refere-se ao prazo curto do sinal de inscrição. Se já regularizou este valor recentemente, pode desconsiderar este email.'
                            : isEn
                              ? 'If you have recently regularised this amount, you may disregard this notice.'
                              : 'Se já regularizou este valor recentemente, pode desconsiderar este aviso.',
                        )}
                    `,
      })}
            `,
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
  const greetingName = (payload.recipientName || '').trim().split(' ')[0]
    || (isEn ? 'pilgrim' : 'peregrino(a)');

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
      children: `
        ${Header({
          title: heading,
          subtitle: payload.pilgrimageName,
        })}
        ${Section({
          children: `
            ${Text(`${isEn ? 'Hello' : 'Olá'} ${greetingName},`)}
            ${Text(
              isEn
                ? 'As requested, we have updated your registration: instead of paying in full, the amount is now split into monthly instalments.'
                : 'Conforme o seu pedido, atualizamos sua inscrição: em vez do pagamento integral, o valor passa a ser dividido em parcelas mensais.',
            )}
            ${Card({
              children: `
                ${InfoRow({ label: isEn ? 'Pilgrimage' : 'Peregrinação', value: payload.pilgrimageName })}
                ${payload.pilgrimCount ? InfoRow({ label: isEn ? 'Pilgrims' : 'Peregrinos', value: payload.pilgrimCount }) : ''}
                ${InfoRow({ label: isEn ? 'Total amount' : 'Valor total', value: formatCurrency(payload.totalAmount, 'EUR', locale) })}
                ${InfoRow({ label: isEn ? 'Registration deposit' : 'Sinal de inscrição', value: formatCurrency(payload.depositAmount, 'EUR', locale) })}
                ${InfoRow({
                  label: isEn ? 'Split into instalments' : 'Dividido em parcelas',
                  value: isEn
                    ? `${formatCurrency(installmentsTotal, 'EUR', locale)} in ${installments.length}x`
                    : `${formatCurrency(installmentsTotal, 'EUR', locale)} em ${installments.length}x`,
                  isLast: true,
                })}
              `,
            })}
            ${HeadingSmall(isEn ? 'Instalment schedule' : 'Calendário das parcelas')}
            ${Card({
              children: installments
                .map((item, index) =>
                  InfoRow({
                    label: `${index + 1}ª ${isEn ? 'instalment' : 'parcela'} — ${formatDate(item.date, locale)}`,
                    value: formatCurrency(Number(item.amount) || 0, 'EUR', locale),
                    isLast: index === installments.length - 1,
                  }),
                )
                .join(''),
            })}
            ${payload.depositPending
              ? NotePanel(
                  isEn
                    ? `The registration deposit of ${formatCurrency(payload.depositAmount, 'EUR', locale)} is still pending.`
                    : `O sinal de inscrição de ${formatCurrency(payload.depositAmount, 'EUR', locale)} continua pendente.`,
                  isEn
                    ? 'The deposit is what confirms your spot — it is paid separately from the instalments above.'
                    : 'É o sinal que garante sua vaga — ele é pago separadamente das parcelas acima.',
                )
              : ''}
            ${Text(
              isEn
                ? 'Use the button below to open your registration, pay and upload receipts.'
                : 'Use o botão abaixo para abrir sua inscrição, pagar e enviar comprovantes.',
            )}
            ${Button({
              label: isEn ? 'Pay My Registration' : 'Pagar a Minha Inscrição',
              url: payload.autoLoginUrl || payload.bookingUrl,
            })}
            ${DirectBookingFallback({
              primaryUrl: payload.autoLoginUrl || payload.bookingUrl,
              directUrl: payload.bookingUrl,
              locale,
            })}
            ${Note(
              isEn
                ? `We will send a reminder before each due date${firstDueDate ? `, starting on ${formatDate(firstDueDate, locale)}` : ''}. If anything looks wrong, message us on ${contactWa}.`
                : `Enviaremos um lembrete antes de cada vencimento${firstDueDate ? `, a começar em ${formatDate(firstDueDate, locale)}` : ''}. Se algo não estiver certo, fale com a gente pelo ${contactWa}.`,
            )}
          `,
        })}
      `,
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
        ${Header({
          title: isEn ? 'Your early access is open' : 'Seu acesso antecipado está aberto',
          subtitle: isEn ? 'Marian Way · October 2027' : 'Caminho Mariano · Outubro 2027',
        })}
        ${Section({
          children: `
            ${Text(greeting)}
            ${Text(isEn
              ? 'You asked for early access to the <strong>Marian Way 2027</strong> pilgrimage, and it is now open to you. Before it opens to the public, you can see the pilgrimage and register.'
              : 'Você pediu acesso antecipado ao <strong>Caminho Mariano 2027</strong>, e ele já está liberado para você. Antes de abrir ao público, você pode ver a peregrinação e fazer a sua inscrição.')}
            ${Text(isEn
              ? '<strong>Pilgrimage to Garabandal – Marian Way</strong><br>October 11–24, 2027'
              : '<strong>Peregrinação a Garabandal – Caminho Mariano</strong><br>11 a 24 de outubro de 2027')}
            ${Code(code, isEn ? 'Your access code' : 'Seu código de acesso')}
            ${Button({ label: isEn ? 'Access and register' : 'Acessar e me inscrever', url: payload.pilgrimageUrl, size: 'lg' })}
            ${Steps(isEn ? 'How to get in' : 'Como entrar', isEn
              ? ['Open the link above', 'Enter the code', 'Choose your place and start your registration']
              : ['Abra o link acima', 'Digite o código', 'Escolha o seu lugar e comece a inscrição'])}
            ${List(isEn ? 'Why register now' : 'Por que se inscrever agora', isEn
              ? ['Demand is high and spots can fill up quickly.', 'Those who register first are the ones who secure their place.', 'You can pay in instalments, up to August 15, 2027.']
              : ['A procura está alta e as vagas podem esgotar rápido.', 'Quem se inscreve primeiro é quem garante o seu lugar.', 'Dá para parcelar: o plano de prestações vai até 15 de agosto de 2027.'])}
            ${Text(isEn
              ? 'Public opening is on <strong>October 16 at 11:00 UTC</strong>. You get in ahead of everyone else.'
              : 'A abertura ao público é no dia <strong>16 de outubro, às 12h (Portugal) / 8h (Brasília)</strong>. Você entra antes de todo mundo.')}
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
  return {
  subject: `${firstName}, a sua vaga em ${payload.pilgrimageName} ficou por confirmar`,
  html: Layout({
    title: "Inscrição por Concluir",
    preview: "As vagas são limitadas — pode retomar onde ficou com um clique.",
    children: `
            ${Header({ title: "Sua inscrição ficou quase pronta", subtitle: payload.pilgrimageName })}
            ${Section({
      children: `
                    ${Text(`Olá ${firstName},`)}
                    ${Text(`Você iniciou a inscrição para <strong>${payload.pilgrimageName}</strong>, mas o processo ficou por concluir. As vagas são limitadas — e a sua pode ainda ser garantida.`)}
                    ${Text(`Pode retomar exatamente onde ficou com um clique. Se encontrou alguma dificuldade, fale com a gente pelo ${contactWa} ou por ${contactMail} e ajudamos.`)}
                    ${Button({ label: "Retomar e Confirmar a Minha Vaga", url: payload.recoveryLink })}
                `,
    })}
`,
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
    children: Header({ title: isEn ? "Your pilgrimage brochure" : "O roteiro da peregrinação", subtitle: payload.pilgrimageName }) + Section({
      children: `
                ${Text(isEn ? `Hello ${firstName},` : `Olá ${firstName},`)}
                ${Text(isEn
        ? `Here is the brochure you requested for <strong>${payload.pilgrimageName}</strong>. Take your time reviewing the programme, dates and what is included.`
        : `Segue o roteiro que pediu para <strong>${payload.pilgrimageName}</strong>. Leia com calma — o programa, as datas e o que está incluído.`
      )}
                ${Text(isEn
        ? `If you have any questions or feel ready to take the next step, message us on ${contactWa} or email ${contactMail}. We are here.`
        : `Se tiver dúvidas ou sentir que está pronto para dar o próximo passo, fale com a gente pelo ${contactWa} ou por ${contactMail}. Estamos aqui.`
      )}
                ${Button({ label: isEn ? "Open and Download PDF" : "Abrir e Descarregar PDF", url: payload.pdfUrl })}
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
        ${Header({
          title: isEn ? 'Your registration link' : 'O seu link de inscrição',
          subtitle: payload.pilgrimageName || (isEn ? 'Pilgrimage registration' : 'Inscrição de peregrinação'),
        })}
        ${Section({
          children: `
            ${Text(
              hasAutoLogin
                ? isEn
                  ? 'Use the button below to sign in automatically and open your registration.'
                  : 'Use o botão abaixo para iniciar sessão automaticamente e abrir a sua inscrição.'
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
            ${Note(isEn ? 'If you did not request this access, you can ignore this email.' : 'Se não solicitou este acesso, pode ignorar este email.')}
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
    useHeroImage: true,
    ctaSize: 'lg',
    contentHtml: () => `
      ${Text('{{greeting}},')}
      ${Text('Em outubro de 2027, convidamos a percorrer connosco o <strong>Caminho Mariano</strong>: uma peregrinação por lugares de oração e de encontro, com partida de Lisboa e passagem por Fátima, Garabandal, Lourdes e outros santuários europeus.')}
      ${NotePanel('14 dias para caminhar com Maria', 'Acompanhamento espiritual, momentos de oração e um itinerário que atravessa Portugal, Espanha e França.')}
      ${Text('Na página oficial encontra o programa, as condições e todos os passos para a inscrição. Veja com calma se este é o momento certo para si.')}
    `,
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
    useHeroImage: true,
    ctaSize: 'lg',
    contentHtml: () => `
      ${Text('{{greeting}},')}
      ${Text('O Caminho Mariano 2027 reúne lugares que tantos peregrinos desejam conhecer e rezar. O percurso começa em Portugal e segue por Espanha e França, sempre com o acompanhamento espiritual previsto no programa.')}
      ${TitledList([
        { title: 'Fátima e Garabandal', body: 'Do acolhimento em Fátima ao silêncio da aldeia de Garabandal.' },
        { title: 'Lourdes e La Salette', body: 'Duas etapas centrais do itinerário mariano em França.' },
        { title: 'Até Lisieux e Paris', body: 'O caminho prossegue por outros lugares de fé antes do regresso.' },
      ])}
      ${Text('Descubra as datas de cada etapa, o que está incluído e as informações práticas no programa oficial.')}
    `,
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
    useHeroImage: true,
    ctaSize: 'lg',
    contentHtml: () => `
      ${Text('{{greeting}},')}
      ${Text('Se está a considerar o Caminho Mariano 2027, este é um bom momento para consultar o programa completo e esclarecer as questões práticas antes de se inscrever.')}
      ${List('À sua disposição', ['Datas: <strong>11 a 24 de outubro de 2027</strong>', 'Percurso e acompanhamento espiritual', 'Condições, preços e inscrição na página oficial'])}
      ${Text('Se houver alguma dúvida que a página não esclareça, escreva-nos para <a href="mailto:geral@apostoladodegarabandal.com" style="${LINK_STYLE}">geral@apostoladodegarabandal.com</a>. Teremos todo o gosto em ajudar a perceber se esta peregrinação corresponde ao que procura.')}
      ${Text('Quando decidir, pode seguir os passos de inscrição diretamente na página.')}
    `,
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
    contentHtml: (locale) => brochureFollowupContent(locale),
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
    contentHtml: (locale) => pilgrimageTestimonyContent(locale),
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
    contentHtml: (locale) => pilgrimageFaqContent(locale),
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
    useHeroImage: true,
    contentHtml: (locale) => italyLaunchContent(locale),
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
    useHeroImage: true,
    contentHtml: (locale) => italyStoryContent(locale),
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
    useHeroImage: true,
    contentHtml: (locale, payload) => italyValueContent(locale, payload),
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
    useHeroImage: true,
    ctaSize: 'lg',
    contentHtml: (locale, payload) => italyMoreSpotsContent(locale, payload),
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
    previewText: 'O grupo está completo. Em breve partilharemos informação sobre uma nova peregrinação.',
    ctaLabel: 'Ver peregrinações e novidades',
    ctaUrl: (payload) => marketingUrl('/peregrinacoes', payload),
    title: 'Itália e Medjugorje estão esgotadas',
    subtitle: 'Abril de 2027 · grupo completo',
    requiredVariables: ['name'],
    useHeroImage: true,
    contentHtml: (locale) => italySoldOutContent(locale),
    paragraphs: [
      '{{greeting}},',
      'A peregrinação a <strong>Itália e Medjugorje 2027 está esgotada.</strong> Em breve partilharemos informação sobre uma nova peregrinação.',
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
    useHeroImage: true,
    contentHtml: (locale, payload) => italyLastCallContent(locale, payload),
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
    contentHtml: (locale, payload) => pilgrimageRecoveryContent(locale, 'start', payload.registrationStep),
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
    contentHtml: (locale) => pilgrimageRecoveryContent(locale, 'faq'),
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
    contentHtml: (locale) => pilgrimageRecoveryContent(locale, 'final'),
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
    title: 'Está na lista — avisamos quando houver vagas',
    subtitle: 'Apostolado de Garabandal',
    requiredVariables: ['name'],
    contentHtml: (locale) => waitlistContent(locale, 'welcome'),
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
    contentHtml: (locale) => waitlistContent(locale, 'open_spot'),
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
    contentHtml: (locale) => waitlistContent(locale, 'more_spots'),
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
    contentHtml: (locale) => paymentSupportContent(locale),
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
