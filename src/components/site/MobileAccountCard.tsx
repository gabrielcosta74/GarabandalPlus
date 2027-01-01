'use client';

import { useSiteLocale } from '../../contexts/LocaleContext';
import Image from 'next/image';
import Link from 'next/link';
import { ChevronRight, User } from 'lucide-react';
import { useRenewalInvite } from '../../lib/quota-autopay-client';
import type { QuotaMember } from '../../lib/quota-view';
import { cn } from '../../lib/utils';
import { quotaInvite } from '../membership/quota/QuotaHero';

export type MenuMember = QuotaMember & { nome?: string | null; avatar_url?: string | null };

export function AccountPhoto({ photo, initial, className }: { photo?: string | null; initial: string; className: string }) {
  return (
    <span aria-hidden="true" className={cn('flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-ink font-semibold uppercase text-white', className)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {photo ? <img src={photo} alt="" className="h-full w-full object-cover" /> : initial}
    </span>
  );
}

const TITLE = 'line-clamp-2 text-[22px] font-semibold leading-tight tracking-[-0.03em] text-ink';
const PILL = 'flex h-11 shrink-0 items-center rounded-full px-5 text-base font-semibold';

/** O topo do menu: a pessoa e, quando é altura, o convite para a quota. */
export default function MobileAccountCard({ isEn, pathname, user, member, onPick }: {
  isEn: boolean;
  pathname: string | null;
  user: { email?: string | null } | null;
  member: MenuMember | null;
  onPick: (target: string) => void;
}) {
    const isEs = useSiteLocale().locale === 'es';
  const t = (pt: string, en: string, es: string) => isEs ? es : isEn ? en : pt;
  // Quem nunca foi membro já tem o cartão «Ser membro» mais abaixo. Sem os dados do membro, não se afirma nada.
  const invite = useRenewalInvite(user && member ? quotaInvite(member, isEn, undefined, isEs) : null);

  if (!user) {
    return (
      <Link href={t('/login', '/en/login', '/es/login')} onClick={() => onPick('login')} className="mb-5 flex items-center gap-4 active:opacity-60">
        <span aria-hidden="true" className="flex size-16 shrink-0 items-center justify-center rounded-full bg-paper text-ink"><User size={26} strokeWidth={1.7} /></span>
        <span className="min-w-0 flex-1">
          <span className={TITLE}>{t('A tua conta', 'Your account', 'Tu cuenta')}</span>
        </span>
        <span className={cn(PILL, 'bg-ink text-white')}>{t('Entrar', 'Sign in', 'Entrar')}</span>
      </Link>
    );
  }

  const profile = t('/account/profile', '/en/account/profile', '/es/account/profile');
  return (
    <div className="mb-5">
      <Link href={profile} onClick={() => onPick('profile')} aria-current={pathname === profile ? 'page' : undefined} className="flex items-center gap-4 active:opacity-60">
        <AccountPhoto photo={member?.avatar_url} initial={(member?.nome || user.email || '?').trim().charAt(0)} className="size-16 text-2xl" />
        <span className="min-w-0 flex-1">
          <span className={TITLE}>{member?.nome?.trim() || t('A tua conta', 'Your account', 'Tu cuenta')}</span>
          <span className="mt-0.5 block text-base text-slate-600">{t('Ver a tua conta', 'View your account', 'Ver tu cuenta')}</span>
        </span>
        <ChevronRight size={22} className="shrink-0 text-slate-400" aria-hidden="true" />
      </Link>
      {invite && invite.kind !== 'first' && (
        <Link href={invite.href} onClick={() => onPick('quota')} className="relative isolate mt-5 flex min-h-[10.5rem] flex-col justify-between overflow-hidden rounded-2xl bg-ink p-5 text-white transition-transform duration-200 active:scale-[0.985] motion-reduce:transition-none">
          <Image src="/images/nossasenhoragarabandal.jpg" alt="" width={500} height={817} loading="eager" sizes="220px" className="absolute inset-y-0 right-0 -z-10 h-full w-[56%] object-cover object-[50%_16%] [mask-image:linear-gradient(90deg,transparent,#000_65%)]" />
          <span className="block w-[64%]">
            <span className="block text-2xl font-semibold leading-[1.1] tracking-[-0.035em]">{invite.title}</span>
            {invite.status && <span className="mt-1.5 block text-[15px] leading-snug text-white/85">{invite.status}</span>}
          </span>
          <span className="mt-4 flex items-center gap-3">
            <span className={cn(PILL, 'bg-white text-ink')}>{invite.kind === 'late' ? t('Pagar', 'Pay', 'Pagar') : t('Renovar', 'Renew', 'Renovar')}</span>
            <span className="text-base font-semibold">{invite.price}</span>
          </span>
        </Link>
      )}
    </div>
  );
}

/** A app, como numa loja de apps: ícone, nome e «Obter». `/app` abre a loja do telemóvel. */
export function MobileAppRow({ isEn, onPick }: { isEn: boolean; onPick: () => void }) {
  return (
    <a href={isEn ? '/en/app?src=menu' : '/app?src=menu'} onClick={onPick} className="mb-5 flex items-center gap-4 active:opacity-60">
      <Image src="/images/app-icon-512.png" alt="" width={64} height={64} className="size-16 shrink-0 rounded-[1.1rem]" />
      <span className="min-w-0 flex-1">
        <span className="block text-lg font-semibold tracking-[-0.02em] text-ink">Garabandal+</span>
        <span className="block text-[15px] leading-snug text-slate-600">{isEn ? 'Prayers and novenas on your phone' : 'Orações e novenas no telemóvel'}</span>
      </span>
      <span className={cn(PILL, 'bg-brand-50 text-brand-700')}>{isEn ? 'Get' : 'Obter'}</span>
    </a>
  );
}
