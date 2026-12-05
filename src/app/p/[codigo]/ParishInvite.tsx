'use client';

import { useEffect, useState } from 'react';
import type { AppLinks } from '../../../lib/app-links';
import { PARISH_ART, type ParishPreview } from './parish';

const PACKAGE = 'com.apostoladodegarabandal.membros';
const SCHEME = 'garabandalmembros';
type Platform = 'ios' | 'android' | 'other';

/**
 * A página do convite da paróquia, escura como a app: a foto da igreja, quem
 * convida e um só botão branco. "Já tenho o app" serve quando o link abriu
 * dentro de outra app (Instagram, Gmail…), onde os links universais não abrem.
 */
export default function ParishInvite({ code, links, parish }: {
  code: string | null;
  links: AppLinks;
  parish: ParishPreview | null | 'unknown';
}) {
  const [platform, setPlatform] = useState<Platform>('other');
  useEffect(() => {
    const agent = navigator.userAgent;
    setPlatform(/android/i.test(agent) ? 'android' : /iphone|ipad|ipod/i.test(agent) ? 'ios' : 'other');
  }, []);
  const details = parish && parish !== 'unknown' ? parish : null;

  if (!code || parish === null) {
    return (
      <Shell art={PARISH_ART}>
        <h1 className="font-serif text-[34px] leading-[1.12] tracking-tight text-white">Paróquia não encontrada</h1>
        <p className="mt-3 text-[17px] leading-relaxed text-white/65">Confira o código no cartaz ou procure a paróquia pelo nome no app.</p>
        <a className={primaryButton} href={platform === 'android' ? links.googlePlay : links.appStore}>Baixar o app grátis</a>
      </Shell>
    );
  }

  const openApp = () => {
    const path = `p/${code}`;
    if (platform === 'android') {
      window.location.href = `intent://${path}#Intent;scheme=${SCHEME};package=${PACKAGE};S.browser_fallback_url=${encodeURIComponent(links.googlePlay)};end`;
      return;
    }
    window.location.href = `${SCHEME}://${path}`;
  };

  return (
    <Shell art={details?.photoUrl ?? PARISH_ART}>
      <p className="text-[16px] font-medium text-white/65">
        {details?.priestName ? `${details.priestName} convidou você` : 'Convite para a paróquia'}
      </p>
      <h1 className="mt-2 font-serif text-[36px] leading-[1.1] tracking-tight text-white">{details?.name ?? 'Sua paróquia no app'}</h1>
      {details?.place ? <p className="mt-2 text-[18px] font-semibold text-white/80">{details.place}</p> : null}
      <ul className="mt-6 space-y-2 text-[16px] text-white/70">
        <li>Horários de Missa e confissão</li>
        <li>Avisos da paróquia no seu celular</li>
        <li>Pedidos de oração da paróquia</li>
      </ul>

      {platform === 'other' ? (
        <div className="mt-9">
          <p className="mb-3 text-[15px] font-semibold text-white/80">Abra esta página no celular, ou baixe o app grátis:</p>
          <div className="grid grid-cols-2 gap-3">
            <a className={storeButton} href={links.appStore}>App Store</a>
            <a className={storeButton} href={links.googlePlay}>Google Play</a>
          </div>
        </div>
      ) : (
        <>
          <a className={primaryButton} href={platform === 'ios' ? links.appStore : links.googlePlay}>Instalar e entrar na paróquia</a>
          <p className="mt-3 text-center text-[14px] text-white/50">Ao abrir o app, a paróquia já estará lá.</p>
          <button className={secondaryButton} onClick={openApp} type="button">Já tenho o app</button>
        </>
      )}

      <div className="mt-8 border-t border-white/10 pt-5">
        <p className="text-[13px] text-white/45">Código da paróquia</p>
        <p className="select-all font-mono text-[22px] tracking-[0.22em] text-white">{code}</p>
      </div>
    </Shell>
  );
}

const primaryButton = 'mt-9 flex h-[56px] w-full items-center justify-center rounded-full bg-white text-[17px] font-bold text-[#0B0C0F] active:opacity-80';
const secondaryButton = 'mt-3 flex h-[52px] w-full items-center justify-center rounded-full bg-white/10 text-[16px] font-semibold text-white active:opacity-80';
const storeButton = 'flex h-[52px] items-center justify-center rounded-full bg-white text-[16px] font-bold text-[#0B0C0F] active:opacity-80';

function Shell({ art, children }: { art: string; children: React.ReactNode }) {
  return (
    <main className="relative min-h-[100svh] overflow-hidden bg-[#0B0C0F]">
      <div className="absolute inset-x-0 top-0 h-[58svh] max-h-[560px]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img alt="" className="h-full w-full object-cover" src={art} />
        <div className="absolute inset-0 bg-gradient-to-b from-[#0B0C0F]/40 via-[#0B0C0F]/10 to-[#0B0C0F]" />
      </div>
      <div className="relative mx-auto flex min-h-[100svh] max-w-[440px] flex-col justify-end px-6 pb-10 pt-[38svh]">
        <div className="mb-6 flex items-center gap-2.5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img alt="" className="h-8 w-8 rounded-[8px]" src="/images/app-icon-512.png" />
          <span className="text-[16px] font-bold text-white">Garabandal+</span>
        </div>
        {children}
      </div>
    </main>
  );
}
