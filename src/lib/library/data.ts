import { supabaseServer } from '../supabase';
import { categoryFromSlug, localePrefix, type CategoryKey } from '../cms/categories';
import { cmsListLatestPosts } from '../cms/queries';
import { isSensitiveSlug } from '../cms/sensitive';
import {
  COVERS, GROUPS, HOME_READING, MOST_READ, NEXT, NOT_IN_ENGLISH, PLACE_PHOTOS, ROWS, SEASON_GROUPS, SEASON_SLUGS, START_HERE,
  canonicalSlug, currentSeason, localSlug, type Cover, type LibraryLocale, type LibraryTheme,
} from './curation';

export type LibraryArticle = {
  id: string;
  /** Endereço português: é por ele que se fazem as escolhas editoriais. */
  key: string;
  title: string;
  text: string;
  href: string;
  /** Fotografia do artigo, tal como está no CMS. */
  image: string | null;
  theme: CategoryKey | null;
  /** Só nos artigos escolhidos, para não carregar todos os textos. */
  minutes: number | null;
};

/** Artigo pronto a mostrar num cartão. `titleOnPhoto` quando não há capa boa. */
export type LibraryCardItem = Pick<LibraryArticle, 'key' | 'title' | 'text' | 'href' | 'minutes'> & {
  cover: Cover;
  titleOnPhoto: boolean;
};

type Row = {
  id: string; slug: string; title: string; meta_description: string | null; excerpt: string | null;
  og_image_url: string | null; cover_image_url?: string | null; category?: string | null; tags?: string[] | null;
};

const THEMES = new Set<string>(['historia', 'ensinamentos', 'mensagens', 'testemunhos', 'profecias', 'noticias']);
const CURATED = [...new Set([...GROUPS.flatMap((group) => group.slugs), ...START_HERE, ...MOST_READ, ...ROWS.flatMap((row) => row.slugs), ...SEASON_SLUGS])];

// Alguns artigos ficaram com o texto de exemplo do site antigo no resumo.
const PLACEHOLDER = /illo inventore|lugar onde o seu texto/i;

export const clean = (value: string | null | undefined) =>
  (PLACEHOLDER.test(value ?? '') ? '' : value ?? '').replace(/[\u200b-\u200d\ufeff]/g, '').replace(/\s+/g, ' ').replace(/^"\s/, '"').trim();

export const readingMinutes = (html: string | null) => {
  const words = (html ?? '').replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 200));
};

async function loadArticles(locale: LibraryLocale): Promise<LibraryArticle[]> {
  if (!supabaseServer) return [];
  const cols = 'id, slug, title, meta_description, excerpt, og_image_url';
  const curated = CURATED.map((slug) => localSlug(slug, locale));
  const [pages, posts, pageTexts, postTexts] = await Promise.all([
    supabaseServer.from('wp_pages').select(`${cols}, category`).eq('locale', locale).eq('status', 'published'),
    supabaseServer.from('posts').select(`${cols}, cover_image_url, tags`).eq('locale', locale).eq('status', 'published'),
    supabaseServer.from('wp_pages').select('id, content_html').eq('locale', locale).eq('status', 'published').in('slug', curated),
    supabaseServer.from('posts').select('id, content_html').eq('locale', locale).eq('status', 'published').in('slug', curated),
  ]);
  const failed = pages.error ?? posts.error;
  if (failed) throw failed;

  const minutes = new Map<string, number>();
  for (const row of [...(pageTexts.data ?? []), ...(postTexts.data ?? [])] as { id: string; content_html: string | null }[]) {
    minutes.set(row.id, readingMinutes(row.content_html));
  }

  const prefix = localePrefix(locale);
  const toArticle = (row: Row, kind: 'page' | 'post'): LibraryArticle => {
    const theme = row.category ?? row.tags?.find((tag) => THEMES.has(tag)) ?? null;
    const title = clean(row.title);
    const text = clean(row.meta_description ?? row.excerpt);
    return {
      id: row.id,
      key: canonicalSlug(row.slug, locale),
      title,
      text: text === title ? '' : text,
      href: `${prefix}${kind === 'post' ? '/l' : ''}/${row.slug}`,
      image: row.cover_image_url ?? row.og_image_url,
      theme: theme && THEMES.has(theme) ? (theme as CategoryKey) : null,
      minutes: minutes.get(row.id) ?? null,
    };
  };

  return [
    ...((pages.data ?? []) as Row[]).filter((row) => !categoryFromSlug(row.slug, locale)).map((row) => toArticle(row, 'page')),
    ...((posts.data ?? []) as Row[]).map((row) => toArticle(row, 'post')),
  ];
}

// Cada artigo do site pede esta lista para o «A seguir». Fica em memória dez
// minutos, o mesmo tempo que as páginas, para não ir à base de dados centenas de vezes.
const TTL_MS = 600_000;
const cache = new Map<LibraryLocale, { at: number; list: Promise<LibraryArticle[]> }>();

export function getLibraryArticles(locale: LibraryLocale): Promise<LibraryArticle[]> {
  const hit = cache.get(locale);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.list;
  const list = loadArticles(locale).catch((error) => {
    console.error('[library] loadArticles', error);
    cache.delete(locale);
    return hit?.list ?? [];
  });
  cache.set(locale, { at: Date.now(), list });
  return list;
}

const placePhoto = (key: string) =>
  PLACE_PHOTOS[[...key].reduce((sum, char) => sum + char.charCodeAt(0), 0) % PLACE_PHOTOS.length];

/** «Meditação do Evangelho – Natal do Senhor e reflexão sobre a mensagem de Garabandal» não cabe num cartão: fica «Natal do Senhor». */
const cardTitle = (title: string) =>
  title.match(/^(?:Medita[cç][aã]o do Evangelho|Meditation on the Gospel|Gospel Meditation)\s*[-–—:]\s*(.+?),?\s+(?:e reflex[aã]o|and reflection)\b/i)?.[1] ?? title;

export function toCard(article: LibraryArticle): LibraryCardItem {
  const cover = COVERS[article.key];
  const src = cover && (cover.src ?? article.image);
  return {
    key: article.key, title: cardTitle(article.title), text: article.text, href: article.href, minutes: article.minutes,
    cover: src ? { src, focus: cover.focus ?? '50% 30%' } : placePhoto(article.key),
    titleOnPhoto: !src,
  };
}

/** Escolhe pela ordem dada; o que não existe neste idioma fica de fora. */
function picker(articles: LibraryArticle[], locale: LibraryLocale) {
  const byKey = new Map<string, LibraryArticle>();
  // As páginas vêm primeiro na lista e ganham a um artigo com o mesmo endereço.
  for (const article of articles) if (!byKey.has(article.key)) byKey.set(article.key, article);
  return (slugs: string[]) => slugs
    .filter((slug) => !(locale === 'en' && NOT_IN_ENGLISH.has(slug)))
    .map((slug) => byKey.get(slug))
    .filter((article): article is LibraryArticle => !!article);
}

/** Alterna as fotografias do lugar, para não ficarem duas iguais lado a lado. */
function cards(list: LibraryArticle[]): LibraryCardItem[] {
  let place = 0;
  return list.map((article) => {
    const card = toCard(article);
    return card.titleOnPhoto ? { ...card, cover: PLACE_PHOTOS[place++ % PLACE_PHOTOS.length] } : card;
  });
}

/** «Para ler», na página de início: os escolhidos, à vez com os mais recentes. */
export async function getHomeReading(locale: LibraryLocale): Promise<LibraryCardItem[]> {
  const [articles, latest] = await Promise.all([getLibraryArticles(locale), cmsListLatestPosts(locale, { limit: 3 })]);
  const chosen = picker(articles, locale)(HOME_READING).map(toCard);
  const recent = latest.flatMap((post) => {
    const article = articles.find((item) => item.id === post.id);
    if (!article) return [];
    const card = toCard(article);
    return [card.titleOnPhoto && article.image ? { ...card, cover: { src: article.image, focus: '50% 40%' }, titleOnPhoto: false } : card];
  });
  return chosen.flatMap((card, index) => (recent[index] ? [card, recent[index]] : [card]))
    .filter((card, index, all) => all.findIndex((other) => other.href === card.href) === index);
}

export async function getLibraryHome(locale: LibraryLocale, now = new Date()) {
  const pick = picker(await getLibraryArticles(locale), locale);
  const season = currentSeason(now);
  const rows: { id: string; title: string; theme: LibraryTheme | null; items: LibraryCardItem[] }[] = ROWS.map((row) => ({
    id: row.theme, title: row.title[locale], theme: row.theme, items: cards(pick(row.slugs)),
  }));
  if (season) rows.unshift({ id: 'season', title: season.title[locale], theme: 'ensinamentos', items: cards(pick(season.slugs)) });

  return {
    start: cards(pick(START_HERE)),
    mostRead: cards(pick(MOST_READ)),
    rows: rows.filter((row) => row.items.length > 1),
  };
}

/** Por que ordem se recomendam os artigos de um tema: o primeiro de cada grupo, depois os segundos, e assim por diante. */
export async function getThemeOrder(theme: CategoryKey, locale: LibraryLocale) {
  const pick = picker(await getLibraryArticles(locale), locale);
  const groups = GROUPS.filter((group) => group.theme === theme).map((group) => pick(group.slugs));
  const longest = Math.max(0, ...groups.map((group) => group.length));
  const ids = Array.from({ length: longest }, (_, index) => groups.map((group) => group[index]?.id)).flat().filter(Boolean);
  return new Map(ids.map((id, index) => [id, index]));
}

/** Página de um tema: capas boas para os recomendados e filas por assunto, sem repetir o que já está em cima. */
export async function getThemeRows(theme: CategoryKey, locale: LibraryLocale, featuredIds: string[]) {
  const articles = await getLibraryArticles(locale);
  const pick = picker(articles, locale);
  const chosen = featuredIds.map((id) => articles.find((article) => article.id === id)).filter((article): article is LibraryArticle => !!article);
  const covers = cards(chosen);
  return {
    featured: new Map(chosen.map((article, index) => [article.id, covers[index]])),
    rows: GROUPS.filter((group) => group.theme === theme)
      .map((group) => ({ title: group.title[locale], items: cards(pick(group.slugs).filter((article) => !featuredIds.includes(article.id))) }))
      .filter((row) => row.items.length > 1),
  };
}

// ── «A seguir» e relacionados ──────────────────────────────────────────────

// Palavras que aparecem em quase todos os títulos e não dizem de que trata o artigo.
const STOP = new Set('garabandal nossa senhora aparicao aparicoes sobre para como mais pelo pela seus suas esta este entre apostolado artigo saiba conheca lady apparition apparitions about from with that this what their virgin mary maria santa saint santo'.split(' '));

const words = (value: string) => new Set(
  value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[^a-z0-9]+/)
    .filter((word) => word.length > 3 && !STOP.has(word)),
);

export async function getNextReads(locale: LibraryLocale, id: string) {
  const articles = await getLibraryArticles(locale);
  const current = articles.find((article) => article.id === id);
  if (!current) return null;

  const pick = picker(articles, locale);
  const candidates = pick(GROUPS.flatMap((group) => group.slugs)).filter((article) => article.key !== current.key && article.id !== id);
  const themeOf = new Map(GROUPS.flatMap((group) => group.slugs.map((slug) => [slug, group.theme] as const)));

  // Quanto mais rara é uma palavra em comum, mais ela aproxima dois artigos.
  const texts = new Map(candidates.map((article) => [article.id, words(`${article.title} ${article.text}`)]));
  const frequency = new Map<string, number>();
  for (const set of texts.values()) for (const word of set) frequency.set(word, (frequency.get(word) ?? 0) + 1);
  // De uma polémica não se parte para temas parecidos: volta-se ao essencial.
  const sensitive = isSensitiveSlug(current.key);
  const mine = sensitive ? new Set<string>() : words(`${current.title} ${current.text}`);
  const group = GROUPS.find((entry) => entry.slugs.includes(current.key))?.slugs
    ?? SEASON_GROUPS.find((slugs) => slugs.includes(current.key)) ?? [];
  const score = (article: LibraryArticle) => {
    let total = 0;
    for (const word of texts.get(article.id)!) if (mine.has(word)) total += 1 / frequency.get(word)!;
    if (themeOf.get(article.key) === current.theme) total += 0.4;
    if (group.includes(article.key)) total += 0.6;
    if (START_HERE.includes(article.key)) total += 0.2;
    return total;
  };
  const ranked = candidates
    .map((article) => ({ article, value: score(article) }))
    .sort((a, b) => b.value - a.value)
    .map((entry) => entry.article);

  const position = group.indexOf(current.key);
  const order = [sensitive ? 'as-mensagens' : NEXT[current.key], ...group.slice(position + 1)].filter(Boolean);
  const next = pick(order).find((article) => article.id !== id) ?? ranked[0];
  if (!next) return null;

  return {
    next: toCard(next),
    related: cards(ranked.filter((article) => article.id !== next.id).slice(0, 3)),
  };
}
