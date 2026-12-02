/** Destinos internos que uma notificação pode abrir na app móvel. */
export const PUSH_DESTINATIONS = [
    { value: '/', label: 'Início' },
    { value: '/pray', label: 'Rezar' },
    { value: '/prayer/daily', label: 'Oração do dia' },
    { value: '/explore', label: 'Explorar' },
    { value: '/pilgrimages', label: 'Peregrinações' },
    { value: '/support', label: 'Apoiar' },
    { value: '/profile', label: 'Perfil' },
    { value: '/pray/rosary', label: 'Terço' },
    { value: '/pray/novenas', label: 'Novenas' },
    { value: '/community', label: 'Comunidade' },
    { value: '/intentions', label: 'Pedidos de oração' },
    // A app abre o Hoje e a partilha da app (as versões antigas só o Hoje).
    { value: '/share-app', label: 'Partilhar a app' },
] as const;

/** A quem vai um envio: todos, só quem tem conta, ou só telefones sem conta. */
export const PUSH_TARGETS = [
    { value: 'all_push_enabled', label: 'Todos' },
    { value: 'accounts', label: 'Só quem tem conta' },
    { value: 'guests', label: 'Só quem não tem conta' },
] as const;

/** Nos convidados, abrir o painel de conta por este motivo (1 por semana, 3 no total). */
export const PUSH_ACCOUNT_REASONS = [
    { value: '', label: 'Não pedir conta' },
    { value: 'novena', label: 'Pedir conta: novena' },
    { value: 'community', label: 'Pedir conta: comunidade' },
    { value: 'streak', label: 'Pedir conta: dias de oração' },
] as const;

export function isAllowedPushDestination(value: string): boolean {
    return PUSH_DESTINATIONS.some((destination) => destination.value === value);
}
