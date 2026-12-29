"use client";

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import DashboardShell from '../../../components/dashboard/DashboardShell';
import { AccountAvatar, ProfileView } from '../../../components/account/ProfileView';
import { useTrips } from '../../../components/account/trips';
import QuotaHero from '../../../components/membership/quota/QuotaHero';
import MemberProfileModal from '../../../components/member-profile/MemberProfileModal';
import ChangePasswordModal from '../../../components/auth/ChangePasswordModal';
import ChangeEmailModal from '../../../components/auth/ChangeEmailModal';
import { supabaseBrowser } from '../../../lib/supabase-browser';
import { useAuth } from '../../../contexts/AuthContext';
import { useLocale, useSiteLocale } from '../../../contexts/LocaleContext';

const NO_MEMBER = {};

export default function AccountProfilePage() {
  const { memberData, user, refreshMemberData, signOut } = useAuth();
  const { locale } = useLocale();
  const isEs = useSiteLocale().locale === 'es';
  const isEn = locale === 'en';
  const router = useRouter();
  const { data: trips } = useTrips(user?.id);
  const [open, setOpen] = useState<'details' | 'email' | 'password' | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');

  useEffect(() => { refreshMemberData(); }, [refreshMemberData]);

  const member = memberData ?? NO_MEMBER as NonNullable<typeof memberData>;
  const email = user?.email || '';
  const loginPath = isEs ? '/es/login' : isEn ? '/en/login' : '/login';
  const close = () => setOpen(null);

  const leave = async () => {
    await signOut();
    router.replace(loginPath);
  };

  const leaveAll = async () => {
    if (!supabaseBrowser) return;
    setBusy(true);
    setProblem('');
    const { error } = await supabaseBrowser.auth.signOut({ scope: 'global' }).catch((cause) => ({ error: cause }));
    if (!error) return router.replace(loginPath);
    setProblem(isEs ? 'No se ha podido cerrar la sesión en todos los dispositivos. Vuelve a intentarlo.' : isEn ? 'We could not sign you out everywhere. Please try again.' : 'Não foi possível sair de todos os aparelhos. Tenta outra vez.');
    setBusy(false);
  };

  return (
    <DashboardShell
      title={member.nome?.trim() || (isEs ? 'Tu cuenta' : isEn ? 'Your account' : 'A tua conta')}
      subtitle={email}
      avatar={<AccountAvatar isEn={isEn} member={member} onEdit={() => setOpen('details')} />}
      lead={memberData && <QuotaHero isEn={isEn} member={memberData} />}
    >
      <ProfileView
        isEn={isEn}
        member={member}
        trips={trips}
        email={email}
        busy={busy}
        problem={problem}
        onEdit={() => setOpen('details')}
        onEmail={() => setOpen('email')}
        onPassword={() => setOpen('password')}
        onSignOut={leave}
        onSignOutAll={leaveAll}
      />
      <MemberProfileModal
        visible={open === 'details'}
        userId={user?.id || ''}
        initialData={member}
        onClose={close}
        onSaved={async () => { await refreshMemberData(); close(); }}
        onAvatarUpdated={refreshMemberData}
      />
      <ChangeEmailModal visible={open === 'email'} onClose={close} currentEmail={email} onRequested={refreshMemberData} />
      <ChangePasswordModal visible={open === 'password'} onClose={close} />
    </DashboardShell>
  );
}
