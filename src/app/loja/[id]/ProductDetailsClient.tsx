'use client';

import { useEffect } from 'react';
import BookPage from '../../../components/store/shop/BookPage';
import { useStoreCart } from '../../../components/store/shop/useStoreCart';
import { captureStoreEvent } from '../../../lib/analytics';
import type { AppLocale } from '../../../lib/locale-routing';
import type { Product } from '../../loja-online/data';

export default function ProductDetailsClient({ product, products, locale }: { product: Product; products: Product[]; locale: AppLocale }) {
    const { add, open, confirmation } = useStoreCart(locale);

    useEffect(() => {
        captureStoreEvent('store_product_viewed', {
            product_id: product.id,
            product_name: product.name,
            category: product.category || null,
            price: product.price,
            currency: product.currency,
            locale,
        });
    }, [product, locale]);

    return (
        <>
            <BookPage key={product.id} product={product} products={products} locale={locale} onAddToCart={(qty, variant) => add(product, 'product_page', qty, variant)} onAdd={(item) => add(item, 'product_card')} onOpen={open} />
            {confirmation}
        </>
    );
}
