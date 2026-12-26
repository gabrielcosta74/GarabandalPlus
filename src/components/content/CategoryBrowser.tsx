'use client';

import { useMemo, useState } from 'react';
import Image from 'next/image';
import { ChevronDown, Search, X } from 'lucide-react';
import type { PublicLocale } from '../../lib/cms/categories';
import { searchArticles } from '../../lib/library/search';
import { cn } from '../../lib/utils';
import { LibraryLink } from '../library/LibraryLink';

/** Plain, serializable shape passed from the server page. */
export type BrowseItem = {
  id: string;
  title: string;
  href: string;
  cover: string | null;
  excerpt: string | null;
  date: string; // ISO — used for sorting
  /** Formatted on the server so SSR and hydration render the same string. */
  dateLabel: string;
  tags: string[];
};

type SortKey = 'recent' | 'old' | 'az';

const STR = {
  pt: {
    search: 'Pesquisar nesta secção…',
    all: 'Todos',
    sortLabel: 'Ordenar',
    sortRecent: 'Mais recentes',
    sortOld: 'Mais antigos',
    sortAz: 'A–Z',
    none: 'Nenhum resultado encontrado.',
    noneHint: 'Tente outra pesquisa ou limpe os filtros.',
    clear: 'Limpar filtros',
    result: 'artigo',
    results: 'artigos',
    more: 'Mostrar mais',
  },
  en: {
    search: 'Search this section…',
    all: 'All',
    sortLabel: 'Sort',
    sortRecent: 'Newest',
    sortOld: 'Oldest',
    sortAz: 'A–Z',
    none: 'No results found.',
    noneHint: 'Try another search or clear the filters.',
    clear: 'Clear filters',
    result: 'article',
    results: 'articles',
    more: 'Show more',
  },
  es: {
    search: 'Buscar en esta sección…',
    all: 'Todos',
    sortLabel: 'Ordenar',
    sortRecent: 'Más recientes',
    sortOld: 'Más antiguos',
    sortAz: 'A–Z',
    none: 'No se han encontrado resultados.',
    noneHint: 'Pruebe otra búsqueda o borre los filtros.',
    clear: 'Borrar filtros',
    result: 'artículo',
    results: 'artículos',
    more: 'Mostrar más',
  },
  fr: {
    search: 'Rechercher dans cette section…',
    all: 'Tous',
    sortLabel: 'Trier',
    sortRecent: 'Plus récents',
    sortOld: 'Plus anciens',
    sortAz: 'A–Z',
    none: 'Aucun résultat trouvé.',
    noneHint: 'Essayez une autre recherche ou effacez les filtres.',
    clear: 'Effacer les filtres',
    result: 'article',
    results: 'articles',
    more: 'Afficher plus',
  },
  it: {
    search: 'Cerca in questa sezione…',
    all: 'Tutti',
    sortLabel: 'Ordina',
    sortRecent: 'Più recenti',
    sortOld: 'Meno recenti',
    sortAz: 'A–Z',
    none: 'Nessun risultato trovato.',
    noneHint: 'Provi un\'altra ricerca o cancelli i filtri.',
    clear: 'Cancella filtri',
    result: 'articolo',
    results: 'articoli',
    more: 'Mostra altri',
  },
};

const PAGE = 12;

/** Lista completa de um tema, com pesquisa, assuntos e ordem. */
export function CategoryBrowser({ items, tags, locale, showDates = false }: {
  items: BrowseItem[];
  tags: string[];
  locale: PublicLocale;
  /** Só nas notícias: nos outros temas a data é a da passagem para este site e não diz nada. */
  showDates?: boolean;
}) {
  const s = STR[locale];
  const [query, setQuery] = useState('');
  const [activeTag, setActiveTag] = useState<string | null>(null);
  const [sort, setSort] = useState<SortKey>('recent');
  const [limit, setLimit] = useState(PAGE);

  const filtered = useMemo(() => {
    const list = activeTag ? items.filter((item) => item.tags.includes(activeTag)) : [...items];
    // A pesquisar, vale a ordem do que melhor corresponde.
    if (query.trim().length > 1) {
      const byHref = new Map(list.map((item) => [item.href, item]));
      return searchArticles(list.map((item) => ({ title: item.title, text: item.excerpt ?? '', href: item.href, image: null, core: false })), query)
        .map((entry) => byHref.get(entry.href)!);
    }
    return list.sort((a, b) => {
      if (sort === 'az') return a.title.localeCompare(b.title, locale);
      return sort === 'old' ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date);
    });
  }, [items, query, activeTag, sort, locale]);

  const searchFor = (value: string) => { setQuery(value); setLimit(PAGE); };
  const pickTag = (tag: string | null) => { setActiveTag(tag); setLimit(PAGE); };

  return (
    <div>
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div role="search" className="relative w-full lg:max-w-[27rem]">
          <Search size={22} aria-hidden="true" className="pointer-events-none absolute left-[1.125rem] top-1/2 -translate-y-1/2 text-white/80" />
          <input
            type="text"
            inputMode="search"
            enterKeyHint="search"
            autoComplete="off"
            value={query}
            onChange={(event) => searchFor(event.target.value)}
            onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }}
            placeholder={s.search}
            aria-label={s.search}
            style={{ fontSize: 18, colorScheme: 'dark' }}
            className="h-14 w-full rounded-2xl border border-white/20 bg-white/10 pl-[3.25rem] pr-14 text-white outline-none transition-colors placeholder:text-white/75 hover:bg-white/[0.13] focus:border-white focus:bg-white/[0.13]"
          />
          {query && (
            <button type="button" onClick={() => searchFor('')} aria-label={s.clear} className="absolute right-1.5 top-1.5 flex h-11 w-11 items-center justify-center rounded-xl text-white/85 active:bg-white/15">
              <X size={22} aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="flex items-center justify-between gap-6">
          <p aria-live="polite" className="text-[17px] text-white/70">{filtered.length} {filtered.length === 1 ? s.result : s.results}</p>
          <label className="relative flex shrink-0 items-center">
            <span className="sr-only">{s.sortLabel}</span>
            <select
              value={sort}
              onChange={(event) => setSort(event.target.value as SortKey)}
              style={{ fontSize: 17, colorScheme: 'dark' }}
              className="h-12 cursor-pointer appearance-none bg-transparent pr-7 font-medium text-white outline-none focus-visible:underline [&>option]:bg-[#14161b]"
            >
              <option value="recent">{s.sortRecent}</option>
              <option value="old">{s.sortOld}</option>
              <option value="az">{s.sortAz}</option>
            </select>
            <ChevronDown size={18} aria-hidden="true" className="pointer-events-none absolute right-0 text-white/80" />
          </label>
        </div>
      </div>

      {tags.length > 0 && (
        <div className="no-scrollbar -mx-5 mt-4 flex gap-2.5 overflow-x-auto px-5 lg:mx-0 lg:flex-wrap lg:px-0">
          {[null, ...tags].map((tag) => {
            const active = activeTag === tag;
            return (
              <button key={tag ?? 'all'} type="button" aria-pressed={active} onClick={() => pickTag(active ? null : tag)} className={cn('h-12 shrink-0 rounded-full border px-5 transition-colors', active ? 'border-white bg-white text-ink' : 'border-white/30 text-white hover:bg-white/10')}>
                <span className="text-[17px] font-medium capitalize">{tag ?? s.all}</span>
              </button>
            );
          })}
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="py-10">
          <p className="text-xl font-semibold">{s.none}</p>
          <p className="mt-2 text-[17px] text-white/75">{s.noneHint}</p>
          <button type="button" onClick={() => { searchFor(''); pickTag(null); }} className="mt-5 h-[3.25rem] rounded-full border border-white/35 px-7 text-white transition-colors hover:bg-white/10">
            <span className="text-lg font-semibold">{s.clear}</span>
          </button>
        </div>
      ) : (
        <>
          <ul className="mt-4 grid lg:mt-6 lg:grid-cols-2 lg:gap-x-14">
            {filtered.slice(0, limit).map((item) => <ArticleRow key={item.id} item={item} showDate={showDates} />)}
          </ul>
          {filtered.length > limit && (
            <button type="button" onClick={() => setLimit((value) => value + PAGE)} className="mt-7 h-[3.25rem] rounded-full border border-white/35 px-7 text-white transition-colors hover:bg-white/10">
              <span className="text-lg font-semibold">{s.more}</span>
            </button>
          )}
        </>
      )}
    </div>
  );
}

function ArticleRow({ item, showDate }: { item: BrowseItem; showDate: boolean }) {
  const text = item.excerpt && item.excerpt.trim() !== item.title.trim() ? item.excerpt : null;
  return (
    <li className="border-b border-white/10">
      <LibraryLink href={item.href} area="theme_list" className="group flex items-start gap-4 rounded-xl py-5 text-white outline-none active:opacity-70 focus-visible:ring-2 focus-visible:ring-white lg:gap-5">
        <span className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-[#1b1d23] lg:h-28 lg:w-28">
          {item.cover && <Image src={item.cover} alt="" fill sizes="112px" className="object-cover object-[50%_25%]" />}
          <span aria-hidden="true" className="absolute inset-0 rounded-xl ring-1 ring-inset ring-white/10" />
        </span>
        <span className="min-w-0">
          <h3 className="text-lg font-semibold leading-snug text-pretty underline-offset-4 group-hover:underline lg:text-xl lg:leading-snug">{item.title}</h3>
          {text && <span className="mt-1 line-clamp-2 block text-base leading-snug text-white/70 lg:text-[17px]">{text}</span>}
          {showDate && <time dateTime={item.date} className="mt-1 block text-base text-white/60">{item.dateLabel}</time>}
        </span>
      </LibraryLink>
    </li>
  );
}
