'use client';

import { useEffect, useState } from 'react';
import StoreShelf from '../../components/store/shop/StoreShelf';
import { useStoreCart } from '../../components/store/shop/useStoreCart';
import type { AppLocale } from '../../lib/locale-routing';
import type { Product } from '../loja-online/data';

export default function StorePageClient({ initialProducts, initialLocale: locale }: { initialProducts: Product[]; initialLocale: AppLocale }) {
    const [products, setProducts] = useState(initialProducts);
    const { add, open, confirmation } = useStoreCart(locale);

    // O servidor já entrega os livros; só se falhou é que o navegador os vai buscar.
    useEffect(() => {
        if (initialProducts.length > 0) return;
        const controller = new AbortController();
        fetch(`/api/store/products?includeVariants=0&locale=${locale}`, { cache: 'no-store', signal: controller.signal })
            .then((response) => {
                if (!response.ok) throw new Error(`Store products request failed: ${response.status}`);
                return response.json();
            })
            .then((data) => setProducts(data.products || []))
            .catch((error) => { if (!controller.signal.aborted) console.error('Failed to load products:', error); });
        return () => controller.abort();
    }, [initialProducts, locale]);

    return (
        <>
            <StoreShelf products={products} locale={locale} onAdd={(product) => add(product, 'product_card')} onOpen={open} />
            {confirmation}
        </>
    );
}
