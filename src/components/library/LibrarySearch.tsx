'use client';

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import Image from 'next/image';
import { Search, X } from 'lucide-react';
import { trackSiteEvent } from '../../lib/site-tracker';
import { searchArticles, type SearchEntry } from '../../lib/library/search';
import type { LibraryLocale } from '../../lib/library/curation';
import { cn } from '../../lib/utils';
import { LibraryLink } from './LibraryLink';

const PAGE = 12;

const COPY = {
  es: {
    label: 'Buscar en Garabandal', close: 'Cerrar búsqueda', topics: 'Temas más buscados', most: 'Lo más leído', loading: 'Buscando…',
    more: 'Mostrar más', none: 'No hemos encontrado artículos con esas palabras.', hint: 'Prueba con una sola palabra, como uno de estos temas.',
    failed: 'No se ha podido realizar la búsqueda. Comprueba tu conexión e inténtalo de nuevo.', retry: 'Volver a intentarlo',
    count: (n: number) => (n === 1 ? '1 artículo' : n + ' artículos'),
    tags: ['Conchita', 'Aviso', 'Milagro', 'Padre Pío', 'Mensajes', 'Rosario'],
  },
  pt: {
    label: 'Pesquisar em Garabandal', close: 'Fechar a pesquisa', topics: 'Mais procurados', most: 'Mais lidos', loading: 'A procurar…',
    more: 'Mostrar mais', none: 'Não encontrámos nenhum artigo com essas palavras.', hint: 'Experimente uma palavra só, como um destes assuntos.',
    failed: 'Não foi possível pesquisar agora. Verifique a ligação e tente de novo.', retry: 'Tentar de novo',
    count: (n: number) => (n === 1 ? '1 artigo' : `${n} artigos`),
    tags: ['Conchita', 'Aviso', 'Milagre', 'Padre Pio', 'Mensagens', 'Rosário'],
  },
  en: {
    label: 'Search Garabandal', close: 'Close search', topics: 'Popular topics', most: 'Most read', loading: 'Searching…',
    more: 'Show more', none: 'We found no articles with those words.', hint: 'Try a single word, such as one of these topics.',
    failed: 'Search is not available right now. Check your connection and try again.', retry: 'Try again',
    count: (n: number) => (n === 1 ? '1 article' : `${n} articles`),
    tags: ['Conchita', 'Warning', 'Miracle', 'Padre Pio', 'Messages', 'Rosary'],
  },
} satisfies Record<LibraryLocale, unknown>;

/** Cabeçalho com a pesquisa. Enquanto se pesquisa, os resultados tomam o lugar do resto da página. */
export function LibrarySearch({ locale, gutter, heading, suggested, children }: {
  locale: LibraryLocale;
  gutter: string;
  heading: string;
  /** Mostrados antes de escrever e quando não há resultados. */
  suggested: ReactNode;
  children: ReactNode;
}) {
  const t = COPY[locale];
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(PAGE);
  const [entries, setEntries] = useState<SearchEntry[] | null>(null);
  const [failed, setFailed] = useState(false);
  const loading = useRef(false);

  const load = () => {
    if (entries || loading.current) return;
    loading.current = true;
    setFailed(false);
    fetch(`/api/garabandal/articles?locale=${locale}`)
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error(String(response.status)))))
      .then((list: SearchEntry[]) => (list.length ? setEntries(list) : setFailed(true)))
      .catch(() => setFailed(true))
      .finally(() => { loading.current = false; });
  };

  // Quem abre um resultado e volta atrás reencontra a pesquisa que tinha feito.
  useEffect(() => {
    const saved = new URLSearchParams(window.location.search).get('q');
    if (!saved) return;
    setQuery(saved);
    setOpen(true);
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const results = useMemo(() => (entries ? searchArticles(entries, query) : []), [entries, query]);
  const term = query.trim();
  const searching = open && term.length > 1;

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => {
      const url = new URL(window.location.href);
      if (term) url.searchParams.set('q', term); else url.searchParams.delete('q');
      if (url.href !== window.location.href) window.history.replaceState(window.history.state, '', url);
      // Só se conta que houve pesquisa e quantos resultados deu, nunca o que foi escrito.
      if (searching && entries) trackSiteEvent('library_searched', { results: results.length });
    }, 900);
    return () => window.clearTimeout(timer);
  }, [open, term, searching, entries, results.length]);

  const change = (value: string) => { setQuery(value); setLimit(PAGE); setOpen(true); load(); };

  const close = () => {
    setOpen(false);
    setQuery('');
    setLimit(PAGE);
    input.current?.blur();
    const url = new URL(window.location.href);
    url.searchParams.delete('q');
    window.history.replaceState(window.history.state, '', url);
  };

  const topics = (
    <div className="flex flex-wrap gap-2.5">
      {t.tags.map((tag) => (
        <button key={tag} type="button" onClick={() => change(tag)} className="h-12 rounded-full border border-white/30 px-5 text-white transition-colors hover:bg-white/10 active:bg-white/15">
          <span className="text-[17px] font-medium">{tag}</span>
        </button>
      ))}
    </div>
  );

  return (
    <>
      <header className={cn('flex flex-col gap-4 pb-5 pt-5 lg:flex-row lg:items-center lg:justify-between lg:gap-10 lg:pb-7 lg:pt-8', gutter)}>
        <h1 className="text-[1.75rem] font-semibold leading-tight tracking-[-0.03em] lg:text-[2.5rem]">{heading}</h1>
        <div role="search" className="relative w-full lg:max-w-[27rem]">
          <Search size={22} aria-hidden="true" className="pointer-events-none absolute left-[1.125rem] top-1/2 z-10 -translate-y-1/2 text-white/85" />
          <input
            ref={input}
            type="text"
            inputMode="search"
            enterKeyHint="search"
            autoComplete="off"
            value={query}
            placeholder={t.label}
            aria-label={t.label}
            onFocus={() => { setOpen(true); load(); }}
            onChange={(event) => change(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape') close();
              if (event.key === 'Enter') event.currentTarget.blur();
            }}
            style={{ fontSize: 18, colorScheme: 'dark' }}
            className="h-14 w-full rounded-2xl border border-white/25 bg-[#14161b]/60 pl-[3.25rem] pr-14 text-white outline-none backdrop-blur-xl transition-colors placeholder:text-white/80 hover:bg-[#14161b]/75 focus:border-white focus:bg-[#14161b]/80"
          />
          {open && (
            <button type="button" onClick={close} aria-label={t.close} className="absolute right-1.5 top-1.5 flex h-11 w-11 items-center justify-center rounded-xl text-white/85 active:bg-white/15">
              <X size={22} aria-hidden="true" />
            </button>
          )}
        </div>
      </header>

      {open && (
        <div className={cn('min-h-[70svh] pb-16', gutter)}>
          {failed && !entries ? (
            <div className="max-w-xl pt-4">
              <p className="text-lg leading-relaxed text-white/85">{t.failed}</p>
              <button type="button" onClick={load} className="mt-5 h-[3.25rem] rounded-full bg-white px-7 text-ink"><span className="text-lg font-semibold">{t.retry}</span></button>
            </div>
          ) : searching ? (
            <div className="max-w-4xl">
              <p aria-live="polite" className="pt-1 text-[17px] text-white/70">{entries ? (results.length ? t.count(results.length) : '') : t.loading}</p>
              {entries && !results.length && (
                <div className="pt-1">
                  <p className="text-xl font-semibold leading-snug">{t.none}</p>
                  <p className="mb-6 mt-2 text-[17px] leading-relaxed text-white/75">{t.hint}</p>
                  {topics}
                </div>
              )}
              <ul className="mt-1 divide-y divide-white/10">
                {results.slice(0, limit).map((entry) => (
                  <li key={entry.href}>
                    <LibraryLink href={entry.href} area="search" className="group flex items-start gap-4 py-4 outline-none active:opacity-70 focus-visible:ring-2 focus-visible:ring-white">
                      <span className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-[#1b1d23]">
                        {entry.image && <Image src={entry.image} alt="" fill sizes="80px" className="object-cover object-[50%_25%]" />}
                      </span>
                      <span className="min-w-0">
                        <span className="block text-lg font-semibold leading-snug text-pretty underline-offset-4 group-hover:underline">{entry.title}</span>
                        {entry.text && <span className="mt-1 line-clamp-2 block text-base leading-snug text-white/70">{entry.text}</span>}
                      </span>
                    </LibraryLink>
                  </li>
                ))}
              </ul>
              {results.length > limit && (
                <button type="button" onClick={() => setLimit((value) => value + PAGE * 2)} className="mt-5 h-[3.25rem] rounded-full border border-white/35 px-7 text-white transition-colors hover:bg-white/10">
                  <span className="text-lg font-semibold">{t.more}</span>
                </button>
              )}
            </div>
          ) : (
            <>
              <h2 className="mb-4 pt-1 text-xl font-semibold tracking-[-0.02em]">{t.topics}</h2>
              {topics}
              <h2 className="mb-2 mt-9 text-xl font-semibold tracking-[-0.02em]">{t.most}</h2>
              {suggested}
            </>
          )}
        </div>
      )}

      <div hidden={open}>{children}</div>
    </>
  );
}
