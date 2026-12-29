import type { CategoryKey } from '../cms/categories';

/**
 * Escolhas editoriais da parte «Garabandal»: o que se recomenda, por que ordem e
 * com que fotografia. Os artigos são sempre indicados pelo endereço português;
 * EN_SLUGS diz qual é o inglês quando não é igual.
 *
 * Só se recomenda o que está em GROUPS. Assim ficam de fora, sem mais regras, os
 * artigos quase vazios, noutro idioma, as notícias antigas e as polémicas.
 */
export type LibraryLocale = 'pt' | 'en' | 'es';
export type LibraryTheme = Exclude<CategoryKey, 'noticias'>;

export const LIBRARY_PATH: Record<LibraryLocale, string> = { pt: '/garabandal', en: '/en/garabandal', es: '/es/garabandal' };

export const LIBRARY_THEMES: LibraryTheme[] = ['historia', 'mensagens', 'profecias', 'testemunhos', 'ensinamentos'];

export const EN_SLUGS: Record<string, string> = {
  'a-historia-de-garabandal': 'garabandal-history',
  'a-vida-familiar-e-a-importancia-da-obediencia': 'family-life-and-the-importance-of-obedience',
  'as-mensagens': 'the-messages',
  'garabandal-e-a-palavra-de-deus': 'garabandal-and-the-word-of-god',
  'garabandal-e-as-bem-aventurancas': 'garabandal-and-the-beatitudes-of-the-gospel',
  'los-pinos-um-lugar-sagrado': 'the-pines-sacred-ground',
  'o-castigo': 'the-punishment',
  'o-futuro-milagre': 'the-future-miracle',
  'preparar-para-o-aviso': 'the-warning',
  'todos-eles-gritaram-milagre': 'they-all-cried-out-miracle-miracle',
};
const PT_SLUGS = Object.fromEntries(Object.entries(EN_SLUGS).map(([pt, en]) => [en, pt]));

export const localSlug = (slug: string, locale: LibraryLocale) => (locale === 'en' ? EN_SLUGS[slug] ?? slug : slug);
export const canonicalSlug = (slug: string, locale: LibraryLocale) => (locale === 'en' ? PT_SLUGS[slug] ?? slug : slug);

/** Artigos ainda em português dentro da parte inglesa. */
export const NOT_IN_ENGLISH = new Set(['recomendacoes-de-conchita-aos-peregrinos']);

const GOSPEL = 'meditacao-do-evangelho-';
const REFLECTION = '-e-reflexao-sobre-a-mensagem-de-garabandal';

export const GROUPS: { theme: LibraryTheme; title: Record<LibraryLocale, string>; slugs: string[] }[] = [
  { theme: 'historia', title: { pt: 'As videntes', en: 'The seers', es: 'Las videntes' }, slugs: ['conchita-gonzalez', 'as-quatro-videntes', 'as-quatro-videntes-nos-dias-de-hoje', 'a-hora-decisiva-de-conchita', 'cartas-de-conchita', 'a-viagem-de-conchita-a-roma', 'viagem-de-conchita-a-santander', 'as-locucoes-interiores', 'entrevista-a-jacinta-2021'] },
  { theme: 'historia', title: { pt: 'Os dias das aparições', en: 'The days of the apparitions', es: 'Los días de las apariciones' }, slugs: ['a-historia-de-garabandal', 'a-aparicao-do-anjo-s-miguel', 'aparicao-de-n-senhora', 'os-acontecimentos-agosto-de-1961', 'aparicao-do-6-agosto-1962', 'aparicao-8-dezembro-1963', 'a-ultima-aparicao', 'marchas-e-quedas-extaticas', 'os-beijos-de-nossa-senhora'] },
  { theme: 'historia', title: { pt: 'A aldeia e a Igreja', en: 'The village and the Church', es: 'El pueblo y la Iglesia' }, slugs: ['a-aldeia', 'los-pinos-um-lugar-sagrado', 'as-origens', 'a-posicao-da-igreja'] },
  { theme: 'mensagens', title: { pt: 'Ler as mensagens', en: 'Read the messages', es: 'Lee los mensajes' }, slugs: ['as-mensagens', 'a-primeira-mensagem', 'acima-de-tudo-devemos-ser-bons', 'meditacoes-sobre-as-mensagens'] },
  { theme: 'profecias', title: { pt: 'O Aviso', en: 'The Warning', es: 'El Aviso' }, slugs: ['aviso-mundial', 'preparar-para-o-aviso', 'lista-preparar-aviso'] },
  { theme: 'profecias', title: { pt: 'O Grande Milagre', en: 'The Great Miracle', es: 'El Gran Milagro' }, slugs: ['o-futuro-milagre', 'o-milagre-da-hostia', 'todos-eles-gritaram-milagre', 'padre-morelos-e-o-grande-milagre'] },
  { theme: 'profecias', title: { pt: 'O fim dos tempos e o Castigo', en: 'The end times and the Chastisement', es: 'El fin de los tiempos y el Castigo' }, slugs: ['a-profecia-dos-papas-ate-ao-fim-dos-tempos', 'entrevistas-as-videntes-sobre-fim-dos-tempos', 'o-castigo'] },
  { theme: 'testemunhos', title: { pt: 'O Padre Pio e outras figuras', en: 'Padre Pio and others', es: 'El Padre Pío y otras figuras' }, slugs: ['o-padre-pio', 'madre-teresa', 'joey-lomangino', 'as-cartas-do-padre-pio', 'maria-simma-e-garabandal'] },
  { theme: 'testemunhos', title: { pt: 'Testemunhos de sacerdotes', en: 'Testimonies of priests', es: 'Testimonios de sacerdotes' }, slugs: ['os-irmaos-andreu-em-garabandal', 'o-padre-andreu-viu-o-milagre', 'padre-laffineur', 'padre-marichalar', 'garabandal-salvou-minha-vida-sacerdotal'] },
  { theme: 'testemunhos', title: { pt: 'Quem conheceu Garabandal de perto', en: 'Those who knew Garabandal', es: 'Quienes conocieron Garabandal de cerca' }, slugs: ['irma-maria-de-jesus', 'recomendacoes-de-conchita-aos-peregrinos', 'maria-de-las-nieves', 'mercedes-salisachs', 'recordacoes-de-chon-em-garabandal', 'porque-eu-acredito-em-garabandal'] },
  { theme: 'ensinamentos', title: { pt: 'Oração e sacramentos', en: 'Prayer and the sacraments', es: 'Oración y sacramentos' }, slugs: ['a-oracao-do-rosario-foi-realcada-em-garabandal', 'a-eucaristia-e-garabandal', 'o-escapulario-foi-realcado-em-garabandal', 'pecado-penitencia-e-a-paixao-de-jesus', 'garabandal-e-o-purgatorio', 'o-batismo-e-garabandal'] },
  { theme: 'ensinamentos', title: { pt: 'Meditações e ensinamentos', en: 'Meditations and teachings', es: 'Meditaciones y enseñanzas' }, slugs: ['ensinamentos-da-virgem-maria-em-garabandal', 'meditacoes-de-conchita-sobre-os-ensinamentos-de-nossa-senhora', 'a-visao-do-sagrado-coracao-de-jesus', 'uma-predilecao-especial-para-sacerdotes', 'a-vida-familiar-e-a-importancia-da-obediencia', 'garabandal-e-a-palavra-de-deus', 'garabandal-e-as-bem-aventurancas', 'garabandal-e-a-imaculada-conceicao'] },
];

/** Logo a seguir ao destaque, que já é a história das aparições. */
export const START_HERE = ['as-quatro-videntes', 'a-aldeia', 'as-mensagens', 'aviso-mundial', 'o-futuro-milagre', 'a-posicao-da-igreja'];

/** Páginas com mais visitantes em novembro e dezembro de 2026, sem as de «Por onde começar». */
export const MOST_READ = ['conchita-gonzalez', 'as-quatro-videntes-nos-dias-de-hoje', 'a-profecia-dos-papas-ate-ao-fim-dos-tempos', 'a-ultima-aparicao', 'entrevistas-as-videntes-sobre-fim-dos-tempos', 'los-pinos-um-lugar-sagrado'];

/** Na página de início, à vez com os artigos mais recentes. */
export const HOME_READING = ['conchita-gonzalez', 'o-padre-pio', 'as-quatro-videntes', 'a-ultima-aparicao', 'los-pinos-um-lugar-sagrado'];

export const ROWS: { theme: LibraryTheme; title: Record<LibraryLocale, string>; slugs: string[] }[] = [
  { theme: 'historia', title: { pt: 'Os dias das aparições', en: 'The days of the apparitions', es: 'Los días de las apariciones' }, slugs: ['a-aparicao-do-anjo-s-miguel', 'aparicao-de-n-senhora', 'os-acontecimentos-agosto-de-1961', 'aparicao-do-6-agosto-1962', 'aparicao-8-dezembro-1963', 'marchas-e-quedas-extaticas'] },
  { theme: 'profecias', title: { pt: 'O Aviso e o Milagre', en: 'The Warning and the Miracle', es: 'El Aviso y el Milagro' }, slugs: ['o-milagre-da-hostia', 'preparar-para-o-aviso', 'todos-eles-gritaram-milagre', 'lista-preparar-aviso'] },
  { theme: 'testemunhos', title: { pt: 'Testemunhos', en: 'Testimonies', es: 'Testimonios' }, slugs: ['o-padre-pio', 'os-irmaos-andreu-em-garabandal', 'irma-maria-de-jesus', 'padre-laffineur', 'joey-lomangino', 'mercedes-salisachs'] },
  { theme: 'ensinamentos', title: { pt: 'Oração e sacramentos', en: 'Prayer and the sacraments', es: 'Oración y sacramentos' }, slugs: ['a-oracao-do-rosario-foi-realcada-em-garabandal', 'a-eucaristia-e-garabandal', 'pecado-penitencia-e-a-paixao-de-jesus', 'garabandal-e-a-palavra-de-deus', 'garabandal-e-a-imaculada-conceicao'] },
];

/** O que ler depois, quando a ordem importa. Sem entrada aqui, segue-se o grupo. */
export const NEXT: Record<string, string> = {
  'a-historia-de-garabandal': 'as-quatro-videntes',
  'as-quatro-videntes': 'as-mensagens',
  'as-mensagens': 'aviso-mundial',
  'aviso-mundial': 'o-futuro-milagre',
  'preparar-para-o-aviso': 'o-futuro-milagre',
  'o-futuro-milagre': 'a-posicao-da-igreja',
  'a-posicao-da-igreja': 'o-padre-pio',
  'conchita-gonzalez': 'as-quatro-videntes-nos-dias-de-hoje',
  'as-quatro-videntes-nos-dias-de-hoje': 'as-mensagens',
  'o-castigo': 'preparar-para-o-aviso',
  'o-padre-pio': 'as-cartas-do-padre-pio',
  'as-cartas-do-padre-pio': 'joey-lomangino',
  'a-morte-do-papa-bento-xvi-e-o-fim-dos-tempos': 'a-profecia-dos-papas-ate-ao-fim-dos-tempos',
};

/** `focus` é o ponto da fotografia que tem de ficar visível no recorte. */
export type Cover = { src: string; focus: string };
const IMG = '/images/garabandal';

/**
 * Capas que servem para um cartão grande. `true` usa a fotografia do próprio
 * artigo; quem não está aqui mostra o título por cima de uma fotografia da aldeia,
 * porque a imagem do artigo é pequena, tem texto escrito ou não faz sentido cortada.
 */
export const COVERS: Record<string, { src?: string; focus?: string }> = {
  'conchita-gonzalez': { src: `${IMG}/conchita-retrato.webp`, focus: '50% 15%' },
  'as-quatro-videntes': { src: `${IMG}/quatro-videntes.webp`, focus: '55% 50%' },
  'as-quatro-videntes-nos-dias-de-hoje': { src: `${IMG}/videntes-hoje.webp`, focus: '50% 0%' },
  'a-hora-decisiva-de-conchita': { focus: '50% 15%' },
  'cartas-de-conchita': { focus: '50% 10%' },
  'a-viagem-de-conchita-a-roma': { focus: '62% 50%' },
  'viagem-de-conchita-a-santander': { focus: '50% 15%' },
  'as-locucoes-interiores': {},
  'a-historia-de-garabandal': { src: `${IMG}/historia.webp`, focus: '22% 50%' },
  'a-aparicao-do-anjo-s-miguel': { focus: '50% 10%' },
  'aparicao-de-n-senhora': {},
  'os-acontecimentos-agosto-de-1961': {},
  'aparicao-do-6-agosto-1962': {},
  'aparicao-8-dezembro-1963': {},
  'a-ultima-aparicao': {},
  'marchas-e-quedas-extaticas': { focus: '50% 20%' },
  'a-aldeia': {},
  'los-pinos-um-lugar-sagrado': {},
  'as-origens': {},
  'a-posicao-da-igreja': { src: '/images/padrerezar.webp', focus: '50% 40%' },
  'as-mensagens': { src: `${IMG}/mensagens.webp`, focus: '55% 50%' },
  'a-primeira-mensagem': {},
  'acima-de-tudo-devemos-ser-bons': { focus: '40% 50%' },
  'aviso-mundial': { focus: '52% 40%' },
  'o-futuro-milagre': { src: `${IMG}/pinheiros.webp` },
  'o-milagre-da-hostia': {},
  'todos-eles-gritaram-milagre': { src: `${IMG}/capas/gritaram-milagre.webp`, focus: '50% 25%' },
  'entrevistas-as-videntes-sobre-fim-dos-tempos': {},
  'o-padre-pio': { src: `${IMG}/testemunhos.webp`, focus: '50% 20%' },
  'os-irmaos-andreu-em-garabandal': { focus: '12% 50%' },
  'o-padre-andreu-viu-o-milagre': {},
  'padre-laffineur': { focus: '25% 50%' },
  'irma-maria-de-jesus': {},
  'recomendacoes-de-conchita-aos-peregrinos': {},
  'mercedes-salisachs': {},
  'a-oracao-do-rosario-foi-realcada-em-garabandal': { focus: '62% 50%' },
  'a-eucaristia-e-garabandal': {},
  'pecado-penitencia-e-a-paixao-de-jesus': {},
  'o-batismo-e-garabandal': { focus: '48% 50%' },
  'meditacoes-de-conchita-sobre-os-ensinamentos-de-nossa-senhora': { focus: '50% 15%' },
  'a-visao-do-sagrado-coracao-de-jesus': {},
  'garabandal-e-a-palavra-de-deus': {},
  'garabandal-e-as-bem-aventurancas': {},
  'garabandal-e-a-imaculada-conceicao': {},
  [`${GOSPEL}natal-do-senhor${REFLECTION}`]: {},
  [`${GOSPEL}solenidade-da-epifania-do-senhor${REFLECTION}`]: {},
  [`${GOSPEL}2o-domingo-do-advento${REFLECTION}-pe-viana`]: { focus: '60% 50%' },
  [`${GOSPEL}3o-domingo-do-advento${REFLECTION}`]: {},
  [`${GOSPEL}5o-domingo-da-quaresma${REFLECTION}`]: {},
  'o-caminho-da-paixao-garabandal': {},
  'as-cartas-do-padre-pio': { src: `${IMG}/capas/padre-pio-cartas.webp`, focus: '50% 30%' },
  'padre-marichalar': { src: `${IMG}/capas/padre-marichalar.webp`, focus: '50% 10%' },
  'os-beijos-de-nossa-senhora': { src: `${IMG}/capas/beijos.webp`, focus: '46% 50%' },
  'porque-eu-acredito-em-garabandal': { src: `${IMG}/capas/puncernau.webp`, focus: '20% 50%' },
  'recordacoes-de-chon-em-garabandal': { src: `${IMG}/capas/chon.webp`, focus: '50% 50%' },
  'a-vida-familiar-e-a-importancia-da-obediencia': { src: `${IMG}/capas/familia.webp`, focus: '60% 50%' },
  'preparar-para-o-aviso': { src: `${IMG}/capas/aviso-cruz.webp`, focus: '38% 50%' },
  'o-escapulario-foi-realcado-em-garabandal': { src: `${IMG}/capas/escapulario.webp`, focus: '75% 50%' },
  'madre-teresa': { focus: '50% 40%' },
  'meditacoes-sobre-as-mensagens': { focus: '45% 50%' },
  'garabandal-e-o-purgatorio': {},
  'uma-predilecao-especial-para-sacerdotes': { focus: '50% 10%' },
  'ensinamentos-da-virgem-maria-em-garabandal': { focus: '50% 20%' },
  'sagrados-coracoes-de-jesus-e-maria-em-garabandal': { focus: '50% 30%' },
};

/** Fotografias do lugar para os artigos sem capa boa. */
export const PLACE_PHOTOS: Cover[] = [
  { src: '/images/aldeiadacasa.webp', focus: '62% 50%' },
  { src: '/images/peregrinacoes/garabandal-pinheiros-grupo.webp', focus: '50% 0%' },
  { src: '/images/igrejagarabandal.webp', focus: '78% 40%' },
  { src: '/images/email/fotos/aldeia-nevoeiro.jpg', focus: '52% 60%' },
  { src: '/images/pilgrimages/garabandal-aldeia-1672.webp', focus: '50% 50%' },
];

export const THEME_PHOTOS: Record<LibraryTheme, Cover> = {
  historia: { src: `${IMG}/historia.webp`, focus: '50% 30%' },
  mensagens: { src: `${IMG}/mensagens.webp`, focus: '55% 50%' },
  profecias: { src: `${IMG}/pinheiros.webp`, focus: '50% 50%' },
  testemunhos: { src: `${IMG}/testemunhos.webp`, focus: '50% 20%' },
  ensinamentos: { src: `${IMG}/ensinamentos.webp`, focus: '40% 20%' },
};

/** Filas que abrem com uma fotografia a todo o ecrã. São poucas, para continuarem a ser especiais. */
export const ROW_SCENES: Record<string, { cover: Cover; light: string; shade?: 'deep' }> = {
  historia: { cover: { src: '/images/email/fotos/aldeia-nevoeiro.jpg', focus: '50% 88%' }, light: '60% 0%' },
  ensinamentos: { cover: { src: '/images/fundolandingpage.webp', focus: '52% 12%' }, light: '65% 0%', shade: 'deep' },
};

/** Fotografia que abre a página de cada tema. `narrow` nas que são pequenas. */
export const THEME_SCENES: Record<CategoryKey, { cover: Cover; light: string; shade?: 'deep'; narrow?: boolean }> = {
  historia: { cover: { src: `${IMG}/quatro-meninas.webp`, focus: '40% 40%' }, light: '60% 0%' },
  mensagens: { cover: { src: `${IMG}/mensagens.webp`, focus: '55% 35%' }, light: '70% 0%', narrow: true },
  profecias: { cover: { src: '/images/articles/espirito-trigo-garabandal-cover.webp', focus: '60% 20%' }, light: '62% 0%' },
  testemunhos: { cover: { src: `${IMG}/testemunhos.webp`, focus: '50% 12%' }, light: '75% 0%', narrow: true },
  ensinamentos: { cover: { src: '/images/fundolandingpage.webp', focus: '52% 10%' }, light: '65% 0%', shade: 'deep' },
  noticias: { cover: { src: '/images/email/fotos/irmas-pinheiros.jpg', focus: '50% 40%' }, light: '60% 0%' },
};

// ── Tempo litúrgico ────────────────────────────────────────────────────────

const SEASONS = {
  advento: {
    title: { pt: 'Para o Advento', en: 'For Advent', es: 'Para el Adviento' },
    slugs: [`${GOSPEL}2o-domingo-do-advento${REFLECTION}-pe-viana`, `${GOSPEL}3o-domingo-do-advento${REFLECTION}`, `${GOSPEL}4o-domingo-do-advento${REFLECTION}-pe-viana`, 'garabandal-e-a-imaculada-conceicao'],
  },
  natal: {
    title: { pt: 'Neste tempo de Natal', en: 'This Christmas season', es: 'En Navidad' },
    slugs: [`${GOSPEL}natal-do-senhor${REFLECTION}`, `${GOSPEL}solenidade-de-santa-maria-mae-de-deus${REFLECTION}`, `${GOSPEL}solenidade-da-epifania-do-senhor${REFLECTION}`, 'o-batismo-e-garabandal'],
  },
  quaresma: {
    title: { pt: 'Nesta Quaresma', en: 'This Lent', es: 'En Cuaresma' },
    slugs: ['o-caminho-da-paixao-garabandal', 'pecado-penitencia-e-a-paixao-de-jesus', `${GOSPEL}1o-domingo-da-quaresma-e-reflexao-sonre-a-mensagem-de-garabandal`, `${GOSPEL}2o-domingo-da-quaresma${REFLECTION}`, `${GOSPEL}3o-domingo-da-quaresma${REFLECTION}`, `${GOSPEL}4o-domingo-da-quaresma${REFLECTION}`, `${GOSPEL}5o-domingo-da-quaresma${REFLECTION}`],
  },
  pascoa: {
    title: { pt: 'Neste tempo pascal', en: 'This Easter season', es: 'En Pascua' },
    slugs: ['garabandal-e-o-misterio-da-pascoa', 'garabandal-e-emaus-o-caminho-da-conversao', 'garabandal-e-a-voz-do-bom-pastor', 'garabandal-a-luz-do-pentecostes'],
  },
} satisfies Record<string, { title: Record<LibraryLocale, string>; slugs: string[] }>;

export const SEASON_GROUPS = Object.values(SEASONS).map((season) => season.slugs);
export const SEASON_SLUGS = SEASON_GROUPS.flat();

const DAY = 86_400_000;

/** Domingo de Páscoa (calendário gregoriano), em UTC. */
export function easterSunday(year: number): number {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return Date.UTC(year, Math.floor(n / 31) - 1, (n % 31) + 1);
}

/** A fila do tempo litúrgico; fora destes tempos não há fila. O Natal aparece uns dias antes, para preparar. */
export function currentSeason(now: Date) {
  const year = now.getUTCFullYear();
  const today = Date.UTC(year, now.getUTCMonth(), now.getUTCDate());
  const christmas = Date.UTC(year, 11, 25);
  // 1.º domingo do Advento: o quarto domingo antes do Natal.
  const advent = christmas - ((new Date(christmas).getUTCDay() || 7) + 21) * DAY;
  const easter = easterSunday(year);

  if (today <= Date.UTC(year, 0, 13) || today >= Date.UTC(year, 11, 20)) return SEASONS.natal;
  if (today >= advent) return SEASONS.advento;
  if (today >= easter - 46 * DAY && today < easter) return SEASONS.quaresma;
  if (today >= easter && today <= easter + 49 * DAY) return SEASONS.pascoa;
  return null;
}
