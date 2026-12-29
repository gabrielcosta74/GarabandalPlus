import { BadgeCheck, Heart, MapPin, ShoppingBag, User } from 'lucide-react';

/** As cinco áreas da conta. `paths` são as páginas de cada uma. Os menus do site usam a mesma lista. */
export function accountAreas(isEn: boolean, quota: boolean) {
    const t = (pt: string, en: string) => (isEn ? en : pt);
    return [
        { label: t('Perfil', 'Profile'), icon: User, paths: [t('/account/profile', '/en/account/profile')] },
        // Quem nunca foi membro vai para a adesão.
        quota
            ? { label: t('Quota', 'Annual fee'), icon: BadgeCheck, paths: [t('/member/quota', '/en/member/quota')] }
            : { label: t('Ser membro', 'Become a member'), icon: BadgeCheck, paths: [t('/tornar-membro', '/en/become-member')] },
        { label: t('Peregrinações', 'Pilgrimages'), icon: MapPin, paths: [t('/peregrinacoes/minhas-inscricoes', '/en/my-registrations')] },
        { label: t('Compras', 'Purchases'), icon: ShoppingBag, paths: [t('/encomendas', '/en/orders'), t('/biblioteca', '/en/library')] },
        { label: t('Donativos', 'Donations'), icon: Heart, paths: [t('/member/donativos', '/en/member/donations')] },
    ];
}
