/**
 * Artigos sobre polémicas (política, Covid, vacinas, disputas dentro da Igreja).
 * Continuam publicados, nos temas e na pesquisa, mas nunca são escolhidos
 * sozinhos para destaques nem recomendações.
 */
const SENSITIVE_SLUG =
  /covid|vax|vacina|pandemia|coronavirus|reset|nova-ordem|comunismo|pachamama|devemos-votar|cardeal-sarah|amoris|anticristo|falsa-igreja|este-e-um-artigo-com-imagens|teologia-da-libertacao/;

export const isSensitiveSlug = (slug: string) => SENSITIVE_SLUG.test(slug);
