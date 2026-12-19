'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { SectionHeader, Section } from '../../home/ui';
import { formatAmount, type DonationCopy } from './content';

type AuctionItem = {
    id: string;
    title: string;
    images: string[] | null;
    starting_price: number;
    current_bid: number | null;
    ends_at: string;
    status: string;
};

/** Só aparece quando há leilões ativos. Os preços vêm em cêntimos. */
export default function AuctionItems({ copy, isEn }: { copy: DonationCopy; isEn: boolean }) {
    const [items, setItems] = useState<AuctionItem[]>([]);

    useEffect(() => {
        fetch('/api/auction/items')
            .then((res) => (res.ok ? res.json() : { items: [] }))
            .then((data: { items?: AuctionItem[] }) => {
                setItems((data.items || []).filter((item) => item.status === 'active' && new Date(item.ends_at) > new Date()));
            })
            .catch((error) => console.error('[AuctionItems] Failed to load items:', error));
    }, []);

    if (items.length === 0) return null;

    return (
        <Section labelledBy="donation-auction">
            <SectionHeader id="donation-auction" title={copy.auction.title} description={copy.auction.text} />
            <ul className="grid gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
                {items.map((item) => (
                    <li key={item.id}>
                        <Link href={`/leilao/${item.id}`} className="group block rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand">
                            <div className="relative aspect-[4/5] overflow-hidden rounded-2xl bg-paper">
                                {item.images?.[0] && (
                                    <Image src={item.images[0]} alt="" fill sizes="(min-width: 1024px) 360px, (min-width: 640px) 50vw, 100vw" className="object-cover transition-transform duration-700 ease-out motion-safe:group-hover:scale-[1.03]" />
                                )}
                            </div>
                            <h3 className="mt-5 text-lg font-semibold leading-snug tracking-[-0.015em] text-ink underline-offset-4 group-hover:underline">{item.title}</h3>
                            <p className="mt-2 text-[15px] text-muted">
                                {item.current_bid ? copy.auction.current : copy.auction.start}{' '}
                                <span className="font-semibold text-ink tabular-nums">{formatAmount((item.current_bid || item.starting_price) / 100, isEn)}</span>
                            </p>
                            <p className="mt-1 text-[15px] text-muted">
                                {copy.auction.ends} {new Date(item.ends_at).toLocaleDateString(isEn ? 'en-GB' : 'pt-PT', { day: 'numeric', month: 'long' })}
                            </p>
                        </Link>
                    </li>
                ))}
            </ul>
        </Section>
    );
}
