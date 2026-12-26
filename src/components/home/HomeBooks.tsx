import Image from 'next/image';
import { getTranslations } from '../../i18n';
import { buildProductPath } from '../../lib/slug';
import { localizeStoreProductText } from '../../lib/store-i18n';
import { GUTTER } from '../library/LibraryCards';
import { LibraryLink } from '../library/LibraryLink';
import { LibraryRail } from '../library/LibraryRail';

export type HomeProduct = { id: string; name: string; name_en?: string | null; price: number; image: string };

const ENGLISH = /\((?:ingl[eê]s|english)\)/i;

/** Os livros da loja, com os do idioma da página primeiro. */
export default function HomeBooks({ products, locale }: { products: HomeProduct[]; locale: 'pt' | 'en' }) {
  if (!products.length) return null;
  const isEn = locale === 'en';
  const price = new Intl.NumberFormat(isEn ? 'en-IE' : 'pt-PT', { style: 'currency', currency: 'EUR' });
  const own = (product: HomeProduct) => ENGLISH.test(product.name) === isEn;
  const ordered = [...products.filter(own), ...products.filter((product) => !own(product))]
    .map((product) => ({ ...product, name: localizeStoreProductText(product, locale).name }));

  return (
    <div className="bg-white pb-8 text-ink lg:pb-16">
      <LibraryRail
        id="livros"
        title={isEn ? 'Books' : 'Livros'}
        gutter={GUTTER}
        tone="light"
        guide="line"
        event="home_clicked"
        allHref={getTranslations(locale).urls.store}
        labels={{ all: isEn ? 'See the store' : 'Ver a loja', previous: isEn ? 'Previous' : 'Anteriores', next: isEn ? 'Next' : 'Seguintes' }}
      >
        {ordered.map((product) => (
          <LibraryLink key={product.id} href={buildProductPath(product.id, product.name, locale)} area="book" event="home_clicked" className="group block w-[8.75rem] shrink-0 snap-start rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand lg:w-[12.5rem]">
            <span className="relative block aspect-[4/5] overflow-hidden rounded-xl bg-paper">
              <Image src={product.image} alt="" fill sizes="(max-width: 1023px) 140px, 200px" className="object-cover" />
            </span>
            <span className="mt-2.5 line-clamp-3 text-base font-semibold leading-snug underline-offset-4 group-hover:underline lg:text-[17px]">{product.name.replace(/^(?:Livro|Book)\s+-\s+|\s+-\s+PDF$/gi, '')}</span>
            <span className="mt-0.5 block text-base text-muted">{price.format(product.price)}</span>
          </LibraryLink>
        ))}
      </LibraryRail>
    </div>
  );
}
