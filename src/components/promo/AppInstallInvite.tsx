'use client';

import Image from 'next/image';
import { ArrowUpRight } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import { APP_INSTALL_ICON, getAppInstallCopy, type AppInstallAudience } from '../../lib/app-install-copy';
import { appShortLink, detectPlatform } from '../../lib/app-links';

type AppInstallInviteProps = {
  audience: AppInstallAudience;
  locale: 'pt' | 'en';
  source: string;
};

export function useAppInstallQr(locale: 'pt' | 'en', source: string) {
  const qrHref = appShortLink(locale, `${source}_qr`);
  const [qr, setQr] = useState<{ href: string; image: string } | null>(null);

  useEffect(() => {
    if (detectPlatform() !== 'desktop') return;
    let active = true;
    void import('qrcode')
      .then(({ toDataURL }) => toDataURL(qrHref, { width: 240, margin: 3 }))
      .then(image => { if (active) setQr({ href: qrHref, image }); })
      .catch(() => { /* The download link remains available. */ });
    return () => { active = false; };
  }, [qrHref]);

  return qr?.href === qrHref ? qr.image : null;
}

export default function AppInstallInvite({ audience, locale, source }: AppInstallInviteProps) {
  const titleId = useId();
  const copy = getAppInstallCopy(locale, audience);
  const href = appShortLink(locale, source);
  const qr = useAppInstallQr(locale, source);

  return (
    <section aria-labelledby={titleId} className="rounded-3xl border border-[#e5daca] bg-gradient-to-br from-[#fffaf0] to-[#f4f6fb] p-4 text-slate-950 sm:p-6">
      <div className="flex items-center gap-3.5">
        <Image src={APP_INSTALL_ICON} alt="" width={56} height={56} className="h-14 w-14 shrink-0 rounded-2xl shadow-sm" />
        <div className="min-w-0">
          <h2 id={titleId} className="text-lg font-bold leading-tight sm:text-xl">{copy.title}</h2>
          <p className="mt-1 text-sm leading-relaxed text-slate-600">{copy.description}</p>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-4">
        <div className="min-w-0 flex-[1_1_260px]">
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#14284d] px-4 py-2 text-center text-sm font-bold text-white transition-colors hover:bg-[#243f6a] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14284d]"
          >
            {copy.button}
            <ArrowUpRight className="h-4 w-4 shrink-0" aria-hidden="true" />
          </a>
          <ol className="mt-3 space-y-2 border-t border-slate-200 pt-3 text-sm leading-snug text-slate-700">
            {copy.steps.map((step, index) => (
              <li key={step} className="flex items-start gap-2">
                <span aria-hidden="true" className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#e6ebf4] text-xs font-bold text-[#14284d]">{index + 1}</span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
        </div>
        {qr && (
          <figure className="mx-auto w-36 shrink-0 rounded-2xl border border-slate-200 bg-white p-2 text-center">
            <Image
              src={qr}
              alt={locale === 'en' ? 'QR code to install Garabandal+' : 'Código QR para instalar Garabandal+'}
              width={104}
              height={104}
              unoptimized
              className="mx-auto"
            />
            <figcaption className="px-1 pb-1 text-xs font-medium leading-snug text-slate-600">
              {locale === 'en' ? 'Scan with your phone camera' : 'Leia com a câmara do telemóvel'}
            </figcaption>
          </figure>
        )}
      </div>
    </section>
  );
}
