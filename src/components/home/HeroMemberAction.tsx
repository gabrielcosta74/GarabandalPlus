'use client';

import type { SiteLanguage } from '../../i18n';
import Link from 'next/link';
import { useAuth } from '../../contexts/AuthContext';
import { HERO_BUTTON } from './heroButton';

type HeroMemberActionProps = {
  locale: SiteLanguage;
  memberHref: string;
  becomeMemberHref: string;
};

export default function HeroMemberAction({ locale, memberHref, becomeMemberHref }: HeroMemberActionProps) {
  const { isAuthenticated, isMember, loading } = useAuth();
  const hasMemberAccess = !loading && isAuthenticated && isMember;

  return (
    <Link href={hasMemberAccess ? memberHref : becomeMemberHref} className={`${HERO_BUTTON} bg-white text-[#080808] hover:bg-white/85`}>
      {hasMemberAccess
        ? (locale === 'es' ? 'Mi área' : locale === 'en' ? 'Member area' : 'Área de membro')
        : (locale === 'es' ? 'Hazte miembro' : locale === 'en' ? <><span className="sm:hidden">Join us</span><span className="max-sm:hidden">Become a member</span></> : 'Ser membro')}
    </Link>
  );
}
