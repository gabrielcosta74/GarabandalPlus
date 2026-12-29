import { describe, expect, it, vi } from 'vitest';

import products from './fixtures/store-products.json';

vi.mock('../lib/supabase', () => {
  const rows = products.pt.map((p) => ({
    ...p, product_id: p.id, image_url: p.image, is_physical: p.isPhysical, is_active: true,
    name_en: products.en.find((e) => e.id === p.id)?.name,
  }));
  const query = (ids: string[]) => ({ eq: async () => ({ data: rows.filter((r) => ids.includes(r.product_id)) }) });
  return { supabaseServer: { from: () => ({ select: () => ({ in: (_: string, ids: string[]) => query(ids) }) }) } };
});
vi.mock('../app/loja/[id]/product', () => ({
  fetchProductForPage: async (id: string) => {
    const product = products.en.find((p) => p.id === id);
    return product ? { ...product, name_pt: products.pt.find((p) => p.id === id)?.name } : null;
  },
}));

const layouts = {
  pt: () => import('../app/loja/[id]/layout'),
  en: () => import('../app/en/store/[id]/layout'),
};

const structuredData = (node: any): any[] => {
  if (Array.isArray(node)) return node.flatMap(structuredData);
  const html = node?.props?.dangerouslySetInnerHTML?.__html;
  return html ? [JSON.parse(html)] : node?.props ? structuredData(node.props.children) : [];
};

describe.each(['pt', 'en'] as const)('product pages in %s', (locale) => {
  const seen = { titles: new Set<string>(), descriptions: new Set<string>() };

  it.each(products.pt.map((p) => p.id))('%s has its own title, description and euro price', async (id) => {
    const layout = await layouts[locale]();
    const props = { params: Promise.resolve({ id }), children: null };
    const meta: any = await layout.generateMetadata(props);
    const title = meta.title.absolute as string;

    expect(title.length).toBeLessThanOrEqual(65);
    expect(meta.description.length).toBeGreaterThan(100);
    expect(meta.description.length).toBeLessThanOrEqual(158);
    expect(seen.titles.has(title) || seen.descriptions.has(meta.description)).toBe(false);
    seen.titles.add(title);
    seen.descriptions.add(meta.description);

    const data = structuredData(await layout.default(props));
    const product = data.find((d) => d.offers);
    expect(product.offers.priceCurrency).toBe('EUR');
    expect(Number(product.offers.price)).toBe(products.pt.find((p) => p.id === id)!.price);
    // Só o livro em papel ainda não tem páginas de amostra.
    if (id !== '200000048' && product.image) expect(product.image.length).toBe(5);
    expect(data.some((d) => d['@type'] === 'BreadcrumbList')).toBe(true);
  });
});

it('points both languages of a product at the same two addresses', async () => {
  for (const { id } of products.pt) {
    const props = { params: Promise.resolve({ id }), children: null };
    const pt: any = await (await layouts.pt()).generateMetadata(props);
    const en: any = await (await layouts.en()).generateMetadata(props);
    expect(pt.alternates.languages.en).toBe(en.alternates.canonical);
    expect(en.alternates.languages['pt-PT']).toBe(pt.alternates.canonical);
  }
});
