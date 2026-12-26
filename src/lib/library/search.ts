/** Lista leve de todos os artigos, enviada ao telemóvel só quando alguém vai pesquisar. */
export type SearchEntry = { title: string; text: string; href: string; image: string | null; /** Faz parte dos recomendados. */ core: boolean };

const fold = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** «aparição» e «aparições», «mensagem» e «mensagens», «vidente» e «videntes» têm de dar o mesmo. */
const root = (term: string) => {
  if (term.length < 5) return term;
  const short = term.replace(/(?:oes|aes|ao)$/, '').replace(/(?:ns|m)$/, '').replace(/s$/, '');
  return short.length > 3 ? short : term;
};

/** Procura no título e no resumo, sem ligar a acentos, maiúsculas nem plurais simples. */
export function searchArticles(entries: SearchEntry[], query: string): SearchEntry[] {
  const terms = fold(query).split(/[^a-z0-9]+/).filter((term) => term.length > 1);
  if (!terms.length) return [];
  const phrase = terms.join(' ');
  const roots = terms.map(root);

  const rank = (required: number) => entries
    .map((entry) => {
      const title = ` ${fold(entry.title).replace(/[^a-z0-9]+/g, ' ')} `;
      const text = ` ${fold(entry.text).replace(/[^a-z0-9]+/g, ' ')} `;
      let found = 0;
      let score = title.includes(` ${phrase} `) ? 6 : 0;
      for (const start of roots) {
        const value = title.includes(` ${start}`) ? 4 : text.includes(` ${start}`) ? 1.5 : 0;
        if (value) found += 1;
        score += value;
      }
      return { entry, score: found >= required ? score + (entry.core ? 1 : 0) : 0 };
    })
    .filter((result) => result.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((result) => result.entry);

  const all = rank(roots.length);
  // Frases inteiras («o que disse a Conchita») raramente têm todas as palavras.
  return all.length || roots.length < 3 ? all : rank(Math.ceil(roots.length / 2));
}
