'use client';

import Image from 'next/image';
import { useEffect, useState } from 'react';
import { ArrowUpRight, Check } from 'lucide-react';
import { useMemberWhatsAppInvite } from '../membership/useMemberWhatsAppInvite';
import { MEMBER_WHATSAPP_COPY, MEMBER_WHATSAPP_ICON } from '../../lib/member-whatsapp-copy';
import { readMemberWhatsAppChoice, saveMemberWhatsAppChoice, type MemberWhatsAppChoice } from '../../lib/member-whatsapp-state';
import { trackSiteEvent } from '../../lib/site-tracker';

/**
 * Safety net for members who skipped the WhatsApp step after paying: the same
 * server-checked invite, highlighted until they open it or decline it for
 * personal reasons, then kept as a quiet link.
 */
export default function MemberWhatsAppCard({ locale }: { locale: 'pt' | 'en' }) {
  const inviteUrl = useMemberWhatsAppInvite(locale);
  const [choice, setChoice] = useState<MemberWhatsAppChoice | null>(null);
  const copy = MEMBER_WHATSAPP_COPY[locale];

  useEffect(() => { setChoice(readMemberWhatsAppChoice()); }, []);

  if (!inviteUrl) return null;

  const onJoin = () => {
    trackSiteEvent('member_whatsapp_click', { source: 'member_area', previous: choice ?? 'none' }, { immediate: true });
    saveMemberWhatsAppChoice('joined');
    setChoice('joined');
  };

  const onDecline = () => {
    trackSiteEvent('member_whatsapp_declined', { source: 'member_area' }, { immediate: true });
    saveMemberWhatsAppChoice('declined');
    setChoice('declined');
  };

  if (choice) {
    return (
      <a
        href={inviteUrl}
        target="_blank"
        rel="noopener noreferrer"
        onClick={onJoin}
        className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3 text-sm text-slate-300 transition hover:bg-white/[0.06]"
      >
        <Image src={MEMBER_WHATSAPP_ICON} alt="" width={22} height={22} className="h-[22px] w-[22px] shrink-0" />
        <span className="min-w-0 flex-1">{copy.title}</span>
        <ArrowUpRight className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
      </a>
    );
  }

  return (
    <section className="relative overflow-hidden rounded-3xl border border-[#25d366]/30 bg-[linear-gradient(135deg,rgba(37,211,102,0.14),rgba(255,255,255,0.03))] p-5 sm:p-6">
      <div className="flex items-start gap-4">
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-[linear-gradient(160deg,#3be27b,#1fae55)] shadow-lg">
          <Image src={MEMBER_WHATSAPP_ICON} alt="" width={28} height={28} className="h-7 w-7" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-bold text-white">{copy.title}</h2>
          <p className="mt-1 text-sm leading-relaxed text-slate-300">{copy.description}</p>
        </div>
      </div>
      <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
        <a
          href={inviteUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={onJoin}
          className="flex min-h-12 items-center justify-center gap-2 rounded-full bg-[#25d366] px-5 text-[15px] font-semibold text-[#0b1220] transition hover:bg-[#3be27b]"
        >
          {copy.button}
          <ArrowUpRight className="h-[18px] w-[18px]" aria-hidden="true" />
        </a>
        <button
          type="button"
          onClick={onDecline}
          className="min-h-11 rounded-full px-3 text-sm text-slate-400 underline-offset-4 transition hover:text-white hover:underline"
        >
          {copy.decline}
        </button>
      </div>
      <p className="mt-3 flex items-center gap-1.5 text-xs text-slate-400">
        <Check className="h-3.5 w-3.5 text-[#25d366]" aria-hidden="true" />
        {copy.hint}
      </p>
    </section>
  );
}
