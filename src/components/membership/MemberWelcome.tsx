'use client';

import Image from 'next/image';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { BookOpen, Check, Church, Flame, MapPin, PlayCircle, ScrollText, Sparkles } from 'lucide-react';
import { WhatsAppIcon } from '../icons/WhatsAppIcon';
import { useAppInstallQr } from '../promo/AppInstallInvite';
import { GLASS, Glow, Showroom, SPRING, useShowroomMotion, type ShowroomStep } from '../showroom/Showroom';
import { APP_INSTALL_ICON } from '../../lib/app-install-copy';
import { appShortLink } from '../../lib/app-links';
import { MEMBER_WHATSAPP_ICON } from '../../lib/member-whatsapp-copy';
import { renewalNote } from './QuotaReturn';
import { useMemberWhatsAppInvite } from './useMemberWhatsAppInvite';
import { trackSiteEvent } from '../../lib/site-tracker';
import { saveMemberWhatsAppChoice } from '../../lib/member-whatsapp-state';

/**
 * Showroom shown after the first membership payment: one idea per screen,
 * a progress bar on top and one pill button below. The dimmed, tilted collage
 * of real app screens behind it drifts slowly and shifts with each step.
 */

type Locale = 'pt' | 'en';

type WelcomeProps = {
  locale: Locale;
  memberPath: string;
  rightsPath?: string;
  memberNumber?: number | null;
  /** O dia em que a próxima quota sai sozinha do cartão, se a renovação automática ficou ligada. */
  renewsOn?: string | null;
};


const COPY = {
  pt: {
    skip: 'Saltar',
    back: 'Voltar',
    close: 'Fechar e ir para a área de membro',
    next: 'Continuar',
    memberArea: 'Ir para a área de membro',
    rights: 'Direitos e deveres',
    progress: (n: number, total: number) => `Passo ${n} de ${total}`,
    member: 'Membro',
    since: 'Desde',
    active: 'Quota ativa',
    org: 'Apostolado de Garabandal',
    welcome: {
      kicker: 'Pagamento confirmado',
      title: 'Bem-vindo à família!',
      text: 'A partir de hoje, faz parte do Apostolado de Garabandal.',
      cta: 'Ver os meus benefícios',
    },
    benefits: {
      kicker: 'Já disponível',
      title: 'Tudo isto é seu',
      text: 'Está tudo ativo na sua área de membro.',
      items: [
        'Arquivo privado',
        'Vídeos exclusivos',
        '50€ nas peregrinações',
        '5% nos livros',
        'Altar de intenções',
        'Missas pelas suas intenções',
      ],
    },
    app: {
      kicker: 'Garabandal+ · incluída',
      title: 'A melhor app católica',
      text: 'Comunidade dos membros, centenas de orações, novenas e o terço. Entre com o email da adesão.',
      chips: ['Comunidade', 'Orações e novenas', 'Terço'],
      exclusive: 'Rezar+ exclusivo',
      cta: 'Instalar para continuar',
      qr: 'Aponte a câmara do telefone',
      qrAlt: 'Código QR para instalar Garabandal+',
    },
    whatsapp: {
      kicker: 'Dever de membro',
      title: 'Entre no grupo dos membros',
      text: 'Estar no grupo é um dos deveres de membro. É por lá que chegam os avisos do Apostolado e que se mantém unido aos outros membros.',
      decline: 'Não quero entrar por razões pessoais',
      cta: 'Abrir WhatsApp',
      hint: 'Depois toque em «Entrar no grupo».',
    },
  },
  en: {
    skip: 'Skip',
    back: 'Back',
    close: 'Close and go to the member area',
    next: 'Continue',
    memberArea: 'Go to the member area',
    rights: 'Rights and duties',
    progress: (n: number, total: number) => `Step ${n} of ${total}`,
    member: 'Member',
    since: 'Since',
    active: 'Membership active',
    org: 'Apostolate of Garabandal',
    welcome: {
      kicker: 'Payment confirmed',
      title: 'Welcome to the family!',
      text: 'From today, you are part of the Apostolate of Garabandal.',
      cta: 'See my benefits',
    },
    benefits: {
      kicker: 'Available now',
      title: 'All of this is yours',
      text: 'Everything is active in your member area.',
      items: [
        'Private archive',
        'Exclusive videos',
        '€50 off pilgrimages',
        '5% off books',
        'Altar of intentions',
        'Masses for your intentions',
      ],
    },
    app: {
      kicker: 'Garabandal+ · included',
      title: 'The best Catholic app',
      text: 'A members’ community, hundreds of prayers, novenas and the rosary. Sign in with the email you joined with.',
      chips: ['Community', 'Prayers & novenas', 'Rosary'],
      exclusive: 'Rezar+ exclusive',
      cta: 'Install to continue',
      qr: 'Point your phone camera',
      qrAlt: 'QR code to install Garabandal+',
    },
    whatsapp: {
      kicker: 'A member’s duty',
      title: 'Join the members’ group',
      text: 'Being in the group is one of a member’s duties. It is where the Apostolate’s updates arrive and how you stay united with other members.',
      decline: 'I’d rather not join for personal reasons',
      cta: 'Open WhatsApp',
      hint: 'Then tap “Join group”.',
    },
  },
} as const;

const BENEFIT_ICONS = [ScrollText, PlayCircle, MapPin, BookOpen, Flame, Church];

export default function MemberWelcome(props: WelcomeProps) {
  const inviteUrl = useMemberWhatsAppInvite(props.locale);
  return <MemberWelcomeSteps {...props} inviteUrl={inviteUrl} source="membership_confirmation" />;
}

export function MemberWelcomeSteps({
  locale, memberPath, rightsPath, memberNumber, renewsOn, inviteUrl, source, contained = false,
}: WelcomeProps & { inviteUrl: string | null; source: string; contained?: boolean }) {
  const c = COPY[locale];
  const reduceMotion = useShowroomMotion();
  const qr = useAppInstallQr(locale, source);
  const rights = rightsPath ? (
    <Link href={rightsPath} className="mx-auto flex min-h-10 w-fit items-center px-2 text-xs text-white/40 underline-offset-4 hover:text-white/70 hover:underline">
      {c.rights}
    </Link>
  ) : null;

  const steps: ShowroomStep[] = [
    {
      id: 'welcome', ...c.welcome,
      ...(renewsOn ? { text: `${c.welcome.text} ${renewalNote(locale, renewsOn)}` } : {}),
      hero: <MemberCard copy={c} memberNumber={memberNumber} reduceMotion={reduceMotion} />,
      primary: { label: c.welcome.cta },
    },
    { id: 'benefits', ...c.benefits, hero: <BenefitGrid items={c.benefits.items} reduceMotion={reduceMotion} /> },
  ];
  // WhatsApp goes before the app: joining is a quick round trip, while the
  // store takes people away from the browser, so installing is the last step.
  if (inviteUrl) {
    steps.push({
      id: 'whatsapp', ...c.whatsapp,
      hero: <WhatsAppBadge />,
      primary: {
        label: c.whatsapp.cta, externalHref: inviteUrl, advance: true,
        icon: <WhatsAppIcon className="h-5 w-5 text-[#25d366]" />,
        onClick: () => {
          saveMemberWhatsAppChoice('joined');
          trackSiteEvent('member_whatsapp_click', { source }, { immediate: true });
        },
      },
      secondary: {
        label: c.whatsapp.decline,
        advance: true,
        onClick: () => {
          saveMemberWhatsAppChoice('declined');
          trackSiteEvent('member_whatsapp_declined', { source }, { immediate: true });
        },
      },
      note: c.whatsapp.hint,
    });
  }
  steps.push({
    id: 'app', ...c.app,
    hero: <AppTour qr={qr} copy={c} reduceMotion={reduceMotion} />,
    primary: {
      label: c.app.cta, externalHref: appShortLink(locale, source),
      onClick: () => trackSiteEvent('member_app_install_click', { source }, { immediate: true }),
    },
    secondary: { label: c.memberArea, href: memberPath },
    footer: rights,
  });

  return (
    <Showroom
      steps={steps}
      ariaLabel={c.welcome.title}
      labels={{ next: c.next, back: c.back, progress: c.progress }}
      layout={contained ? 'page' : 'fixed'}
      topAction={(_, isLast) => isLast
        ? { label: c.close, href: memberPath, icon: 'close' }
        : { label: c.skip, href: memberPath }}
    />
  );
}

/* -------------------------------------------------------------------------- */
/*                                Step visuals                                */
/* -------------------------------------------------------------------------- */

type Copy = (typeof COPY)[Locale];

function WhatsAppBadge() {
  return (
    <Glow color="rgba(37,211,102,0.32)">
      <span className="grid h-28 w-28 place-items-center rounded-[30px] bg-[linear-gradient(160deg,#3be27b,#1fae55)] shadow-[0_30px_60px_-20px_rgba(37,211,102,0.7)] ring-1 ring-white/25">
        <Image src={MEMBER_WHATSAPP_ICON} alt="" width={64} height={64} className="h-16 w-16" />
      </span>
    </Glow>
  );
}

function MemberCard({ copy, memberNumber, reduceMotion }: { copy: Copy; memberNumber?: number | null; reduceMotion: boolean }) {
  const year = new Date().getFullYear();
  return (
    <div className="w-full max-w-[340px] px-1 [perspective:1200px]">
      <motion.div
        initial={reduceMotion ? false : { rotateX: 24, rotateZ: -4, y: 24, opacity: 0 }}
        animate={{ rotateX: 6, rotateZ: -2, y: 0, opacity: 1 }}
        transition={{ ...SPRING, delay: 0.08 }}
        className="relative isolate flex min-h-[188px] w-full flex-col justify-between gap-8 overflow-hidden rounded-[22px] [backface-visibility:hidden] sm:min-h-[212px] border border-white/20 bg-[linear-gradient(135deg,#2f6fe8_0%,#1b3f9e_48%,#0d1c4d_100%)] p-[clamp(16px,5vw,20px)] shadow-[0_40px_80px_-30px_rgba(53,99,233,0.8)]"
      >
        <div aria-hidden="true" className="absolute -right-16 -top-20 -z-10 h-56 w-56 rounded-full bg-white/15 blur-2xl" />
        <div aria-hidden="true" className="absolute inset-0 -z-10 bg-[linear-gradient(115deg,transparent_35%,rgba(255,255,255,0.18)_50%,transparent_65%)]" />
          <div className="flex min-w-0 items-center gap-2.5">
            <Image src={APP_INSTALL_ICON} alt="" width={34} height={34} className="h-[34px] w-[34px] shrink-0 rounded-[10px] ring-1 ring-white/25" />
            <span className="min-w-0 text-[13px] font-semibold leading-tight tracking-[-0.01em] text-white/90">{copy.org}</span>
          </div>
          <div className="flex items-end justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-white/60">{copy.member}</p>
              <p className="mt-1 text-[clamp(24px,8vw,30px)] font-semibold tabular-nums leading-none tracking-[-0.02em]">
                {memberNumber ? `#${memberNumber}` : '—'}
              </p>
            </div>
            <div className="flex shrink-0 flex-col items-end gap-1.5">
              <span className="flex items-center gap-1 whitespace-nowrap rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-semibold text-white">
                <Check className="h-3 w-3" aria-hidden="true" strokeWidth={3} />
                {copy.active}
              </span>
              <span className="whitespace-nowrap text-[11px] font-medium uppercase tracking-[0.14em] text-white/60">
                {copy.since} <span className="font-semibold tracking-normal text-white/90">{year}</span>
              </span>
            </div>
          </div>
      </motion.div>
    </div>
  );
}

function BenefitGrid({ items, reduceMotion }: { items: readonly string[]; reduceMotion: boolean }) {
  return (
    <ul className="grid w-full grid-cols-2 gap-2.5">
      {items.map((label, i) => {
        const Icon = BENEFIT_ICONS[i];
        return (
          <motion.li
            key={label}
            initial={reduceMotion ? false : { opacity: 0, y: 14, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ ...SPRING, delay: 0.05 + i * 0.045 }}
            className={`flex min-h-[clamp(72px,12svh,96px)] flex-col justify-between ${GLASS} p-3.5 sm:p-4`}
          >
            <Icon className="h-5 w-5 text-[#80c0fc]" aria-hidden="true" strokeWidth={1.8} />
            <span className="mt-2.5 text-[14px] font-semibold leading-[1.2] sm:text-[15px] tracking-[-0.01em]">{label}</span>
          </motion.li>
        );
      })}
    </ul>
  );
}

/** Store screenshots: each already carries its own headline. */
const APP_TOUR = [
  { src: '/images/app/screen-community.webp' },
  { src: '/images/app/screen-prayers.webp' },
  { src: '/images/app/screen-catechism.webp', exclusive: true },
  { src: '/images/app/screen-rosary.webp' },
  { src: '/images/app/screen-confession.webp', exclusive: true },
  { src: '/images/app/screen-liturgy.webp' },
  { src: '/images/app/screen-complete.webp' },
] as const;

function TourShot({ src, exclusive }: { src: string; exclusive?: boolean }) {
  return (
    <li className="relative aspect-[853/1844] h-full shrink-0 overflow-hidden rounded-[18px] border border-white/12 shadow-[0_24px_48px_-20px_rgba(0,0,0,0.8)]">
      <Image src={src} alt="" fill sizes="150px" className="object-cover" />
      {exclusive && (
        <span className="absolute inset-x-0 bottom-2 mx-auto flex w-fit items-center gap-1 whitespace-nowrap rounded-full bg-white px-2.5 py-1 text-[11px] font-bold text-[#0b1220] shadow-lg">
          <Sparkles className="h-3 w-3 text-[#3563e9]" aria-hidden="true" />
          Rezar+
        </span>
      )}
    </li>
  );
}

function AppTour({ qr, copy, reduceMotion }: { qr: string | null; copy: Copy; reduceMotion: boolean }) {
  const shots = (keyPrefix: string) => APP_TOUR.map(shot => (
    <TourShot key={keyPrefix + shot.src} src={shot.src} exclusive={'exclusive' in shot} />
  ));
  return (
    <div className="flex w-full flex-col items-center gap-4">
      <div className="relative h-[clamp(190px,34svh,300px)] w-full overflow-hidden [mask-image:linear-gradient(90deg,transparent,#000_12%,#000_88%,transparent)]">
        {reduceMotion ? (
          <ul className="flex h-full snap-x gap-3 overflow-x-auto px-[12%] [scrollbar-width:none]">{shots('a')}</ul>
        ) : (
          <motion.ul
            className="flex h-full w-max gap-3"
            animate={{ x: ['0%', '-50%'] }}
            transition={{ duration: 38, ease: 'linear', repeat: Infinity }}
          >
            {shots('a')}
            {shots('b')}
          </motion.ul>
        )}
      </div>
      <ul className="flex flex-wrap justify-center gap-1.5">
        {copy.app.chips.map(chip => (
          <li key={chip} className="rounded-full border border-white/12 bg-white/[0.07] px-3 py-1.5 text-[13px] font-medium text-white/85 backdrop-blur">
            {chip}
          </li>
        ))}
        <li className="flex items-center gap-1 rounded-full bg-white px-3 py-1.5 text-[13px] font-semibold text-[#0b1220]">
          <Sparkles className="h-3.5 w-3.5 text-[#3563e9]" aria-hidden="true" />
          {copy.app.exclusive}
        </li>
      </ul>
      {qr && (
        <figure className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.07] p-2 pr-4 backdrop-blur-xl">
          <Image src={qr} width={60} height={60} unoptimized alt={copy.app.qrAlt} className="rounded-lg" />
          <figcaption className="max-w-[16ch] text-[13px] leading-snug text-white/70">{copy.app.qr}</figcaption>
        </figure>
      )}
    </div>
  );
}
