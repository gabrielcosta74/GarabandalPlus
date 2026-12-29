import { NextResponse } from 'next/server';
import { getLibraryArticles } from '../../../../lib/library/data';
import type { SearchEntry } from '../../../../lib/library/search';

/** Títulos e resumos dos artigos publicados, para a pesquisa de /garabandal. Só conteúdo que já é público. */
export async function GET(request: Request) {
  const requested = new URL(request.url).searchParams.get('locale');
  const locale = requested === 'en' || requested === 'es' ? requested : 'pt';
  const seen = new Set<string>();
  const entries: SearchEntry[] = [];
  for (const { title, text, href, image, minutes } of await getLibraryArticles(locale)) {
    const id = title.toLowerCase();
    if (seen.has(id)) continue;
    seen.add(id);
    entries.push({ title, text: text.slice(0, 160), href, image, core: minutes !== null });
  }
  return NextResponse.json(entries, {
    headers: { 'Cache-Control': entries.length ? 'public, max-age=300, s-maxage=600' : 'no-store' },
  });
}
