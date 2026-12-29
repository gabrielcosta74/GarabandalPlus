import type { AppLocale } from './locale-routing';

type ProductSeo = {
  /** Língua em que o livro está escrito, não a da página. */
  bookLanguages: string[];
  /** Título para o Google, sem a marca. */
  pt: { title: string; description: string };
  en: { title: string; description: string };
};

/** Títulos e descrições de pesquisa por produto. O que não estiver aqui usa o texto do produto. */
const PRODUCT_SEO: Record<string, ProductSeo> = {
  '200000048': {
    bookLanguages: ['pt'],
    pt: {
      title: 'Livro sobre Garabandal: um chamamento urgente à conversão',
      description: 'Livro em papel, 360 páginas: a história das aparições de Garabandal, as mensagens de Nossa Senhora e as profecias. Portes grátis para Portugal e Brasil.',
    },
    en: {
      title: 'Garabandal Book in Portuguese: An Urgent Call to Conversion',
      description: 'Printed book in Portuguese, 360 pages: the Garabandal apparitions, the messages of Our Lady and the prophecies. Free delivery to Portugal and Brazil.',
    },
  },
  '978-989-33-8094--9': {
    bookLanguages: ['pt'],
    pt: {
      title: 'Diário de Conchita em português: livro em PDF',
      description: 'As aparições de Garabandal contadas por Conchita González. Primeira edição em português, com notas, cartas e páginas do manuscrito. PDF, 148 páginas.',
    },
    en: {
      title: 'Conchita’s Diary in Portuguese: PDF Book',
      description: 'The Garabandal apparitions in Conchita González’s own words. First Portuguese edition, with notes, letters and manuscript pages. PDF, 148 pages.',
    },
  },
  '200000061': {
    bookLanguages: ['es'],
    pt: {
      title: 'Diário de Conchita em espanhol (PDF)',
      description: 'O relato de Conchita González sobre as aparições de Garabandal, em espanhol. PDF de 148 páginas com notas, cartas e imagens do manuscrito.',
    },
    en: {
      title: 'Conchita’s Diary in Spanish (PDF)',
      description: 'Conchita González recounts the Garabandal apparitions. Spanish edition with notes, letters and manuscript images. 148-page PDF.',
    },
  },
  '200000059': {
    bookLanguages: ['en'],
    pt: {
      title: 'Diário de Conchita em inglês: livro em PDF',
      description: 'Edição inglesa do Diário de Conchita González sobre as aparições de Garabandal, com 120 notas, cartas e páginas do manuscrito. PDF, 169 páginas.',
    },
    en: {
      title: 'Conchita’s Diary: The Garabandal Apparitions (PDF Book)',
      description: 'The Garabandal apparitions told by visionary Conchita González, in English. With 120 notes, letters and images of the manuscript. PDF, 169 pages.',
    },
  },
  '200000057': {
    bookLanguages: ['pt', 'es'],
    pt: {
      title: 'Guia do Peregrino de Garabandal: mapa e locais (PDF)',
      description: 'Prepare a viagem a Garabandal: mapa da aldeia, locais das aparições, caminho até aos Pinos, como chegar e onde ficar. PDF em português e espanhol.',
    },
    en: {
      title: 'Garabandal Pilgrim’s Guide in Portuguese and Spanish (PDF)',
      description: 'Village map, places of the apparitions, the way up to the Pines, directions and where to stay. 88-page PDF guide in Portuguese and Spanish.',
    },
  },
  '200000058': {
    bookLanguages: ['en'],
    pt: {
      title: 'Guia do Peregrino de Garabandal em inglês (PDF)',
      description: 'Guia de Garabandal em inglês: mapa da aldeia, locais das aparições, caminho até aos Pinos, como chegar e onde ficar. PDF com 44 páginas.',
    },
    en: {
      title: 'Garabandal Pilgrim’s Guide: Map and Places to Visit (PDF)',
      description: 'Plan your pilgrimage to Garabandal, Spain: village map, places of the apparitions, the way up to the Pines, directions and where to stay. 44-page PDF.',
    },
  },
  '200000056': {
    bookLanguages: ['pt'],
    pt: {
      title: 'História de Garabandal para crianças: livro ilustrado (PDF)',
      description: 'As aparições de Nossa Senhora em Garabandal contadas às crianças com palavras simples e imagens. Para ler em família ou na catequese. PDF, 22 páginas.',
    },
    en: {
      title: 'Garabandal for Children in Portuguese: Picture Book (PDF)',
      description: 'The story of Our Lady in Garabandal told to children in simple Portuguese, with pictures. For families and catechesis. PDF, 22 pages.',
    },
  },
  '200000060': {
    bookLanguages: ['en'],
    pt: {
      title: 'Garabandal para crianças em inglês: livro ilustrado (PDF)',
      description: 'A história de Nossa Senhora em Garabandal contada às crianças em inglês simples, com imagens. Para a família e a catequese. PDF, 36 páginas.',
    },
    en: {
      title: 'Our Lady of Garabandal for Children: Picture Book (PDF)',
      description: 'The true story of Our Lady’s visits to Garabandal, told to children in simple words with pictures. For families and catechesis. PDF, 36 pages.',
    },
  },
};

const BRAND = { pt: 'Apostolado de Garabandal', en: 'Garabandal Apostolate' };

/** A marca só entra se o título couber nos resultados do Google. */
const withBrand = (title: string, locale: AppLocale) => {
  const full = `${title} | ${BRAND[locale === 'en' ? 'en' : 'pt']}`;
  return full.length <= 65 ? full : title;
};

export const getProductSeo = (productId: string, locale: AppLocale) => {
  const seo = PRODUCT_SEO[productId]?.[locale === 'en' ? 'en' : 'pt'];
  return seo ? { title: withBrand(seo.title, locale), description: seo.description } : null;
};

export const getBookLanguages = (productId: string) => PRODUCT_SEO[productId]?.bookLanguages ?? null;
