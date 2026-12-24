// Slugs de /peregrinacoes/* que não são páginas de detalhe.
const CINEMA_RESERVED_SLUGS = new Set(['minhas-inscricoes', 'my-registrations', 'inscricao', 'registration']);

export const isHomePath = (pathname: string | null | undefined) => pathname === '/' || pathname === '/en';

/** Página de detalhe da peregrinação (PT e EN): fundo escuro, com a barra por cima. */
export const isCinemaPath = (pathname: string | null | undefined) => {
  const match = pathname?.match(/^\/(?:peregrinacoes|en\/pilgrimages)\/([^/]+)\/?$/);
  return !!match && !CINEMA_RESERVED_SLUGS.has(match[1]);
};

/** Páginas que começam com uma imagem a todo o ecrã, por baixo da barra do telemóvel. */
export const startsUnderHeader = (pathname: string | null | undefined) => isHomePath(pathname) || isCinemaPath(pathname);
