'use client';

import { useEffect, useState } from 'react';
import { getMemberWhatsAppInvite } from '../../app/thank-you/member-whatsapp-action';
import { useAuth } from '../../contexts/AuthContext';

export function useMemberWhatsAppInvite(locale: 'pt' | 'en' = 'pt') {
  const { user, isAuthenticated, isMember } = useAuth();
  const userId = isAuthenticated ? user?.id : null;
  const [invite, setInvite] = useState<{ userId: string; href: string } | null>(null);

  useEffect(() => {
    if (!userId || !isMember) return;
    let active = true;
    void getMemberWhatsAppInvite(locale)
      .then(href => { if (active) setInvite(href ? { userId, href } : null); })
      .catch(() => { if (active) setInvite(null); });
    return () => { active = false; };
  }, [isMember, locale, userId]);

  return isMember && invite && invite.userId === userId ? invite.href : null;
}
