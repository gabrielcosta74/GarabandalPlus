"use client";

import { useState } from 'react';
import { BookOpen, Download, Search } from 'lucide-react';
import base from '../booking/booking.module.css';
import { Empty } from './AccountFrame';
import { longDate } from './format';
import s from './area.module.css';

export type LibraryItem = {
    id: string;
    downloadUrl?: string | null;
    createdAt: string;
    lastPurchasedAt?: string;
    product: { name: string; image: string };
};

const plain = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export function LibraryView({ isEn, items }: { isEn: boolean; items: LibraryItem[] }) {
    const t = (pt: string, en: string) => (isEn ? en : pt);
    const [query, setQuery] = useState('');
    const found = items.filter((item) => plain(item.product.name).includes(plain(query.trim())));

    if (!items.length) {
        return (
            <Empty
                icon={BookOpen}
                title={t('A tua biblioteca está vazia', 'Your library is empty')}
                text={t('Os livros digitais que comprares ficam aqui para leres quando quiseres.', 'The digital books you buy stay here, to read whenever you like.')}
                href={t('/loja', '/en/store')}
                action={t('Ver os livros', 'See the books')}
            />
        );
    }

    return (
        <>
            {/* Com poucos livros, procurar só ocupa espaço. */}
            {items.length > 6 && (
                <label className={s.search}>
                    <Search size={20} aria-hidden />
                    <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t('Procurar um livro', 'Find a book')} aria-label={t('Procurar um livro', 'Find a book')} />
                </label>
            )}
            {!found.length && <p className={s.quiet}>{t('Nenhum livro com esse nome.', 'No book by that name.')}</p>}
            <ul className={s.books}>
                {found.map((item) => (
                    <li key={item.id}>
                        <span className={s.cover}>
                            {item.product.image
                                // eslint-disable-next-line @next/next/no-img-element
                                ? <img src={item.product.image} alt="" loading="lazy" />
                                : <BookOpen size={34} strokeWidth={1.4} aria-hidden />}
                        </span>
                        <b>{item.product.name}</b>
                        <small>{t('Comprado a', 'Bought on')} {longDate(item.lastPurchasedAt || item.createdAt, isEn)}</small>
                        {item.downloadUrl
                            ? <a href={item.downloadUrl} target="_blank" rel="noreferrer" className={base.solid} aria-label={`${t('Descarregar', 'Download')} ${item.product.name}`}><Download size={18} />{t('Descarregar', 'Download')}</a>
                            : <span className={s.quiet}>{t('Indisponível agora', 'Unavailable for now')}</span>}
                    </li>
                ))}
            </ul>
        </>
    );
}
