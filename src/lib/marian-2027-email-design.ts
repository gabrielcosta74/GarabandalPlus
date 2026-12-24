import { Button, Header, Layout, LINK_STYLE, List, NotePanel, Section, Text, TitledList, escapeHtml } from './email/ui';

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

const detailRow = (title: string, body: string) => ({ title, body });

type Edition = { title: string; subtitle: string; cta: string; body: (greeting: string) => string };

const EDITIONS: Record<MarianStep, Edition> = {
  marian_2027_invitation: {
    title: 'Há viagens que se tornam caminho.',
    subtitle: 'Caminho Mariano · 11 a 24 de outubro de 2027',
    cta: 'Conhecer a peregrinação',
    body: (greeting) => `
      ${Text(`${greeting},`)}
      ${Text('Em outubro de 2027, convidamos você a percorrer conosco o Caminho Mariano: catorze dias de oração, encontro e descoberta, com início em Portugal e passagem por lugares marcantes da fé mariana em Espanha e França.')}
      ${NotePanel('De Fátima a Garabandal. De Lourdes a Paris.', 'Portugal, Espanha e França, com acompanhamento espiritual e tempo para viver cada lugar.')}
      ${Text('O programa oficial reúne as etapas, as condições e todos os passos para a inscrição. Conheça e descubra se este caminho é para você.')}`,
  },
  marian_2027_journey: {
    title: 'Cada lugar tem uma história.',
    subtitle: '11 a 24 de outubro de 2027 · Um percurso com sentido',
    cta: 'Explorar o itinerário',
    body: (greeting) => `
      ${Text(`${greeting},`)}
      ${Text('O Caminho Mariano liga lugares que convidam a parar, escutar e rezar. Ao longo de catorze dias, seguimos por três países com o acompanhamento espiritual previsto no programa.')}
      ${TitledList([
        detailRow('Fátima e Garabandal', 'Da oração em Fátima ao silêncio da aldeia de Garabandal.'),
        detailRow('Lourdes e La Salette', 'Duas etapas marianas no coração do percurso por França.'),
        detailRow('Lisieux e Paris', 'Outros lugares de fé antes do regresso a casa.'),
      ])}
      ${Text('Na página da peregrinação você pode percorrer o programa dia a dia e consultar o que está incluído.')}`,
  },
  marian_2027_practical: {
    title: 'Prepare seu caminho.',
    subtitle: '11 a 24 de outubro de 2027 · Decidir com tranquilidade',
    cta: 'Ver programa e condições',
    body: (greeting) => `
      ${Text(`${greeting},`)}
      ${Text('Se você está considerando o Caminho Mariano 2027, reunimos em um só lugar as informações de que precisa para decidir com tranquilidade.')}
      ${List('No programa oficial', ['11 a 24 de outubro de 2027', 'Itinerário e acompanhamento espiritual', 'Condições, preços e inscrição'])}
      ${Text(`Se surgir alguma dúvida, escreva para <a href="mailto:geral@apostoladodegarabandal.com" style="${LINK_STYLE}">geral@apostoladodegarabandal.com</a>. Teremos prazer em ajudar.`)}
      ${Text('Quando decidir, você pode seguir os passos de inscrição diretamente na página.')}`,
  },
};

const EDITIONS_EN: Record<MarianStep, Edition> = {
  marian_2027_invitation: {
    title: 'Where the journey becomes prayer.',
    subtitle: 'Marian Way · 11–24 October 2027',
    cta: 'Discover the pilgrimage',
    body: (greeting) => `
      ${Text(`${greeting},`)}
      ${Text('In October 2027, we invite you to join us on the Marian Way: fourteen days of prayer, reflection and discovery, beginning in Portugal and continuing through Marian pilgrimage sites in Spain and France.')}
      ${NotePanel('From Fátima to Garabandal. From Lourdes to Paris.', 'Portugal, Spain and France, with spiritual guidance and time to experience each place.')}
      ${Text('The official programme has the full route, conditions and registration details. Take a look and see whether this journey is right for you.')}`,
  },
  marian_2027_journey: {
    title: 'Every place has a story.',
    subtitle: '11–24 October 2027 · A journey with purpose',
    cta: 'Explore the itinerary',
    body: (greeting) => `
      ${Text(`${greeting},`)}
      ${Text('The Marian Way connects places that invite us to pause, listen and pray. Over fourteen days, we travel through three countries with spiritual guidance throughout, as described in the programme.')}
      ${TitledList([
        detailRow('Fátima and Garabandal', 'From prayer in Fátima to the quiet of Garabandal village.'),
        detailRow('Lourdes and La Salette', 'Two Marian stops at the heart of our journey through France.'),
        detailRow('Lisieux and Paris', 'More places of faith before the journey home.'),
      ])}
      ${Text('On the pilgrimage page, you can explore the day-by-day programme and see what is included.')}`,
  },
  marian_2027_practical: {
    title: 'Prepare for the journey.',
    subtitle: '11–24 October 2027 · Decide with confidence',
    cta: 'View programme and details',
    body: (greeting) => `
      ${Text(`${greeting},`)}
      ${Text('If you are considering the Marian Way 2027, you can find the dates, route and registration details together in one place.')}
      ${List('In the official programme', ['11–24 October 2027', 'Itinerary and spiritual guidance', 'Conditions, prices and registration'])}
      ${Text(`If you have a question, write to us at <a href="mailto:geral@apostoladodegarabandal.com" style="${LINK_STYLE}">geral@apostoladodegarabandal.com</a>. We will be glad to help.`)}
      ${Text('When you are ready, you can follow the registration steps directly on the pilgrimage page.')}`,
  },
};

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
    children: `${Header({ title: escapeHtml(edition.title), subtitle: escapeHtml(edition.subtitle), image: escapeHtml(input.image) })}
      ${Section({ children: `${edition.body(greeting)}
        ${Button({ label: edition.cta, url: escapeHtml(input.pilgrimageUrl), newTab: true })}` })}`,
  });
}
