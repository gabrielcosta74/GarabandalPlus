import { caminhoMariano, italiaMedjugorje, type SatelliteRoute } from '../components/pilgrimage/cinema/satellite/routes';
import { getPilgrimageCover } from './pilgrimage-covers';
import { getCivilDateTimestamp, parseCivilDate, todayCivilTimestamp } from './utils';

type Locale = 'pt' | 'en' | 'es';

export type HomePilgrimage = {
  id: string;
  slug: string;
  title: string;
  title_en?: string | null;
  start_date: string;
  end_date?: string | null;
  registration_deadline?: string | null;
  status?: string | null;
  cover_image?: string | null;
  cover_image_en?: string | null;
  itinerary_summary?: string | null;
  itinerary_summary_en?: string | null;
  total_vacancies?: number | null;
  confirmed_pax?: number | null;
  effective_vacancies?: number | null;
};

/** A que fica em grande na página de início, enquanto tiver lugares. Depois passa a ser a próxima. */
const FEATURED_SLUG = 'peregrinacao-mariana-2027';

/** Só para uma peregrinação ainda sem cartaz no admin. */
const NO_POSTER = '/images/pilgrimages/garabandal-aldeia-900.webp';

const spanishTitles: Record<string, string> = {
  [FEATURED_SLUG]: 'Camino Mariano',
  'italia-medjugorje-abril-2027': 'Italia y Medjugorje',
};
const spanishPlaces: Record<string, string> = { Paris: 'París', Assis: 'Asís', Cássia: 'Casia', Perúgia: 'Perugia', Loiola: 'Loyola' };

const SCENES: Record<string, { route: SatelliteRoute; text: Record<Locale, string> }> = {
  [FEATURED_SLUG]: {
    route: caminhoMariano,
    text: { es: 'De Lisboa a París, pasando por Fátima, Garabandal y Lourdes.', pt: 'De Lisboa a Paris, com Fátima, Garabandal e Lourdes.', en: 'From Lisbon to Paris, with Fátima, Garabandal and Lourdes.' },
  },
  'italia-medjugorje-abril-2027': {
    route: italiaMedjugorje,
    text: { es: 'De Roma a Medjugorje, pasando por Asís y San Giovanni Rotondo.', pt: 'De Roma a Medjugorje, com Assis e San Giovanni Rotondo.', en: 'From Rome to Medjugorje, with Assisi and San Giovanni Rotondo.' },
  },
};

/** «Peregrinação a Garabandal - Caminho Mariano - Outubro 2027» fica «Caminho Mariano»: a data vai à parte. */
export function shortPilgrimageTitle(title: string): string {
  const parts = title.split(/\s+[-–—]\s+/).map((part) => part.trim()).filter(Boolean);
  if (parts.length > 1 && /\b20\d\d\b/.test(parts[parts.length - 1])) parts.pop();
  const last = parts[parts.length - 1] ?? title;
  return last.replace(/^(?:Peregrinação (?:a|ao|à)|Pilgrimage to)\s+/i, '');
}

export function pilgrimageDates(start: string, end: string | null | undefined, locale: Locale): string {
  const tag = locale === 'es' ? 'es-ES' : locale === 'en' ? 'en-GB' : 'pt-PT';
  const from = parseCivilDate(start);
  const full = (date: Date) => date.toLocaleDateString(tag, { day: 'numeric', month: 'long', year: 'numeric' });
  if (!end) return full(from);
  const to = parseCivilDate(end);
  const sameYear = from.getFullYear() === to.getFullYear();
  if (sameYear && from.getMonth() === to.getMonth() && from.getDate() === to.getDate()) return full(from);
  const first = sameYear && from.getMonth() === to.getMonth()
    ? String(from.getDate())
    : sameYear ? from.toLocaleDateString(tag, { day: 'numeric', month: 'long' }) : full(from);
  return `${first} ${locale === 'en' ? 'to' : 'a'} ${full(to)}`;
}

const seatsLeft = (p: HomePilgrimage) =>
  p.effective_vacancies ?? (p.total_vacancies == null ? null : p.total_vacancies - (p.confirmed_pax ?? 0));

const isFull = (p: HomePilgrimage) => {
  if (p.status === 'full' || p.status === 'closed') return true;
  const left = seatsLeft(p);
  return left !== null && left <= 0;
};

/** Nem número nem percentagem de vagas (pedido do Gabriel, 2026-12-26): só quando já não há lugar. */
function availability(p: HomePilgrimage, locale: Locale): string | null {
  if (isFull(p)) return locale === 'es' ? 'Plazas agotadas' : locale === 'en' ? 'Sold out' : 'Esgotada';
  if (p.status === 'waitlist') return locale === 'en' ? 'Waiting list' : 'Lista de espera';
  return null;
}

/**
 * Aviso de que esgota depressa, sem números. Só aparece quando é verdade: pelo
 * menos metade dos lugares ocupada, com as inscrições abertas.
 */
function urgency(p: HomePilgrimage, locale: Locale): string | null {
  const left = seatsLeft(p);
  const total = p.total_vacancies ?? 0;
  if (p.status !== 'open' || isFull(p) || left === null || total <= 0 || left > total / 2) return null;
  if (left <= 6) return locale === 'es' ? 'Últimas plazas disponibles' : locale === 'en' ? 'Last places available' : 'Últimos lugares disponíveis';
  return locale === 'es' ? 'Quedan pocas plazas' : locale === 'en' ? 'Limited places, filling up fast' : 'Lugares limitados, a esgotar rápido';
}

/** Fecho das inscrições, enquanto ainda não passou. */
function closingDate(p: HomePilgrimage, locale: Locale, today: number): string | null {
  if (p.status !== 'open' || isFull(p) || !p.registration_deadline) return null;
  return getCivilDateTimestamp(p.registration_deadline) >= today ? pilgrimageDates(p.registration_deadline, null, locale) : null;
}

/** Só as que ainda não começaram: a em destaque e as outras, por data. */
export function homePilgrimages(list: HomePilgrimage[], locale: Locale, today = todayCivilTimestamp()) {
  const upcoming = list
    .filter((p) => getCivilDateTimestamp(p.start_date) >= today)
    .sort((a, b) => getCivilDateTimestamp(a.start_date) - getCivilDateTimestamp(b.start_date));
  const open = upcoming.filter((p) => !isFull(p));
  const featured = open.find((p) => p.slug === FEATURED_SLUG) ?? open[0] ?? upcoming[0];
  if (!featured) return null;

  const view = (p: HomePilgrimage) => {
    const isEn = locale === 'en';
    const scene = SCENES[p.slug];
    return {
      id: p.id,
      slug: p.slug,
      title: (locale === 'es' && spanishTitles[p.slug]) || shortPilgrimageTitle((isEn && p.title_en) || p.title),
      dates: pilgrimageDates(p.start_date, p.end_date, locale),
      availability: availability(p, locale),
      urgency: urgency(p, locale),
      closes: closingDate(p, locale, today),
      // O cartaz oficial, no idioma da página (o mesmo da página da peregrinação).
      poster: getPilgrimageCover(p, isEn ? 'en' : 'pt').src ?? NO_POSTER,
      text: scene?.text[locale] || (isEn && p.itinerary_summary_en) || p.itinerary_summary || null,
      // O aeroporto não é um lugar de peregrinação.
      stops: (scene?.route.places ?? []).filter((place) => place.photo !== 'lisboa').map((place) => ({
        name: (locale === 'es' && spanishPlaces[place.name]) || (isEn && place.nameEn) || place.name,
        photo: `${scene.route.base}/fotos/${place.photo}.webp`,
      })),
    };
  };
  return { featured: view(featured), others: upcoming.filter((p) => p !== featured).slice(0, 3).map(view) };
}
