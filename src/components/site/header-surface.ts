import { allCategorySlugs, localePrefix } from '../../lib/cms/categories';

// Slugs de /peregrinacoes/* que não são páginas de detalhe.
const CINEMA_RESERVED_SLUGS = new Set(['minhas-inscricoes', 'my-registrations', 'inscricao', 'registration']);

export const isHomePath = (pathname: string | null | undefined) => pathname === '/' || pathname === '/en' || pathname === '/es';

/** Página de detalhe da peregrinação (PT e EN): fundo escuro, com a barra por cima. */
export const isCinemaPath = (pathname: string | null | undefined) => {
  const match = pathname?.match(/^\/(?:peregrinacoes|en\/pilgrimages|es\/peregrinaciones)\/([^/]+)\/?$/);
  return !!match && !CINEMA_RESERVED_SLUGS.has(match[1]);
};

const LIBRARY_PATHS = new Set(['/garabandal', '/en/garabandal', '/es/garabandal', ...allCategorySlugs().map(({ locale, slug }) => `${localePrefix(locale)}/${slug}`)]);

/** Parte «Garabandal» (entrada e temas): páginas todas escuras, com a barra transparente por cima. */
export const isLibraryPath = (pathname: string | null | undefined) => !!pathname && LIBRARY_PATHS.has(pathname);

// Páginas de um só segmento que não são artigos do CMS.
const NOT_CMS = new Set('account acesso-antecipado admin app auth auth-callback biblioteca cancelar-subscricao convite cookies dados-check-in dev intenciones mis-inscripciones mis-pedidos tienda peregrinaciones donations donaciones hazte-miembro eliminar-conta embed encomendas intencoes l leilao login loja loja-online maria-sinais member membership p peregrinacoes portal-oracoes preview privacidade register reset-password rezar sobre-nos termos thank-you tornar-membro transparencia about auction become-member donations early-access intentions invite library my-registrations orders pilgrimages privacy store terms unsubscribe en es fr it'.split(' '));

/** Artigo ou página do CMS, em qualquer idioma: abre com uma fotografia por baixo da barra. */
export const isArticlePath = (pathname: string | null | undefined) => {
  if (!pathname || isLibraryPath(pathname)) return false;
  const [first, second, ...rest] = pathname.replace(/^\/(?:en|es|fr|it)(?=\/)/, '').split('/').filter(Boolean);
  if (!first || rest.length) return false;
  return first === 'l' ? !!second : !second && !NOT_CMS.has(first);
};

/** Páginas que começam com uma imagem a todo o ecrã, por baixo da barra do telemóvel. */
export const startsUnderHeader = (pathname: string | null | undefined) =>
  isHomePath(pathname) || isCinemaPath(pathname) || isLibraryPath(pathname) || isArticlePath(pathname);
