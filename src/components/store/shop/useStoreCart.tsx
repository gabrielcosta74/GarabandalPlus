'use client';

import { useCallback, useEffect, useState } from 'react';
import { loadCart, saveCart, type CartItem, type Product } from '../../../app/loja-online/data';
import { captureStoreEvent } from '../../../lib/analytics';
import type { AppLocale } from '../../../lib/locale-routing';
import { getStoreCheckoutPath } from '../../../lib/store-i18n';
import AddedToCart from './AddedToCart';
import type { Variant } from './BookPage';
import { useSiteLocale } from '../../../contexts/LocaleContext';
import { COPY, spanishShelf, workOf } from './content';

const countItems = (items: CartItem[]) => items.reduce((sum, item) => sum + item.qty, 0);

/** O carrinho das páginas da loja: guarda, conta, regista e mostra a confirmação. */
export function useStoreCart(locale: AppLocale) {
    const [added, setAdded] = useState<Product | null>(null);
    const [count, setCount] = useState(0);
    const close = useCallback(() => setAdded(null), []);

    useEffect(() => {
        const refresh = () => setCount(countItems(loadCart()));
        refresh();
        window.addEventListener('cart:updated', refresh);
        window.addEventListener('storage', refresh);
        return () => {
            window.removeEventListener('cart:updated', refresh);
            window.removeEventListener('storage', refresh);
        };
    }, []);

    const add = (product: Product, source: 'product_card' | 'product_page', qty = 1, variant?: Variant) => {
        const items = loadCart() as Array<CartItem & { variantId?: string; variantName?: string }>;
        const same = (item: (typeof items)[number]) => item.id === product.id && item.variantId === variant?.sku;
        const next = items.some(same)
            ? items.map((item) => (same(item) ? { ...item, qty: item.qty + qty } : item))
            : [...items, { id: product.id, qty, ...(variant && { variantId: variant.sku, variantName: variant.name }) }];
        saveCart(next);
        setCount(countItems(next));
        setAdded(product);
        captureStoreEvent('store_add_to_cart', {
            product_id: product.id,
            product_name: product.name,
            category: product.category || null,
            price: product.price,
            quantity: qty,
            variant: variant?.name || null,
            locale,
            source,
        });
    };

    const open = (product: Product) => {
        captureStoreEvent('store_product_clicked', {
            product_id: product.id,
            product_name: product.name,
            category: product.category || null,
            price: product.price,
            locale,
        });
    };

    const copy = useSiteLocale().locale === 'es' ? spanishShelf : COPY[locale === 'en' ? 'en' : 'pt'];
    const work = added && workOf(added.id);
    const title = work ? copy.works[work.key].title + ' · ' + (added?.id === '200000057' ? copy.page.bilingual : copy.editions[work.edition]) : added?.name ?? '';
    const confirmation = <AddedToCart product={added} title={title} cartCount={count} checkoutHref={getStoreCheckoutPath(locale)} locale={locale} onClose={close} />;

    return { add, open, confirmation };
}
