import Image from 'next/image';
import { siteTranslations, type SiteLanguage } from '../../i18n';
import { spanishProductPath, spanishShelf, workOf } from '../store/shop/content';
import { buildProductPath } from '../../lib/slug';
import { localizeStoreProductText } from '../../lib/store-i18n';
import { GUTTER } from '../library/LibraryCards';
import { LibraryLink } from '../library/LibraryLink';
import { LibraryRail } from '../library/LibraryRail';

export type HomeProduct = { id: string; name: string; name_en?: string | null; price: number; image: string };

function bookTitle(product: HomeProduct, locale: SiteLanguage) {
  const work = locale === 'es' && workOf(product.id);
  if (work) {
    const edition = product.id === '200000057' ? 'español y portugués' : spanishShelf.editions[work.edition].toLowerCase();
    return spanishShelf.works[work.key].title + ' (' + edition + ')';
  }
  return product.name.replace(/^(?:Livro|Book)\s+-\s+|\s+-\s+PDF$/gi, '');
}

const ENGLISH = /\((?:ingl[eê]s|english)\)/i;

/** Os livros da loja, com os do idioma da página primeiro. */
export default function HomeBooks({ products, locale }: { products: HomeProduct[]; locale: SiteLanguage }) {
  if (!products.length) return null;
  const isEn = locale === 'en';
  const price = new Intl.NumberFormat({ pt: 'pt-PT', en: 'en-IE', es: 'es-ES' }[locale], { style: 'currency', currency: 'EUR' });
  const storeLocale = locale === 'es' ? 'pt' : locale;
  const own = (product: HomeProduct) => locale === 'es' ? (workOf(product.id)?.edition === 'es' || product.id === '200000057') : ENGLISH.test(product.name) === isEn;
  const ordered = [...products.filter(own), ...products.filter((product) => !own(product))]
    .map((product) => ({ ...product, name: localizeStoreProductText(product, storeLocale).name }));

  return (
    <div className="bg-white pb-8 text-ink lg:pb-16">
      <LibraryRail
        id="livros"
        title={{ pt: 'Livros', en: 'Books', es: 'Libros' }[locale]}
        gutter={GUTTER}
        tone="light"
        guide="line"
        event="home_clicked"
        allHref={siteTranslations[locale].urls.store}
        labels={{ all: { pt: 'Ver a loja', en: 'See the store', es: 'Ver la tienda' }[locale], previous: { pt: 'Anteriores', en: 'Previous', es: 'Anteriores' }[locale], next: { pt: 'Seguintes', en: 'Next', es: 'Siguientes' }[locale] }}
      >
        {ordered.map((product) => (
          <LibraryLink key={product.id} href={locale === 'es' ? spanishProductPath(product.id) : buildProductPath(product.id, product.name, storeLocale)} area="book" event="home_clicked" className="group block w-[8.75rem] shrink-0 snap-start rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand lg:w-[12.5rem]">
            <span className="relative block aspect-[4/5] overflow-hidden rounded-xl bg-paper">
              <Image src={product.image} alt="" fill sizes="(max-width: 1023px) 140px, 200px" className="object-cover" />
            </span>
            <span className="mt-2.5 line-clamp-3 text-base font-semibold leading-snug underline-offset-4 group-hover:underline lg:text-[17px]">{bookTitle(product, locale)}</span>
            <span className="mt-0.5 block text-base text-muted">{price.format(product.price)}</span>
          </LibraryLink>
        ))}
      </LibraryRail>
    </div>
  );
}
