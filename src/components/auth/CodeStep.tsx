'use client';

import { useSiteLocale } from '../../contexts/LocaleContext';
import { useState, type FormEvent } from 'react';
import { Loader2 } from 'lucide-react';
import { authenticators, verifyCode } from '../../lib/admin-factors';
import { supabaseBrowser } from '../../lib/supabase-browser';
import CodeInput from '../admin/security/CodeInput';
import { buttonClass } from '../home/ui';
import { AUTH_COPY } from './authCopy';

const BUTTON = 'min-h-14 w-full cursor-pointer text-[17px]! font-semibold! motion-safe:active:scale-[0.98] disabled:pointer-events-none disabled:opacity-60';

/** O segundo passo de entrar, para contas com um telemóvel ligado. Ao confirmar, a sessão muda e a página segue sozinha. */
export default function CodeStep({ lang }: { lang: 'pt' | 'en' }) {
    const copy = AUTH_COPY[useSiteLocale().locale === 'es' ? 'es' : lang].code;
    const [code, setCode] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const confirm = async (value: string) => {
        if (busy || value.length !== 6) return;
        setBusy(true);
        setError(null);
        try {
            const result = await verifyCode(value, (await authenticators()).map((phone) => phone.id));
            if (result.ok) return;
            setError(copy.failures[result.reason]);
        } catch {
            setError(copy.failures.offline);
        }
        setCode('');
        setBusy(false);
    };

    return (
        <form onSubmit={(event: FormEvent) => { event.preventDefault(); void confirm(code); }} noValidate aria-busy={busy} className="ph-no-capture checkout-roll w-full">
            <h1 className="text-[clamp(2rem,1.7rem+1.3vw,2.75rem)] font-semibold leading-[1.08] tracking-[-0.04em] text-balance">{copy.title}</h1>
            <p id="login-code-help" className="mb-7 mt-2.5 text-[17px] leading-relaxed text-muted text-pretty">{copy.text}</p>
            <CodeInput id="login-code" label={copy.label} value={code} busy={busy} invalid={!!error} describedBy="login-code-help" onChange={(value) => { setCode(value); if (value) setError(null); }} onComplete={confirm} />
            {error && <p role="alert" className="checkout-roll mt-5 rounded-xl bg-red-50 px-5 py-4 text-[17px] font-semibold leading-relaxed text-red-900">{error}</p>}
            <button type="submit" disabled={busy || code.length !== 6} className={buttonClass('primary', `mt-7 ${BUTTON}`)}>
                {busy ? <><Loader2 aria-hidden className="size-5 animate-spin" />{copy.confirming}</> : copy.confirm}
            </button>
            <button type="button" disabled={busy} onClick={() => supabaseBrowser.auth.signOut({ scope: 'local' })} className={buttonClass('secondary', `mt-3 ${BUTTON}`)}>{copy.leave}</button>
        </form>
    );
}
