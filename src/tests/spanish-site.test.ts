import { describe, expect, it } from 'vitest';
import { localeSwitchHref } from '../lib/i18n/locale-switch';
import { spanishProductPath, workOf, arrangeProducts, spanishShelf } from '../components/store/shop/content';
import { FLOW_COPY } from '../components/donations/flow/copy';
import { CHECKOUT_COPY } from '../components/store/shop/checkoutCopy';
import { sectionLanguages } from '../lib/content/public-seo';

describe('Spanish site', () => {
  it.each([
    ['/ensinamentos', '/es/ensenanzas'], ['/en/messages', '/es/mensajes'],
    ['/en/garabandal', '/es/garabandal'], ['/loja-online/checkout', '/es/tienda/checkout'],
    ['/en/pilgrimages', '/es/peregrinaciones'], ['/intencoes', '/es/intenciones'],
  ])('links %s to %s', (source, target) => {
    expect(localeSwitchHref(source, 'es')).toBe(target);
    expect(localeSwitchHref(target, source.startsWith('/en/') ? 'en' : 'pt')).toBe(source);
  });

  it('keeps stable edition identifiers', () => {
    expect(spanishProductPath('200000057')).toBe('/es/tienda/200000057-guia-del-peregrino');
    expect(spanishProductPath('978-989-33-8094--9')).toContain('978-989-33-8094--9-');
    expect(sectionLanguages('store').es).toMatch(/\/es\/tienda$/);
  });

  it('keeps the three editions of the diary separate on one shelf', () => {
    const ids = ['978-989-33-8094--9', '200000059', '200000061'];
    const books = ids.map(id => ({ id })) as Parameters<typeof arrangeProducts>[0];
    const shelf = arrangeProducts(books);
    expect(shelf.digital).toHaveLength(1);
    expect(shelf.others).toEqual([]);
    expect(shelf.digital[0].editions).toEqual({ pt: books[0], en: books[1], es: books[2] });
    expect(workOf(ids[2])).toEqual({ key: 'diario', edition: 'es' });
    expect(spanishShelf.editions.es).toBe('Español');
    expect(spanishProductPath(ids[2])).toBe('/es/tienda/200000061-diario-de-conchita');
  });

  it('preserves payment method IDs and validation keys', () => {
    expect(Object.keys(FLOW_COPY.es.payment.methods)).toEqual(Object.keys(FLOW_COPY.pt.payment.methods));
    expect(Object.keys(CHECKOUT_COPY.es.errors)).toEqual(Object.keys(CHECKOUT_COPY.pt.errors));
  });
});
