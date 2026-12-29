import { load } from 'cheerio';
import { getLibraryArticles } from '../library/data';
import type { WpPageRow } from './queries';

const entries: Record<string, [string, string]> = {
  'as-mensagens': ['Los dos mensajes de Garabandal de 1961 y 1965', 'Lee los mensajes del 18 de octubre de 1961 y del 18 de junio de 1965 y conoce el contexto en que se dieron a conocer en Garabandal.'],
  alojamento: ['Alojamiento en Garabandal y alrededores', 'Consulta las direcciones y los datos de contacto de hospederías y posadas en San Sebastián de Garabandal y los pueblos cercanos.'],
  ensinamentos: ['La fe en la vida cotidiana según los mensajes de Garabandal', 'Lecturas sobre la oración, la Eucaristía, el sacerdocio y la conversión en la vida diaria.'],
  testemunhos: ['Testigos de las apariciones de Garabandal', 'Entrevistas y recuerdos de familiares de las videntes, sacerdotes y peregrinos que conocieron Garabandal.'],
};

export function spanishPageCopy(page: WpPageRow) {
  const entry = entries[page.slug];
  return entry ? { ...page, title: entry[0], meta_title: entry[0], meta_description: entry[1] } : page;
}

// Only the introductions and index labels are localized. Keep documentary
// quotations, image URLs and the original CMS records intact.
export async function spanishArticleHtml(page: WpPageRow) {
  const html = page.content_html;
  if (!html) return html;
  if (page.slug === 'as-mensagens') {
    return html.replace('Las dos mensajes de Garabandal', 'Los dos mensajes de Garabandal')
      .replace('a través de la Virgen del Carmo de Garabandal', 'a través de la Virgen del Carmen de Garabandal')
      .replace('un llamado del mundo a una conversión', 'una llamada al mundo a una conversión');
  }
  if (page.slug === 'alojamento') {
    return html.replace('Alojamentos disponíveis em Garabandal e arredores', 'Dónde alojarse en Garabandal y alrededores')
      .replace(/Espanha/g, 'España').replace(/Telefone/g, 'Teléfono').replace(/San Sebastian/g, 'San Sebastián');
  }
  if (page.slug !== 'ensinamentos' && page.slug !== 'testemunhos') return html;
  const articles = await getLibraryArticles('es');
  const byHref = new Map(articles.map(item => [item.href, item]));
  const $ = load(html, null, false);
  $('a[href^="/"]').each((_, node) => {
    const link = $(node);
    const article = byHref.get('/es' + link.attr('href'));
    if (!article) return;
    link.attr('href', article.href);
    const heading = link.find('h3');
    if (heading.length) heading.text(article.title);
    else if (!link.find('img').length && link.text().trim()) link.text(article.title);
    if (article.text) link.find('h4').text(article.text);
  });
  $('h2,h3,h4,p').each((_, node) => {
    const el = $(node);
    if (el.find('a,img').length) return;
    const text = el.text().trim().replace(/\s+/g, ' ');
    if (text === 'Ensinamentos de Nossa Senhora em Garabandal') el.text('Enseñanzas de la Virgen en Garabandal');
    if (text.startsWith('As aparições de Nossa Senhora em Garabandal, enriqueceu-nos')) el.text('Las enseñanzas que las cuatro videntes atribuyen a la Virgen invitan a vivir la fe en el día a día. Recuerdan lo que la Iglesia católica siempre ha enseñado y la promesa de Fátima sobre el triunfo del Corazón Inmaculado de María.');
    if (text.startsWith('Eucaristia e sacerdócio')) el.text('La Eucaristía y el sacerdocio en Garabandal');
    if (text.startsWith('Nesta secção pode encontrar')) el.text('Estas meditaciones, en su mayoría de sacerdotes católicos, reflexionan sobre lo ocurrido en Garabandal entre 1961 y 1965.');
    if (text.startsWith('Outros testemunhos')) el.text('Otros testimonios sobre Garabandal');
    if (text.startsWith('Esta secção é dedicada')) el.text('Esta sección reconoce a quienes han dado a conocer la historia y los mensajes de Garabandal durante los últimos cincuenta años.');
  });
  return $.html();
}
