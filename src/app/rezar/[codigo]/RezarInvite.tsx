'use client';

import { useEffect, useState } from 'react';
import { INVITE_ART, type InvitePreview } from './invite';

const APP_STORE = 'https://apps.apple.com/app/id6806348119';
const GOOGLE_PLAY = 'https://play.google.com/store/apps/details?id=com.apostoladodegarabandal.membros';
const PACKAGE = 'com.apostoladodegarabandal.membros';
const SCHEME = 'garabandalmembros';

const copy = {
  pt: {
    invited: (name: string) => `${name} convidou você para rezar`,
    invitedNoName: 'Convite para rezar juntos',
    going: (count: number) => (count === 1 ? '1 pessoa vai rezar' : `${count} pessoas vão rezar`),
    days: (days: number) => `${days} dias seguidos`,
    install: 'Baixar o app grátis',
    installBoth: 'Baixe o app grátis',
    then: 'Depois toque de novo no link do convite.',
    haveApp: 'Já tenho o app',
    code: 'Código',
    copy: 'Copiar',
    copied: 'Copiado',
    ended: 'Este convite já terminou',
    endedHint: 'Peça um novo convite a quem o enviou.',
    endedCta: 'Conhecer o app',
  },
  en: {
    invited: (name: string) => `${name} invited you to pray`,
    invitedNoName: 'Invitation to pray together',
    going: (count: number) => (count === 1 ? '1 person is going to pray' : `${count} people are going to pray`),
    days: (days: number) => `${days} days in a row`,
    install: 'Get the free app',
    installBoth: 'Get the free app',
    then: 'Then tap the invitation link again.',
    haveApp: 'I already have the app',
    code: 'Code',
    copy: 'Copy',
    copied: 'Copied',
    ended: 'This invitation has ended',
    endedHint: 'Ask whoever sent it for a new one.',
    endedCta: 'Discover the app',
  },
};

type Platform = 'ios' | 'android' | 'other';

/**
 * A página do convite, escura como a app: a pintura da oração em cima, quem
 * convida, o título e a hora, e um só botão branco. Quem tem a app nem chega
 * aqui (o link abre-a); por isso o botão principal é instalar, e "Já tenho o
 * app" fica para quando o link abriu dentro de outra app (Instagram, Gmail…).
 */
export default function RezarInvite({ code, english, preview }: {
  code: string | null;
  english: boolean;
  preview: InvitePreview | null | 'unknown';
}) {
  const text = english ? copy.en : copy.pt;
  const [platform, setPlatform] = useState<Platform>('other');
  const [when, setWhen] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const details = preview && preview !== 'unknown' ? preview : null;

  // A plataforma e a hora (no fuso de quem abre) só se sabem no navegador.
  useEffect(() => {
    const agent = navigator.userAgent;
    setPlatform(/android/i.test(agent) ? 'android' : /iphone|ipad|ipod/i.test(agent) ? 'ios' : 'other');
    if (!details) return;
    if (details.kind === 'challenge' && details.days) {
      setWhen(text.days(details.days));
      return;
    }
    setWhen(new Intl.DateTimeFormat(english ? 'en' : 'pt-BR', {
      day: 'numeric', hour: '2-digit', minute: '2-digit', month: 'long', weekday: 'long',
    }).format(new Date(details.startsAt)));
  }, [details, english, text]);

  if (!code || preview === null) {
    return (
      <Shell art={INVITE_ART.custom}>
        <h1 className="font-serif text-[34px] leading-[1.12] tracking-tight text-white">{text.ended}</h1>
        <p className="mt-3 text-[17px] leading-relaxed text-white/65">{text.endedHint}</p>
        <a className={primaryButton} href={platform === 'android' ? GOOGLE_PLAY : APP_STORE}>{text.endedCta}</a>
      </Shell>
    );
  }

  const path = `community/together?code=${encodeURIComponent(code)}`;
  const openApp = () => {
    // Android: abre o app, ou a Play Store se não estiver instalado.
    if (platform === 'android') {
      window.location.href = `intent://${path}#Intent;scheme=${SCHEME};package=${PACKAGE};S.browser_fallback_url=${encodeURIComponent(GOOGLE_PLAY)};end`;
      return;
    }
    window.location.href = `${SCHEME}://${path}`;
  };
  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Sem acesso à área de transferência, o código continua à vista.
    }
  };

  return (
    <Shell art={INVITE_ART[details?.practice ?? 'custom']}>
      <p className="text-[16px] font-medium text-white/65">
        {details?.creatorName ? text.invited(details.creatorName) : text.invitedNoName}
      </p>
      {details ? (
        <>
          <h1 className="mt-2 font-serif text-[36px] leading-[1.1] tracking-tight text-white">{details.title}</h1>
          <p className="mt-3 min-h-[26px] text-[18px] font-semibold text-white first-letter:uppercase">{when}</p>
          {details.goingCount > 0 ? <p className="mt-1 text-[16px] text-white/55">{text.going(details.goingCount)}</p> : null}
        </>
      ) : null}

      {platform === 'other' ? (
        <div className="mt-9">
          <p className="mb-3 text-[15px] font-semibold text-white/80">{text.installBoth}</p>
          <div className="grid grid-cols-2 gap-3">
            <a className={storeButton} href={APP_STORE}>App Store</a>
            <a className={storeButton} href={GOOGLE_PLAY}>Google Play</a>
          </div>
        </div>
      ) : (
        <>
          <a className={primaryButton} href={platform === 'ios' ? APP_STORE : GOOGLE_PLAY}>{text.install}</a>
          <p className="mt-3 text-center text-[14px] text-white/50">{text.then}</p>
          <button className={secondaryButton} onClick={openApp} type="button">{text.haveApp}</button>
        </>
      )}

      <div className="mt-8 flex items-center justify-between border-t border-white/10 pt-5">
        <div>
          <p className="text-[13px] text-white/45">{text.code}</p>
          <p className="select-all font-mono text-[22px] tracking-[0.22em] text-white">{code}</p>
        </div>
        <button className="rounded-full border border-white/15 px-4 py-2 text-[15px] font-semibold text-white" onClick={() => void copyCode()} type="button">
          {copied ? text.copied : text.copy}
        </button>
      </div>
    </Shell>
  );
}

const primaryButton = 'mt-9 flex h-[56px] w-full items-center justify-center rounded-full bg-white text-[17px] font-bold text-[#0B0C0F] active:opacity-80';
const secondaryButton = 'mt-3 flex h-[52px] w-full items-center justify-center rounded-full bg-white/10 text-[16px] font-semibold text-white active:opacity-80';
const storeButton = 'flex h-[52px] items-center justify-center rounded-full bg-white text-[16px] font-bold text-[#0B0C0F] active:opacity-80';

/** O fundo escuro com a pintura no topo, a desvanecer para o texto. */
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
