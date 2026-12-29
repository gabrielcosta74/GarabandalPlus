"use client";

import { useState } from 'react';
import Link from 'next/link';
import { Check, ChevronDown, Copy, ShoppingBag } from 'lucide-react';
import base from '../booking/booking.module.css';
import { Empty } from './AccountFrame';
import { longDate, money } from './format';
import s from './area.module.css';

export type Order = {
    order_ref: string;
    total_amount: number;
    currency: string;
    status: string;
    has_physical: boolean;
    has_digital?: boolean;
    shipping_status?: string | null;
    shipping_tracking?: string | null;
    shipped_at?: string | null;
    created_at: string;
    items: { product_id: string; name: string; qty: number; unit_price: number; total_price: number; is_physical?: boolean | null }[];
};

const is = (value: string | null | undefined, ...options: string[]) => options.includes((value || '').toLowerCase());

function CopyButton({ isEn, value, label }: { isEn: boolean; value: string; label: string }) {
    const [done, setDone] = useState(false);
    return (
        <button
            type="button"
            className={base.soft}
            onClick={() => navigator.clipboard.writeText(value).then(() => { setDone(true); setTimeout(() => setDone(false), 1800); }, () => {})}
        >
            {done ? <Check size={18} /> : <Copy size={18} />}
            <span aria-live="polite">{done ? (isEn ? 'Copied' : 'Copiado') : label}</span>
        </button>
    );
}

export function OrdersView({ isEn, orders }: { isEn: boolean; orders: Order[] }) {
    const t = (pt: string, en: string) => (isEn ? en : pt);
    const [open, setOpen] = useState<string | null>(null);

    if (!orders.length) {
        return (
            <Empty
                icon={ShoppingBag}
                title={t('Ainda não tens encomendas', 'You have no orders yet')}
                text={t('Quando comprares um livro, segues aqui a entrega.', 'When you buy a book, you can follow the delivery here.')}
                href={t('/loja', '/en/store')}
                action={t('Ver os livros', 'See the books')}
            />
        );
    }

    return (
        <div className={s.narrow}>
            {orders.map((order) => {
                const paid = is(order.status, 'paid', 'pago');
                const pending = is(order.status, 'pending', 'pendente');
                const shipped = is(order.shipping_status, 'enviado');
                const status = pending ? t('À espera do pagamento', 'Awaiting payment')
                    : !paid ? t('Não foi paga', 'Not paid')
                        : !order.has_physical ? t('Pronta na tua biblioteca', 'Ready in your library')
                            : shipped ? t('Enviada', 'Shipped') : t('A preparar o envio', 'Preparing your order');
                const expanded = open === order.order_ref;
                const [first, ...rest] = order.items;
                const steps = [
                    [t('Paga', 'Paid'), longDate(order.created_at, isEn), true],
                    [t('Em preparação', 'Being prepared'), shipped ? '' : t('Avisamos-te por email quando seguir', 'We will email you when it is on its way'), shipped],
                    [t('Enviada', 'Shipped'), shipped && order.shipped_at ? longDate(order.shipped_at, isEn) : '', shipped],
                ] as const;

                return (
                    <article key={order.order_ref} className={s.order}>
                        <button type="button" className={s.orderHead} aria-expanded={expanded} onClick={() => setOpen(expanded ? null : order.order_ref)}>
                            <div>
                                <b>{first?.name || t('Encomenda', 'Order')}{rest.length > 0 && t(` e mais ${rest.length}`, ` and ${rest.length} more`)}</b>
                                <small>{longDate(order.created_at, isEn)}<br /><span className={pending ? s.waiting : undefined}>{status}</span></small>
                            </div>
                            <span className={paid ? base.money : s.quiet}>{money(order.total_amount, isEn, order.currency || 'EUR')}</span>
                            <ChevronDown size={20} />
                        </button>
                        {expanded && (
                            <div className={s.orderBody}>
                                {paid && order.has_physical && (
                                    <ol className={base.plan}>
                                        {steps.map(([label, note, done], index) => (
                                            <li key={label} data-state={done ? 'paid' : index === 1 ? 'next' : 'ahead'}>
                                                <i aria-hidden>{done && <Check size={14} strokeWidth={3.5} />}</i>
                                                <div><b>{label}</b>{note && <small>{note}</small>}</div>
                                            </li>
                                        ))}
                                    </ol>
                                )}
                                <div className={s.rows}>
                                    {order.items.map((item) => (
                                        <div key={item.product_id}>
                                            <div>
                                                <b>{item.name}</b>
                                                <small>{[item.is_physical === false && t('Livro digital', 'Digital book'), item.qty > 1 && t(`${item.qty} exemplares`, `${item.qty} copies`)].filter(Boolean).join(' · ')}</small>
                                            </div>
                                            <span className={base.money}>{money(item.total_price, isEn, order.currency || 'EUR')}</span>
                                        </div>
                                    ))}
                                </div>
                                <div>
                                    {order.shipping_tracking && <p className="mb-3">{t('Código de seguimento', 'Tracking code')} <b className="font-semibold">{order.shipping_tracking}</b></p>}
                                    <div className={s.actions}>
                                        {paid && order.has_digital && <Link href={t('/biblioteca', '/en/library')} className={base.solid}>{t('Abrir a biblioteca', 'Open library')}</Link>}
                                        {order.shipping_tracking && <CopyButton isEn={isEn} value={order.shipping_tracking} label={t('Copiar código', 'Copy code')} />}
                                        <CopyButton isEn={isEn} value={order.order_ref} label={t('Copiar n.º da encomenda', 'Copy order number')} />
                                    </div>
                                </div>
                            </div>
                        )}
                    </article>
                );
            })}
        </div>
    );
}
