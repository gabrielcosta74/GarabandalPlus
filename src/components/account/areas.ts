import { BadgeCheck, Heart, MapPin, ShoppingBag, User } from 'lucide-react';

/** As cinco áreas da conta. `paths` são as páginas de cada uma. Os menus do site usam a mesma lista. */
export function accountAreas(isEn: boolean, quota: boolean, isEs = false) {
    const t = (pt: string, en: string, es: string) => isEs ? es : isEn ? en : pt;
    return [
        { label: t('Perfil', 'Profile', 'Perfil'), icon: User, paths: [t('/account/profile', '/en/account/profile', '/es/account/profile')] },
        // Quem nunca foi membro vai para a adesão.
        quota
            ? { label: t('Quota', 'Annual fee', 'Cuota'), icon: BadgeCheck, paths: [t('/member/quota', '/en/member/quota', '/es/member/quota')] }
            : { label: t('Ser membro', 'Become a member', 'Hazte miembro'), icon: BadgeCheck, paths: [t('/tornar-membro', '/en/become-member', '/es/hazte-miembro')] },
        { label: t('Peregrinações', 'Pilgrimages', 'Peregrinaciones'), icon: MapPin, paths: [t('/peregrinacoes/minhas-inscricoes', '/en/my-registrations', '/es/mis-inscripciones')] },
        { label: t('Compras', 'Purchases', 'Compras'), icon: ShoppingBag, paths: [t('/encomendas', '/en/orders', '/es/mis-pedidos'), t('/biblioteca', '/en/library', '/es/member/biblioteca')] },
        { label: t('Donativos', 'Donations', 'Donativos'), icon: Heart, paths: [t('/member/donativos', '/en/member/donations', '/es/member/donativos')] },
    ];
}
