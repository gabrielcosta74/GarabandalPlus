import { format } from 'date-fns';
import { pt } from 'date-fns/locale';

const startOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();

export const formatListDate = (value: string | null) => {
    if (!value) return '';
    const date = new Date(value);
    const now = new Date();
    if (date.toDateString() === now.toDateString()) return date.toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' });
    return format(date, date.getFullYear() === now.getFullYear() ? 'd MMM' : 'd MMM yyyy', { locale: pt });
};

export const formatFullDate = (value: string | null) =>
    value ? new Date(value).toLocaleString('pt-PT', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';

/** Separadores da lista: Hoje, Ontem, Esta semana e depois por mês. */
export const dayGroup = (value: string | null) => {
    if (!value) return 'Sem data';
    const date = new Date(value);
    const days = Math.round((startOfDay(new Date()) - startOfDay(date)) / 86_400_000);
    if (days <= 0) return 'Hoje';
    if (days === 1) return 'Ontem';
    if (days < 7) return 'Esta semana';
    const month = date.toLocaleDateString('pt-PT', { month: 'long' });
    const name = month[0].toUpperCase() + month.slice(1);
    return date.getFullYear() === new Date().getFullYear() ? name : `${name} de ${date.getFullYear()}`;
};
