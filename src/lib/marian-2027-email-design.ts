import { emailPhoto } from './email/photos';
import { EMAIL_FONT_STACK, EMAIL_THEME as T } from './email/theme';
import { Button, CONTACT_EMAIL_ADDRESS, Header, Layout, LINK_STYLE, Section, Steps, Text, Ticket, escapeHtml } from './email/ui';

type MarianStep = 'marian_2027_invitation' | 'marian_2027_journey' | 'marian_2027_practical';

type EditorialEmailInput = {
  step: MarianStep;
  locale: 'pt' | 'en';
  subject: string;
  preview: string;
  name?: string | null;
  image: string;
  pilgrimageUrl: string;
  unsubscribeUrl?: string | null;
};

type Edition = {
  title: string;
  subtitle: string;
  cta: string;
  /** Texto antes e depois do botão. `name` já vem escapado e pode ser vazio. */
  before: (greeting: string, name: string) => string;
  after: string;
};

const FONT = `font-family:${EMAIL_FONT_STACK};`;
const TABLE = 'role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"';
const mailLink = `<a href="mailto:${CONTACT_EMAIL_ADDRESS}" style="${LINK_STYLE}">${CONTACT_EMAIL_ADDRESS}</a>`;

/** Três números grandes, lado a lado: o tamanho do caminho num relance. */
const Figures = (items: { value: string; label: string }[]) => `
<table ${TABLE} style="margin:28px 0;"><tr>${items.map((item) => `
  <td width="33%" valign="top" style="width:33%;padding:0 8px 0 0;">
    <p class="ink" style="margin:0;${FONT}font-size:46px;line-height:50px;font-weight:600;letter-spacing:-1.8px;color:${T.ink};">${item.value}</p>
    <p style="margin:4px 0 0;${FONT}font-size:15px;line-height:21px;color:${T.muted};">${item.label}</p>
  </td>`).join('')}</tr></table>`;

// O percurso publicado na página da peregrinação, dia a dia.
const STOPS: { days: string; place: Record<'pt' | 'en', string>; note: Record<'pt' | 'en', string> }[] = [
  { days: '1', place: { pt: 'Lisboa e Santarém', en: 'Lisbon and Santarém' }, note: { pt: 'Igreja do Santíssimo Milagre', en: 'Church of the Most Holy Miracle' } },
  { days: '2–3', place: { pt: 'Fátima', en: 'Fátima' }, note: { pt: 'Santuário de Fátima', en: 'Shrine of Fátima' } },
  { days: '4', place: { pt: 'Ávila', en: 'Ávila' }, note: { pt: 'Muralhas e Catedral', en: 'City walls and Cathedral' } },
  { days: '5–6', place: { pt: 'Garabandal', en: 'Garabandal' }, note: { pt: 'A aldeia e os Pinheiros', en: 'The village and the Pines' } },
  { days: '6', place: { pt: 'Loiola', en: 'Loyola' }, note: { pt: 'Santuário de Santo Inácio', en: 'Shrine of Saint Ignatius' } },
  { days: '7', place: { pt: 'Lourdes', en: 'Lourdes' }, note: { pt: 'Gruta das Aparições', en: 'Grotto of the Apparitions' } },
  { days: '8–9', place: { pt: 'La Salette', en: 'La Salette' }, note: { pt: 'Santuário de La Salette', en: 'Shrine of La Salette' } },
  { days: '10', place: { pt: 'Paray-le-Monial', en: 'Paray-le-Monial' }, note: { pt: 'Basílica do Sagrado Coração', en: 'Basilica of the Sacred Heart' } },
  { days: '11', place: { pt: 'Nevers', en: 'Nevers' }, note: { pt: 'Santa Bernadette', en: 'Saint Bernadette' } },
  { days: '12', place: { pt: 'Mont-Saint-Michel', en: 'Mont-Saint-Michel' }, note: { pt: 'Abadia de São Miguel', en: 'Abbey of Saint Michael' } },
  { days: '13', place: { pt: 'Lisieux', en: 'Lisieux' }, note: { pt: 'Basílica de Santa Teresinha', en: 'Basilica of Saint Thérèse' } },
  { days: '14', place: { pt: 'Paris', en: 'Paris' }, note: { pt: 'Catedral de Notre-Dame', en: 'Notre-Dame Cathedral' } },
];

/** O itinerário numa linha do tempo; Garabandal, o centro do caminho, fica a azul. */
const Itinerary = (locale: 'pt' | 'en') => `
<table ${TABLE} style="margin:12px 0 28px;">${STOPS.map((stop, i) => {
  const line = i === 0 ? '' : `border-top:1px solid ${T.line};`;
  const color = stop.place.pt === 'Garabandal' ? T.brand700 : T.ink;
  const day = locale === 'en' ? (stop.days.includes('–') ? 'Days' : 'Day') : (stop.days.includes('–') ? 'Dias' : 'Dia');
  return `<tr>
    <td width="84" valign="top" style="width:84px;padding:12px 12px 12px 0;${line}${FONT}font-size:15px;line-height:24px;color:${T.muted};">${day} ${stop.days}</td>
    <td valign="top" style="padding:12px 0;${line}${FONT}font-size:15px;line-height:22px;color:${T.muted};"><span style="font-size:17px;line-height:24px;font-weight:600;letter-spacing:-0.2px;color:${color};">${stop.place[locale]}</span><br>${stop.note[locale]}</td>
  </tr>`;
}).join('')}</table>`;

const EDITIONS: Record<MarianStep, Edition> = {
  marian_2027_invitation: {
    title: 'Há viagens que se tornam caminho.',
    subtitle: 'Caminho Mariano · 11 a 24 de outubro de 2027',
    cta: 'Conhecer a peregrinação',
    before: (greeting) => `
      ${Text(`${greeting},`)}
      ${Text('Em outubro de 2027, convidamos você a percorrer conosco o Caminho Mariano: da procissão das velas em Fátima ao silêncio de Garabandal, da gruta de Lourdes a Paris.')}
      ${Figures([{ value: '14', label: 'dias de oração e encontro' }, { value: '13', label: 'lugares de fé e de história' }, { value: '3', label: 'países da Europa' }])}`,
    after: Text('Conheça o programa com calma e descubra se este caminho é para você.'),
  },
  marian_2027_journey: {
    title: 'Cada lugar tem uma história.',
    subtitle: '11 a 24 de outubro de 2027',
    cta: 'Explorar o itinerário',
    before: (greeting) => `
      ${Text(`${greeting},`)}
      ${Text('Este é o Caminho Mariano, dia a dia. Uma viagem para parar, escutar e rezar, com acompanhamento espiritual.')}
      ${Itinerary('pt')}`,
    after: Text('Na página da peregrinação você vê o que acontece em cada dia e o que está incluído.'),
  },
  marian_2027_practical: {
    title: 'Prepare seu caminho.',
    subtitle: 'Tudo para decidir com tranquilidade',
    cta: 'Ver programa e condições',
    before: (greeting, name) => `
      ${Text(`${greeting},`)}
      ${Text('Se você está pensando no Caminho Mariano 2027, guarde o essencial:')}
      ${Ticket({
        title: 'Caminho Mariano 2027',
        route: ['Fátima', 'Garabandal', 'Lourdes', 'La&nbsp;Salette', 'Lisieux', 'Paris'],
        facts: [
          ...(name ? [{ label: 'Nome', value: name }] : []),
          { label: 'Datas', value: '11 a 24 de outubro de 2027' },
          { label: 'Começa em', value: 'Lisboa' },
          { label: 'Termina em', value: 'Paris' },
        ],
      })}`,
    after: `
      ${Steps('Antes de se inscrever', ['Veja o programa de cada dia.', 'Leia os preços e as condições.', 'Quando decidir, faça a inscrição na mesma página.'])}
      ${Text(`Ficou com alguma dúvida? Escreva para ${mailLink}. Teremos prazer em ajudar.`)}`,
  },
};

const EDITIONS_EN: Record<MarianStep, Edition> = {
  marian_2027_invitation: {
    title: 'Where the journey becomes prayer.',
    subtitle: 'Marian Way · 11–24 October 2027',
    cta: 'Discover the pilgrimage',
    before: (greeting) => `
      ${Text(`${greeting},`)}
      ${Text('In October 2027, we invite you to join us on the Marian Way: from the candlelight procession in Fátima to the quiet of Garabandal, from the Lourdes grotto to Paris.')}
      ${Figures([{ value: '14', label: 'days of prayer and encounter' }, { value: '13', label: 'places of faith and history' }, { value: '3', label: 'countries in Europe' }])}`,
    after: Text('Take your time with the programme and see whether this journey is right for you.'),
  },
  marian_2027_journey: {
    title: 'Every place has a story.',
    subtitle: '11–24 October 2027',
    cta: 'Explore the itinerary',
    before: (greeting) => `
      ${Text(`${greeting},`)}
      ${Text('This is the Marian Way, day by day. A journey to pause, listen and pray, with spiritual guidance.')}
      ${Itinerary('en')}`,
    after: Text('On the pilgrimage page you can see what happens each day and what is included.'),
  },
  marian_2027_practical: {
    title: 'Prepare for the journey.',
    subtitle: 'Everything you need to decide with confidence',
    cta: 'View programme and details',
    before: (greeting, name) => `
      ${Text(`${greeting},`)}
      ${Text('If you are considering the Marian Way 2027, keep the essentials at hand:')}
      ${Ticket({
        title: 'Marian Way 2027',
        route: ['Fátima', 'Garabandal', 'Lourdes', 'La&nbsp;Salette', 'Lisieux', 'Paris'],
        facts: [
          ...(name ? [{ label: 'Name', value: name }] : []),
          { label: 'Dates', value: '11–24 October 2027' },
          { label: 'Starts in', value: 'Lisbon' },
          { label: 'Ends in', value: 'Paris' },
        ],
      })}`,
    after: `
      ${Steps('Before you register', ['See the programme for each day.', 'Read the prices and conditions.', 'When you decide, register on the same page.'])}
      ${Text(`Do you have a question? Write to us at ${mailLink}. We will be glad to help.`)}`,
  },
};

// A legenda acompanha a fotografia que de facto vai no email (o envio pode trocar a imagem).
const STEP_PHOTOS = ['fatima-velas', 'aldeia-nevoeiro', 'lourdes-gruta'] as const;
const photoAlt = (src: string, locale: 'pt' | 'en') =>
  STEP_PHOTOS.map((name) => emailPhoto(name, locale)).find((item) => item.src === src)?.alt || '';

export function renderMarian2027EditorialEmail(input: EditorialEmailInput): string {
  const isEn = input.locale === 'en';
  const edition = (isEn ? EDITIONS_EN : EDITIONS)[input.step];
  const firstName = input.name?.trim().split(/\s+/)[0];
  const greeting = firstName ? `${isEn ? 'Hello' : 'Olá'} ${escapeHtml(firstName)}` : (isEn ? 'Hello' : 'Olá');

  return Layout({
    title: escapeHtml(input.subject),
    preview: escapeHtml(input.preview),
    locale: input.locale,
    unsubscribeUrl: input.unsubscribeUrl ? escapeHtml(input.unsubscribeUrl) : null,
    children: `${Header({ title: escapeHtml(edition.title), subtitle: escapeHtml(edition.subtitle), image: escapeHtml(input.image), imageAlt: photoAlt(input.image, input.locale) })}
      ${Section({ children: `${edition.before(greeting, escapeHtml(input.name?.trim() || ''))}
        ${Button({ label: edition.cta, url: escapeHtml(input.pilgrimageUrl), newTab: true })}
        ${edition.after}` })}`,
  });
}
