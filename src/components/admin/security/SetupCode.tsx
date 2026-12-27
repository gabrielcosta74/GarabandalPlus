'use client';

import { useMemo, useState } from 'react';
import { qrPath } from '../../../lib/qr-path';

const LINK = 'cursor-pointer font-semibold! text-brand-700 underline-offset-4 hover:underline';

/** The QR code to scan, and the same key in text for whoever is on the phone itself. */
export default function SetupCode({ uri, secret }: { uri: string; secret: string }) {
  const { path, size } = useMemo(() => qrPath(uri), [uri]);
  const [showKey, setShowKey] = useState(false);
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(secret);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch { /* The key stays on screen to be typed. */ }
  };

  return (
    <div className="text-center">
      <div className="mx-auto w-fit rounded-2xl bg-white p-5 ring-1 ring-line">
        <svg role="img" aria-label="Código QR para ligar o telemóvel" viewBox={`0 0 ${size} ${size}`} className="block size-[204px]">
          <path d={path} fill="#0f1b33" fillRule="evenodd" />
        </svg>
      </div>

      {showKey ? (
        <div className="mt-4">
          <p className="text-sm text-muted">Na aplicação, escolhe escrever a chave e cola esta:</p>
          <p className="mx-auto mt-1.5 max-w-[320px] font-semibold tracking-[0.06em] [overflow-wrap:anywhere]">{secret.match(/.{1,4}/g)?.join(' ')}</p>
          <button type="button" onClick={copy} className={`${LINK} mt-1.5 min-h-9`}>{copied ? 'Copiada' : 'Copiar chave'}</button>
        </div>
      ) : (
        <div className="mt-3 flex flex-wrap justify-center gap-x-6">
          <a href={uri} className={`${LINK} inline-flex min-h-9 items-center lg:hidden`}>Abrir na aplicação</a>
          <button type="button" onClick={() => setShowKey(true)} className={`${LINK} min-h-9`}>Não consigo ler o código</button>
        </div>
      )}
    </div>
  );
}
