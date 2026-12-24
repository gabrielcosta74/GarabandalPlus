/** Família: newsletter, história e oração. */
import { Button, Feature, HeadingSmall, LINK_STYLE, Photo, PhotoPair, Text, TitledList, contactMail, contactWa, escapeHtml } from './ui';
import { EMAIL_FONT_STACK, EMAIL_THEME as T } from './theme';
import { emailPhoto, type EmailPhotoName } from './photos';
import { APP_URL, ASSETS_URL } from '../config';
import { appShortLink } from '../app-links';
import type { EmailLocale, MarketingTemplateKey, MarketingTemplateArticle, MarketingTemplateDefinition, MarketingTemplateLocalizedContent, MarketingTemplatePayload } from './types';
import { marketingUrl } from './helpers';

/* ----------------------------- Peças da família ---------------------------- */

const FONT = `font-family:${EMAIL_FONT_STACK};`;
const table = 'role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"';

/** Faixa do email com a margem lateral comum. */
const Band = (children: string, top = 0) =>
  `<table ${table}><tr><td class="px" style="padding:${top}px 32px 0;${FONT}font-size:16px;line-height:26px;color:${T.inkSoft};">${children}</td></tr></table>`;

const Title = (text: string) =>
  `<h1 class="h1 ink" style="margin:0;${FONT}font-size:36px;line-height:43px;font-weight:600;letter-spacing:-1px;color:${T.ink};">${text}</h1>`;

/** Texto de leitura: maior e mais aberto do que o texto comum. */
const Reading = (text: string) => Text(text, 'font-size:18px;line-height:30px;margin-bottom:20px;');

/** Fotografia ou pintura com legenda (o crédito da obra) por baixo. */
const Plate = (name: EmailPhotoName, locale: EmailLocale) => {
  const { src, alt } = emailPhoto(name, locale);
  return `${Photo(src, alt)}<p style="margin:10px 0 0;${FONT}font-size:14px;line-height:21px;color:${T.muted};">${alt}</p>`;
};

const Panel = (inner: string) => `
<table ${table} style="margin:28px 0;border-collapse:separate;"><tr><td bgcolor="${T.paper}" style="background:${T.paper};border-radius:16px;padding:22px;">${inner}</td></tr></table>`;

const PanelTitle = (text: string) =>
  `<p class="ink" style="margin:0;${FONT}font-size:20px;line-height:27px;font-weight:600;letter-spacing:-0.35px;color:${T.ink};">${text}</p>`;

const firstName = (payload: MarketingTemplatePayload) => escapeHtml((payload.name || '').trim().split(/\s+/)[0] || '');

const greeting = (locale: EmailLocale, payload: MarketingTemplatePayload) =>
  `${locale === 'en' ? 'Hello' : 'Olá'}${firstName(payload) ? ` ${firstName(payload)}` : ''},`;

/** O link curto da app: no telemóvel abre a loja certa; no computador, a página da app com o QR. */
const appUrl = (payload: MarketingTemplatePayload, source: string) => appShortLink(payload.language === 'en' ? 'en' : 'pt', source);

/** A app em uma linha: ícone, nome e o que se faz lá, e como entrar pela primeira vez. */
const AppRow = (locale: EmailLocale, body: string) => `
<table ${table} style="margin:28px 0 0;"><tr>
  <td width="80" valign="top" style="width:80px;padding:2px 0 0;"><img src="${ASSETS_URL}/images/app-icon-512.png" width="64" height="64" alt="" style="display:block;width:64px;height:64px;border-radius:15px;"></td>
  <td valign="top">
    <p class="ink" style="margin:0;${FONT}font-size:18px;line-height:25px;font-weight:600;letter-spacing:-0.3px;color:${T.ink};">${locale === 'en' ? 'In the Garabandal+ app' : 'No app Garabandal+'}</p>
    <p style="margin:4px 0 0;${FONT}font-size:16px;line-height:26px;color:${T.inkSoft};">${body}</p>
  </td>
</tr></table>`;

const AppHint = (locale: EmailLocale) =>
  `<p style="margin:0;${FONT}font-size:14px;line-height:22px;color:${T.muted};">${locale === 'en'
    ? 'Do not have the app yet? The button takes you to the App Store or Google Play. Sign in with the same email you use as a member.'
    : 'Ainda não tem o app? O botão leva você à App Store ou ao Google Play. Entre com o mesmo email que usa como membro.'}</p>`;

/* -------------------------------- Newsletter ------------------------------- */

/** Dados do artigo prontos para HTML. As imagens da Webnode vão desaparecer: não se usam. */
const cleanArticle = (article: MarketingTemplateArticle) => ({
  title: escapeHtml(article.title),
  url: escapeHtml(article.url),
  excerpt: escapeHtml(article.excerpt || ''),
  tag: escapeHtml(article.tag || ''),
  image: article.imageUrl && !article.imageUrl.includes('clvaw-cdnwnd.com') ? escapeHtml(article.imageUrl) : null,
});

const readLabel = (locale: EmailLocale) => (locale === 'en' ? 'Read the article' : 'Ler o artigo');

// Cartão de artigo no desenho comum (quando o texto do email é escrito no admin) — sempre conteúdo real publicado no site.
export const NewsletterArticleCard = (article: MarketingTemplateArticle, locale: EmailLocale) => {
  const a = cleanArticle(article);
  return Feature({
    image: a.image,
    url: a.url,
    title: a.title,
    meta: a.tag,
    desc: `${a.excerpt ? `${a.excerpt}<br>` : ''}<a href="${a.url}" style="${LINK_STYLE}">${readLabel(locale)}</a>`,
  });
};

/** O artigo de abertura: imagem a toda a largura e título de capa. */
const LeadArticle = (article: MarketingTemplateArticle, locale: EmailLocale) => {
  const a = cleanArticle(article);
  return `
<table ${table}>
  ${a.image ? `<tr><td style="padding:0 0 22px;"><a href="${a.url}" style="text-decoration:none;"><img src="${a.image}" width="536" alt="" class="nl-lead" style="display:block;width:100%;max-width:536px;height:auto;border:0;border-radius:16px;"></a></td></tr>` : ''}
  <tr><td${a.image ? '' : ` style="border-top:1px solid ${T.line};padding:26px 0 0;"`}>
    ${a.tag ? `<p style="margin:0 0 6px;${FONT}font-size:15px;line-height:22px;color:${T.muted};">${a.tag}</p>` : ''}
    <h2 class="ink" style="margin:0;${FONT}font-size:28px;line-height:35px;font-weight:600;letter-spacing:-0.7px;color:${T.ink};"><a href="${a.url}" style="color:${T.ink};text-decoration:none;">${a.title}</a></h2>
    ${a.excerpt ? `<p style="margin:12px 0 0;${FONT}font-size:18px;line-height:29px;color:${T.inkSoft};">${a.excerpt}</p>` : ''}
    <p style="margin:14px 0 0;${FONT}font-size:16px;line-height:24px;"><a href="${a.url}" style="${LINK_STYLE}">${readLabel(locale)}</a></p>
  </td></tr>
</table>`;
};

/** Os restantes: miniatura à esquerda, texto à direita, uma linha fina entre eles. */
const ArticleRow = (article: MarketingTemplateArticle, locale: EmailLocale, first: boolean) => {
  const a = cleanArticle(article);
  const cell = `padding:22px 0;${first ? '' : `border-top:1px solid ${T.line};`}`;
  return `
<table ${table}><tr>
  ${a.image ? `<td width="152" valign="top" class="nl-cell" style="width:152px;${cell}"><a href="${a.url}" style="text-decoration:none;"><img src="${a.image}" width="132" alt="" class="nl-thumb" style="display:block;width:132px;height:auto;border:0;border-radius:12px;"></a></td>` : ''}
  <td valign="top" style="${cell}">
    ${a.tag ? `<p style="margin:0 0 2px;${FONT}font-size:14px;line-height:20px;color:${T.muted};">${a.tag}</p>` : ''}
    <p class="ink" style="margin:0;${FONT}font-size:18px;line-height:25px;font-weight:600;letter-spacing:-0.3px;color:${T.ink};"><a href="${a.url}" style="color:${T.ink};text-decoration:none;">${a.title}</a></p>
    ${a.excerpt ? `<p style="margin:6px 0 0;${FONT}font-size:15px;line-height:23px;color:${T.muted};">${a.excerpt}</p>` : ''}
    <p style="margin:8px 0 0;${FONT}font-size:15px;line-height:22px;"><a href="${a.url}" style="${LINK_STYLE}">${readLabel(locale)}</a></p>
  </td>
</tr></table>`;
};

// As capas dos artigos têm proporções diferentes. Onde o cliente aceita <style> no corpo
// (Apple Mail, iPhone) a principal fica a 3:2 e as miniaturas quadradas, sem cortar rostos; nos outros mantêm a altura natural.
const NEWSLETTER_STYLE = `<!--[if !mso]><!--><style>
  .nl-lead { aspect-ratio:3/2; object-fit:cover; object-position:50% 15%; }
  .nl-thumb { aspect-ratio:1/1; object-fit:cover; object-position:50% 15%; }
  @media only screen and (max-width:620px) {
    .nl-cell { width:112px !important; }
    .nl-thumb { width:96px !important; }
  }
</style><!--<![endif]-->`;

type CustomHtml = NonNullable<MarketingTemplateDefinition['customHtml']>;

const newsletterHtml: CustomHtml = ({ locale, payload, title, ctaLabel, ctaUrl }) => {
  const isEn = locale === 'en';
  const [lead, ...others] = payload.articles || [];
  // A abertura escrita para a edição (`intro`) chega em bodyOverride.
  const intro = payload.bodyOverride
    ? payload.bodyOverride.split('\n').filter(Boolean).map((p) => Text(p)).join('')
    : `${Text(greeting(locale, payload))}${Text(newsletterIntro(isEn ? 'en' : 'pt', payload.articles?.length || 0))}`;
  return `${NEWSLETTER_STYLE}
    ${lead ? '' : Band(Plate('aldeia-nevoeiro', locale), 28)}
    ${Band(Title(title), lead ? 40 : 32)}
    ${Band(intro, 18)}
    ${lead ? Band(LeadArticle(lead, locale), 16) : ''}
    ${others.length ? Band(`${HeadingSmall(isEn ? 'Also this month' : 'Também neste mês')}${others.map((a, i) => ArticleRow(a, locale, i === 0)).join('')}`, 16) : ''}
    ${Band(Button({ label: ctaLabel, url: ctaUrl }), lead ? 6 : 0)}`;
};

/* --------------------------------- Textos ---------------------------------- */
/* Os mesmos textos servem o desenho próprio e o desenho comum (`paragraphs`). */

const NEWSLETTER_INTRO = {
  pt: 'Escolhemos estas leituras do nosso site para você ler com calma, rezar e, se quiser, compartilhar com quem ama.',
  en: 'We chose these readings from our website for you to read calmly, pray with and, if you wish, share with those you love.',
};

/** Com um só artigo, ou nenhum, o texto não pode falar de «estas leituras». */
const newsletterIntro = (locale: 'pt' | 'en', count: number) => {
  if (count > 1) return NEWSLETTER_INTRO[locale];
  if (count === 1) return locale === 'en'
    ? 'We chose this reading from our website for you to read calmly, pray with and, if you wish, share with those you love.'
    : 'Escolhemos esta leitura do nosso site para você ler com calma, rezar e, se quiser, compartilhar com quem ama.';
  return locale === 'en'
    ? 'On our website you will find articles, testimonies and news of the mission, to read calmly and pray with.'
    : 'No nosso site você encontra artigos, testemunhos e notícias da missão, para ler com calma e rezar.';
};

const STORY = {
  pt: [
    'Você entrou na lista de espera porque, de alguma forma, Garabandal já tocou o seu coração. Enquanto aguardamos uma vaga, este tempo pode ser de preparação, oração e descoberta.',
    'Garabandal não é apenas um lugar no mapa. É uma mensagem simples e exigente: conversão, oração, Eucaristia e confiança em Nossa Senhora.',
    'Muitos peregrinos chegam antes pelo desejo, pela leitura, por uma pergunta interior. Só depois vem o caminho até a aldeia.',
    `Conheça a história com calma e reze por este possível chamado. Se quiser conversar, fale conosco pelo ${contactWa} ou por ${contactMail}.`,
  ],
  en: [
    'You joined the waiting list because, in some way, Garabandal has already touched your heart. While we wait for a place to open, this can be a time of preparation, prayer and discovery.',
    'Garabandal is not only a place on the map. It is a simple and demanding message: conversion, prayer, the Eucharist and trust in Our Lady.',
    'Many pilgrims first arrive through a desire, a book, a question within. Only later comes the road to the village.',
    `Read the story calmly and pray about this possible call. If you would like to talk, message us on ${contactWa} or email ${contactMail}.`,
  ],
};

// Datas e factos tal como estão no site (cronologia da história).
const STORY_DATES = {
  pt: [
    { title: '18 de junho de 1961', body: 'São Miguel Arcanjo aparece pela primeira vez às quatro meninas: Conchita, Mari Loli, Jacinta e Mari Cruz.' },
    { title: '2 de julho de 1961', body: 'Nossa Senhora do Carmo aparece às meninas.' },
    { title: '18 de outubro de 1961', body: 'A primeira mensagem pública.' },
    { title: '18 de junho de 1965', body: 'A segunda mensagem pública.' },
    { title: '13 de novembro de 1965', body: 'A última aparição, nos Pinheiros.' },
  ],
  en: [
    { title: '18 June 1961', body: 'Saint Michael the Archangel appears for the first time to the four girls: Conchita, Mari Loli, Jacinta and Mari Cruz.' },
    { title: '2 July 1961', body: 'Our Lady of Mount Carmel appears to the girls.' },
    { title: '18 October 1961', body: 'The first public message.' },
    { title: '18 June 1965', body: 'The second public message.' },
    { title: '13 November 1965', body: 'The last apparition, at the Pines.' },
  ],
};

const LEARN = {
  pt: [
    'A mensagem de Garabandal é profunda e ainda pouco conhecida. No app Garabandal+, você pode conhecê-la melhor, um pouco de cada vez, direto do celular.',
    'Que cada passo aproxime você mais do coração da mensagem e de Nossa Senhora.',
  ],
  en: [
    'The message of Garabandal is profound and still little known. In the Garabandal+ app you can come to know it better, a little at a time, right on your phone.',
    'May each step bring you closer to the heart of the message and to Our Lady.',
  ],
};

const LEARN_ITEMS = {
  pt: [
    { title: 'Sobre Garabandal', body: 'A história, as mensagens e os avisos.' },
    { title: 'Documentos e testemunhos', body: 'Para ler com calma e guardar os que quiser reler.' },
    { title: 'Áudios e fotografias', body: 'A história de Garabandal para ouvir, e fotografias inéditas.' },
  ],
  en: [
    { title: 'About Garabandal', body: 'The history, the messages and the warnings.' },
    { title: 'Documents and testimonies', body: 'To read calmly, and save the ones you want to return to.' },
    { title: 'Audio and photographs', body: 'The story of Garabandal to listen to, and unpublished photographs.' },
  ],
};

const INTENTIONS = {
  pt: [
    'Todos carregamos intenções no coração. Hoje, reserve um momento de silêncio e entregue as suas a Nossa Senhora.',
    'Escreva a sua intenção e peça oração à comunidade. Se preferir, publique sem o seu nome. Você vê quantas pessoas rezaram e também pode rezar pelos outros.',
  ],
  en: [
    'We all carry intentions in our hearts. Today, set aside a quiet moment and entrust yours to Our Lady.',
    'Write your intention and ask the community to pray. If you prefer, post it without your name. You can see how many people have prayed, and pray for others too.',
  ],
};

const NOVENA = {
  pt: [
    'Uma novena são nove dias de oração perseverante: um caminho simples para confiar as suas intenções a Nossa Senhora.',
    'Escolha a sua novena e reze um dia de cada vez, com a oração sempre no celular. Se quiser, convide a família e os amigos para rezar com você.',
  ],
  en: [
    'A novena is nine days of persevering prayer: a simple way to entrust your intentions to Our Lady.',
    'Choose your novena and pray one day at a time, with the prayer always on your phone. If you wish, invite family and friends to pray with you.',
  ],
};

/* --------------------------- História e formação --------------------------- */

/** Um artigo: fotografia da época, leitura calma, as datas e a aldeia. */
const storyHtml: CustomHtml = ({ locale, payload, title, ctaLabel, ctaUrl }) => {
  const l = locale === 'en' ? 'en' : 'pt';
  const [opening, message, road, invitation] = STORY[l];
  return `
    ${Band(Plate('meninas', locale), 28)}
    ${Band(Title(title.replace('aproxime-se', '<span style="white-space:nowrap;">aproxime-se</span>')), 30)}
    ${Band([greeting(locale, payload), opening, message].map(Reading).join(''), 22)}
    ${Band(`${HeadingSmall(l === 'en' ? 'The story in five dates' : 'A história em cinco datas')}${TitledList(STORY_DATES[l])}`)}
    ${Band(Plate('aldeia-nevoeiro', locale), 12)}
    ${Band(`${Reading(road)}${Reading(invitation)}${Button({ label: ctaLabel, url: ctaUrl })}`, 28)}`;
};

/** Um convite a estudar: ontem e hoje lado a lado, e o que há para conhecer. */
const learnHtml: CustomHtml = ({ locale, payload, title, ctaLabel, ctaUrl }) => {
  const l = locale === 'en' ? 'en' : 'pt';
  const [opening, closing] = LEARN[l];
  const girls = emailPhoto('meninas', locale);
  const village = emailPhoto('aldeia-verao', locale);
  const name = firstName(payload);
  const question = l === 'en' ? 'Where would you like to begin?' : 'Por onde você quer começar?';
  const heading = name ? `${name}, ${question[0].toLowerCase()}${question.slice(1)}` : question;
  return `
    ${Band(Title(title), 40)}
    ${Band(`${Text(greeting(locale, payload))}${Text(opening)}`, 18)}
    ${Band(PhotoPair(
      { ...girls, caption: l === 'en' ? 'The girls, in the 1960s' : 'As meninas, nos anos 60' },
      { ...village, caption: l === 'en' ? 'The village of Garabandal' : 'A aldeia de Garabandal' },
    ))}
    ${Band(`${HeadingSmall(heading)}${TitledList(LEARN_ITEMS[l])}${Text(closing)}${Button({ label: ctaLabel, url: ctaUrl })}${AppHint(locale)}`)}`;
};

/* ---------------------------------- Oração --------------------------------- */

/** Um momento de oração: a pintura primeiro, e uma folha com o nome da pessoa. */
const intentionsHtml: CustomHtml = ({ locale, payload, title, ctaLabel, ctaUrl }) => {
  const l = locale === 'en' ? 'en' : 'pt';
  const [opening, community] = INTENTIONS[l];
  const name = firstName(payload);
  const lines = l === 'en' ? ['For those I love', 'For a grace', 'For a healing'] : ['Por quem eu amo', 'Por uma graça', 'Por uma cura'];
  const sheetTitle = l === 'en'
    ? (name ? `${name}’s intentions` : 'My intentions')
    : (name ? `As intenções de ${name}` : 'As minhas intenções');
  return `
    ${Band(Plate('rosario-murillo', locale), 28)}
    ${Band(Title(title), 30)}
    ${Band(`${Text(greeting(locale, payload))}${Text(opening)}
      ${Panel(`${PanelTitle(sheetTitle)}<table ${table}>${lines.map((line) => `<tr><td style="padding:20px 0 10px;border-bottom:1px solid #cbd3e1;${FONT}font-size:16px;line-height:24px;color:${T.muted};">${line}</td></tr>`).join('')}</table>`)}
      ${AppRow(locale, community)}${Button({ label: ctaLabel, url: ctaUrl })}${AppHint(locale)}`, 18)}`;
};

/** Os nove dias à vista, com o nome da pessoa. */
const NineDays = (locale: EmailLocale, name: string) => {
  const isEn = locale === 'en';
  const title = isEn
    ? (name ? `${name}’s nine days` : 'Your nine days')
    : (name ? `Os nove dias de ${name}` : 'Os seus nove dias');
  const day = (n: number) => `
    <td width="11%" align="left" style="width:11%;padding:18px 0 0;"><table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;"><tr>
      <td width="28" height="28" align="center" valign="middle" bgcolor="${n === 1 ? T.brand : T.white}" style="width:28px;height:28px;border-radius:15px;border:1px solid ${n === 1 ? T.brand : '#cbd3e1'};background:${n === 1 ? T.brand : T.white};${FONT}font-size:14px;line-height:28px;font-weight:600;color:${n === 1 ? T.white : T.muted};text-align:center;">${n}</td>
    </tr></table></td>`;
  return Panel(`${PanelTitle(title)}
    <table ${table}><tr>${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(day).join('')}</tr></table>
    <p style="margin:16px 0 0;${FONT}font-size:15px;line-height:24px;color:${T.muted};">${isEn
      ? 'Day 1 begins whenever you wish. The app keeps the day you are on.'
      : 'O dia 1 começa quando você quiser. O app guarda o dia em que você está.'}</p>`);
};

const novenaHtml: CustomHtml = ({ locale, payload, title, ctaLabel, ctaUrl }) => {
  const [opening, inApp] = NOVENA[locale === 'en' ? 'en' : 'pt'];
  return `
    ${Band(Title(title), 40)}
    ${Band(Plate('novenas-restout', locale), 26)}
    ${Band(`${Text(greeting(locale, payload))}${Text(opening)}
      ${NineDays(locale, firstName(payload))}
      ${AppRow(locale, inApp)}${Button({ label: ctaLabel, url: ctaUrl })}${AppHint(locale)}`, 26)}`;
};

/* -------------------------------- Templates -------------------------------- */

export const editorialTemplates = {
  waitlist_garabandal_story: {
    key: 'waitlist_garabandal_story',
    name: 'Lista de espera — conhecer Garabandal',
    category: 'Vida Espiritual',
    goal: 'Nutrir a lista de espera com valor espiritual antes de qualquer pedido comercial.',
    defaultSubject: '{{first_name}}, enquanto a sua vaga não abre, conheça melhor Garabandal',
    previewText: 'Uma breve história para viver este tempo de espera com mais sentido.',
    ctaLabel: 'Conhecer a História de Garabandal',
    ctaUrl: (payload) => marketingUrl('/historia', payload),
    title: 'Enquanto espera, aproxime-se da mensagem',
    subtitle: 'Garabandal começa no coração',
    requiredVariables: ['name'],
    paragraphs: ['{{greeting}},', ...STORY.pt],
    customHtml: storyHtml,
  },
  member_pray_intentions: {
    key: 'member_pray_intentions',
    name: 'Entregar intenções',
    category: 'Vida Espiritual',
    goal: 'Convidar o membro a pedir oração e a rezar pelos outros no app.',
    defaultSubject: 'Entregue suas intenções a Nossa Senhora',
    previewText: 'Peça oração à comunidade no app Garabandal+ e reze pelos outros.',
    ctaLabel: 'Pedir Oração no App',
    ctaUrl: (payload) => appUrl(payload, 'intentions_email'),
    title: 'Suas intenções nas mãos de Nossa Senhora',
    subtitle: 'Um momento de oração',
    requiredVariables: ['name'],
    paragraphs: ['{{greeting}},', ...INTENTIONS.pt],
    customHtml: intentionsHtml,
  },
  member_novena_invite: {
    key: 'member_novena_invite',
    name: 'Convite a novena',
    category: 'Vida Espiritual',
    goal: 'Convidar o membro a começar uma novena no app.',
    defaultSubject: '{{first_name}}, reze uma novena pelas suas intenções',
    previewText: 'Nove dias de oração no app Garabandal+, para confiar suas intenções a Nossa Senhora.',
    ctaLabel: 'Começar no App',
    ctaUrl: (payload) => appUrl(payload, 'novena_email'),
    title: 'Nove dias de oração perseverante',
    subtitle: 'Comece uma novena',
    requiredVariables: ['name'],
    paragraphs: ['{{greeting}},', ...NOVENA.pt],
    customHtml: novenaHtml,
  },
  newsletter_monthly: {
    key: 'newsletter_monthly',
    name: 'Newsletter mensal de artigos',
    category: 'Vida Espiritual',
    goal: 'Dar conteúdo real do site à lista da newsletter — artigos, testemunhos e vida da missão, sem pedido comercial como foco.',
    defaultSubject: '{{first_name}}, as leituras deste mês do Apostolado',
    previewText: 'Artigos, testemunhos e a vida da missão de Garabandal — para ler com calma.',
    ctaLabel: 'Visitar o Site do Apostolado',
    ctaUrl: (payload) => `${APP_URL}${payload.language === 'en' ? '/en' : ''}`,
    title: 'As leituras deste mês',
    subtitle: 'Apostolado de Garabandal',
    requiredVariables: ['name', 'articles'],
    paragraphs: ['{{greeting}},', NEWSLETTER_INTRO.pt],
    customHtml: newsletterHtml,
  },
  member_learn_garabandal: {
    key: 'member_learn_garabandal',
    name: 'Conhecer Garabandal',
    category: 'Vida Espiritual',
    goal: 'Convidar o membro a aprofundar a mensagem no app.',
    defaultSubject: 'Venha conhecer Garabandal mais de perto',
    previewText: 'A história, os documentos e os testemunhos, no app Garabandal+.',
    ctaLabel: 'Abrir o App Garabandal+',
    ctaUrl: (payload) => appUrl(payload, 'learn_email'),
    title: 'A mensagem de Garabandal, mais perto de você',
    subtitle: 'Aprofunde sua fé',
    requiredVariables: ['name'],
    paragraphs: ['{{greeting}},', ...LEARN.pt],
    customHtml: learnHtml,
  },
} satisfies Partial<Record<MarketingTemplateKey, MarketingTemplateDefinition>>;

export const editorialTemplatesEn = {
  waitlist_garabandal_story: {
    goal: 'Nurture waiting-list contacts with spiritual value before any commercial ask.',
    defaultSubject: '{{first_name}}, while your place has not opened yet, discover Garabandal more deeply',
    previewText: 'A short reflection to live this waiting time with more meaning.',
    ctaLabel: 'Discover the History of Garabandal',
    title: 'While you wait, draw closer to the message',
    subtitle: 'Garabandal begins in the heart',
    paragraphs: ['{{greeting}},', ...STORY.en],
  },
  member_pray_intentions: {
    goal: 'Invite the member to pray and offer their intentions.',
    defaultSubject: 'Offer your intentions to Our Lady',
    previewText: 'Ask the community for prayer in the Garabandal+ app, and pray for others.',
    ctaLabel: 'Ask for Prayer in the App',
    title: 'Your intentions in the hands of Our Lady',
    subtitle: 'A moment of prayer',
    paragraphs: ['{{greeting}},', ...INTENTIONS.en],
  },
  member_novena_invite: {
    goal: 'Invite the member to begin a novena.',
    defaultSubject: '{{first_name}}, pray a novena for your intentions',
    previewText: 'Nine days of prayer in the Garabandal+ app, to entrust your intentions to Our Lady.',
    ctaLabel: 'Begin in the App',
    title: 'Nine days of persevering prayer',
    subtitle: 'Begin a novena',
    paragraphs: ['{{greeting}},', ...NOVENA.en],
  },
  member_learn_garabandal: {
    goal: 'Invite the member to go deeper and, if they wish, to share.',
    defaultSubject: 'Come to know Garabandal more closely',
    previewText: 'The history, documents and testimonies, in the Garabandal+ app.',
    ctaLabel: 'Open the Garabandal+ App',
    title: 'The message of Garabandal, closer to you',
    subtitle: 'Deepen your faith',
    paragraphs: ['{{greeting}},', ...LEARN.en],
  },
  newsletter_monthly: {
    goal: 'Give real site content to the newsletter list — articles, testimonies and the life of the mission.',
    defaultSubject: '{{first_name}}, this month\'s readings from the Apostolate',
    previewText: 'Articles, testimonies and the life of the Garabandal mission — to read calmly.',
    ctaLabel: 'Visit the Apostolate Website',
    title: 'This month\'s readings',
    subtitle: 'Apostolate of Garabandal',
    paragraphs: ['{{greeting}},', NEWSLETTER_INTRO.en],
  },
} satisfies Partial<Record<MarketingTemplateKey, MarketingTemplateLocalizedContent>>;
