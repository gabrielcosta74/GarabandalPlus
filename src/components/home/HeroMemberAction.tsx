'use client';

import Link from 'next/link';
import { useAuth } from '../../contexts/AuthContext';
import { HERO_BUTTON } from './heroButton';

type HeroMemberActionProps = {
  locale: 'pt' | 'en';
  memberHref: string;
  becomeMemberHref: string;
};

export default function HeroMemberAction({ locale, memberHref, becomeMemberHref }: HeroMemberActionProps) {
  const { isAuthenticated, isMember, loading } = useAuth();
  const hasMemberAccess = !loading && isAuthenticated && isMember;

  return (
    <Link href={hasMemberAccess ? memberHref : becomeMemberHref} className={`${HERO_BUTTON} bg-white text-[#080808] hover:bg-white/85`}>
      {hasMemberAccess
        ? (locale === 'en' ? 'Member area' : 'Área de membro')
        : (locale === 'en' ? <><span className="sm:hidden">Join us</span><span className="max-sm:hidden">Become a member</span></> : 'Ser membro')}
    </Link>
  );
}
