'use client';

import { useEffect, useState } from 'react';
import type { AppLinks } from '../../../lib/app-links';
import { FRIEND_ART, friendInviteTitle, type FriendInvitePreview } from './invite-copy';

const PACKAGE = 'com.apostoladodegarabandal.membros';
const SCHEME = 'garabandalmembros';
type Platform = 'ios' | 'android' | 'other';

const copy = {
  pt: {
    body: 'Terço, Evangelho do dia e uma comunidade que reza unida.',
    install: 'Baixar o app grátis',
    desktop: 'Abra este link no celular, ou baixe o app grátis:',
    haveApp: 'Já tenho o app',
    ended: 'Este convite já terminou',
    endedHint: 'Peça um novo a quem o enviou.',
  },
  en: {
    body: 'The Rosary, the daily Gospel and a community that prays together.',
    install: 'Get the free app',
    desktop: 'Open this link on your phone, or get the free app:',
    haveApp: 'I already have the app',
    ended: 'This invitation has ended',
    endedHint: 'Ask whoever sent it for a new one.',
  },
};

/** A página do convite de um amigo, escura como a app: a pintura, quem convida e um só botão branco. */
export default function FriendInvite({ code, english, links, preview }: {
  code: string | null;
  english: boolean;
  links: AppLinks;
  preview: FriendInvitePreview | null | 'unknown';
}) {
  const text = english ? copy.en : copy.pt;
  const [platform, setPlatform] = useState<Platform>('other');
  useEffect(() => {
    const agent = navigator.userAgent;
    setPlatform(/android/i.test(agent) ? 'android' : /iphone|ipad|ipod/i.test(agent) ? 'ios' : 'other');
  }, []);
  const ended = !code || preview === null;
  const name = preview && preview !== 'unknown' ? preview.name : null;

  // O caminho que todas as versões da app conhecem; as novas abrem nele o convite.
  const openApp = () => {
    const path = `community/people?code=${encodeURIComponent(code ?? '')}`;
    if (platform === 'android') {
      window.location.href = `intent://${path}#Intent;scheme=${SCHEME};package=${PACKAGE};S.browser_fallback_url=${encodeURIComponent(links.googlePlay)};end`;
      return;
    }
    window.location.href = `${SCHEME}://${path}`;
  };

  return (
    <main className="relative min-h-[100svh] overflow-hidden bg-[#0B0C0F]">
      <div className="absolute inset-x-0 top-0 h-[62svh] max-h-[620px]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img alt="" className="h-full w-full object-cover" src={FRIEND_ART} />
        <div className="absolute inset-0 bg-gradient-to-b from-[#0B0C0F]/40 via-[#0B0C0F]/10 to-[#0B0C0F]" />
      </div>
      <div className="relative mx-auto flex min-h-[100svh] max-w-[440px] flex-col justify-end px-6 pb-10 pt-[42svh]">
        <div className="mb-6 flex items-center gap-2.5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img alt="" className="h-8 w-8 rounded-[8px]" src="/images/app-icon-512.png" />
          <span className="text-[16px] font-bold text-white">Garabandal+</span>
        </div>
        <h1 className="font-sans text-[36px] font-bold leading-[1.1] tracking-tight text-white">{ended ? text.ended : friendInviteTitle(name, english)}</h1>
        <p className="mt-3 text-[17px] leading-relaxed text-white/70">{ended ? text.endedHint : text.body}</p>
        {platform === 'other' ? (
          <div className="mt-9">
            <p className="mb-3 text-[15px] font-semibold text-white/80">{text.desktop}</p>
            <div className="grid grid-cols-2 gap-3">
              <a className={storeButton} href={links.appStore}>App Store</a>
              <a className={storeButton} href={links.googlePlay}>Google Play</a>
            </div>
          </div>
        ) : (
          <>
            <a className={primaryButton} href={platform === 'ios' ? links.appStore : links.googlePlay}>{text.install}</a>
            {ended ? null : <button className={secondaryButton} onClick={openApp} type="button">{text.haveApp}</button>}
          </>
        )}
      </div>
    </main>
  );
}

const primaryButton = 'mt-9 flex h-[52px] w-full items-center justify-center rounded-full bg-white text-[17px] font-bold text-[#0B0C0F] active:opacity-80';
const secondaryButton = 'mt-3 flex h-[52px] w-full items-center justify-center rounded-full bg-white/10 text-[16px] font-semibold text-white active:opacity-80';
const storeButton = 'flex h-[52px] items-center justify-center rounded-full bg-white text-[16px] font-bold text-[#0B0C0F] active:opacity-80';
