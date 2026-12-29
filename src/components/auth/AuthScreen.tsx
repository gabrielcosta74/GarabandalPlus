'use client';

import { useSiteLocale } from '../../contexts/LocaleContext';
import { Suspense, useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Loader2, Mail } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useLocale } from '../../contexts/LocaleContext';
import { normalizeAuthNextPath } from '../../lib/auth-redirects';
import { signInWithGoogle } from '../../lib/google-sign-in';
import { resolveLoginTarget } from '../../lib/login-routing';
import { isActiveMember } from '../../lib/store-discounts';
import { needsCode } from '../../lib/second-factor';
import { supabaseBrowser } from '../../lib/supabase-browser';
import { buttonClass } from '../home/ui';
import AuthFrame from './AuthFrame';
import CodeStep from './CodeStep';
import { CheckField, Collapse, TextField } from './fields';
import { AUTH_COPY, MIN_PASSWORD, authErrorKey, type AuthErrorKey } from './authCopy';

const RESEND_SECONDS = 60;
const LINK = 'font-semibold text-ink underline decoration-ink/30 underline-offset-4 hover:decoration-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand rounded';
const PRIMARY = 'min-h-14 w-full cursor-pointer text-[17px]! font-semibold! motion-safe:active:scale-[0.98] disabled:pointer-events-none disabled:opacity-60';
const isEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

type FieldErrors = { email?: string; password?: string; terms?: string };

export default function AuthScreen() {
    return <Suspense fallback={<Waiting />}><Screen /></Suspense>;
}

function Waiting() {
    return <main className="flex min-h-[100dvh] items-center justify-center bg-white text-muted"><Loader2 aria-hidden className="size-8 animate-spin" /></main>;
}

/** Entrar e criar conta são o mesmo ecrã: muda o endereço, mas o que já se escreveu fica. */
function Screen() {
    const router = useRouter();
    const pathname = usePathname();
    const search = useSearchParams();
    const { isAuthenticated, isMember, session, loading: authLoading } = useAuth();
    const { locale } = useLocale();
    const { t } = useSiteLocale();
    const isEn = locale === 'en';
    const lang = isEn ? 'en' : 'pt';
    const copy = AUTH_COPY[useSiteLocale().locale === 'es' ? 'es' : lang];
    const creating = pathname?.replace(/\/$/, '').endsWith('/register') ?? false;
    const next = normalizeAuthNextPath(search.get('next'));

    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [accepted, setAccepted] = useState(false);
    const [errors, setErrors] = useState<FieldErrors>({});
    const [failure, setFailure] = useState<AuthErrorKey | null>(search.get('error') ? 'callback' : null);
    const [busy, setBusy] = useState<'form' | 'google' | null>(null);
    const [sentTo, setSentTo] = useState<string | null>(null);

    const emailRef = useRef<HTMLInputElement>(null);
    const passwordRef = useRef<HTMLInputElement>(null);
    const termsRef = useRef<HTMLInputElement>(null);

    // Destino depois de entrar; quem cria conta sem vir de outra página vai para a área pessoal.
    const targetFor = (member: boolean) => {
        if (t.locale === 'es' && !next) return creating || member ? t.urls.member : t.urls.home;
        return creating && !next ? t.urls.member : resolveLoginTarget(next, member, isEn);
    };
    const target = targetFor(isMember);
    const awaitingCode = needsCode(session);
    const signedIn = isAuthenticated && !authLoading && !busy && !awaitingCode;

    useEffect(() => {
        if (signedIn) router.replace(target);
    }, [signedIn, target, router]);

    // Voltar atrás a partir da página da Google devolve esta página como estava.
    useEffect(() => {
        const reset = (event: PageTransitionEvent) => { if (event.persisted) setBusy(null); };
        window.addEventListener('pageshow', reset);
        return () => window.removeEventListener('pageshow', reset);
    }, []);

    if (signedIn) return <Waiting />;
    if (awaitingCode) return <AuthFrame locale={lang}><CodeStep lang={lang} /></AuthFrame>;

    const switchTo = (create: boolean) => {
        if (create === creating || busy) return;
        setErrors({});
        setFailure(null);
        const query = next ? `?next=${encodeURIComponent(next)}` : '';
        window.history.pushState(null, '', `${create ? t.urls.register : t.urls.login}${query}`);
    };

    const confirmationUrl = () => {
        const url = new URL('/auth-callback', window.location.origin);
        url.searchParams.set('locale', locale);
        if (next) url.searchParams.set('next', next);
        return url.toString();
    };

    const logIn = async () => {
        const { data, error } = await supabaseBrowser.auth.signInWithPassword({ email: email.trim(), password: password.trim() });
        if (error) throw error;
        if (needsCode(data.session)) {
            // O ecrã passa sozinho para o código.
            setPassword('');
            setBusy(null);
            return;
        }
        const { data: member } = await supabaseBrowser
            .from('membros')
            .select('is_membro, estado_quota, tipo_subscricao, proxima_quota')
            .eq('id', data.user.id)
            .maybeSingle();
        // Fica a carregar até a página seguinte abrir.
        window.location.assign(targetFor(isActiveMember(member)));
    };

    const signUp = async () => {
        const { data, error } = await supabaseBrowser.auth.signUp({
            email: email.trim(),
            password: password.trim(),
            options: { emailRedirectTo: confirmationUrl(), data: { language: locale, locale } },
        });
        if (error) throw error;
        // O Supabase não diz que a conta existe: devolve-a sem identidades.
        if (data.user?.identities?.length === 0) throw { code: 'user_already_exists' };
        if (data.user?.id) {
            const { error: insertError } = await supabaseBrowser.from('membros').insert({
                id: data.user.id,
                is_membro: false,
                tipo_subscricao: 'regulares',
                data_adesao: new Date().toISOString(),
                estado_quota: 'pendente',
            });
            if (insertError) console.warn('Member record initialization skipped or failed:', insertError.message);
        }
        setSentTo(email.trim());
        setBusy(null);
        window.scrollTo({ top: 0 });
    };

    const fail = (error: unknown) => {
        const key = authErrorKey(error);
        if (key === 'generic') console.error('[Auth]', error);
        setFailure(key);
        setBusy(null);
    };

    /** A conta existe mas falta confirmar o email: manda outra mensagem e mostra o passo seguinte. */
    const sendConfirmation = async () => {
        setBusy('form');
        const { error } = await supabaseBrowser.auth.resend({ type: 'signup', email: email.trim(), options: { emailRedirectTo: confirmationUrl() } });
        if (error) return fail(error);
        setFailure(null);
        setBusy(null);
        setSentTo(email.trim());
        window.scrollTo({ top: 0 });
    };

    const submit = async (event: FormEvent) => {
        event.preventDefault();
        if (busy) return;
        const found: FieldErrors = {
            email: isEmail(email.trim()) ? undefined : copy.fieldErrors.email,
            password: password.trim().length >= (creating ? MIN_PASSWORD : 1) ? undefined : creating ? copy.fieldErrors.newPassword : copy.fieldErrors.password,
            terms: !creating || accepted ? undefined : copy.fieldErrors.terms,
        };
        setErrors(found);
        setFailure(null);
        const first = found.email ? emailRef : found.password ? passwordRef : found.terms ? termsRef : null;
        if (first) {
            first.current?.focus();
            return;
        }
        setBusy('form');
        try {
            await (creating ? signUp() : logIn());
        } catch (error) {
            fail(error);
        }
    };

    const google = async () => {
        setFailure(null);
        setBusy('google');
        try {
            await signInWithGoogle({ locale: lang, next: targetFor(false) });
        } catch (error) {
            console.error('[Auth] Google', error);
            setFailure('generic');
            setBusy(null);
        }
    };

    if (sentTo) {
        return (
            <AuthFrame locale={lang}>
                <CheckEmail email={sentTo} lang={lang} redirectTo={confirmationUrl} onBack={() => { setSentTo(null); setPassword(''); switchTo(false); }} />
            </AuthFrame>
        );
    }

    return (
        <AuthFrame locale={lang}>
            <div key={creating ? 'create' : 'login'} className="checkout-roll w-full" aria-live="polite">
                <h1 className="text-[clamp(2rem,1.7rem+1.3vw,2.75rem)] font-semibold leading-[1.08] tracking-[-0.04em] text-balance">{creating ? copy.createTitle : copy.loginTitle}</h1>
                <p className="mt-2.5 text-[17px] leading-relaxed text-muted text-pretty">{creating ? copy.createText : copy.loginText}</p>
            </div>

            <nav aria-label={copy.modes} className="relative mt-5 grid grid-cols-2 rounded-full bg-ink/[0.07] p-1.5">
                <span aria-hidden className={`absolute inset-y-1.5 left-1.5 w-[calc(50%-0.375rem)] rounded-full bg-white shadow-[0_2px_8px_-2px_rgba(15,27,51,0.2)] transition-transform duration-[420ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${creating ? 'translate-x-full' : ''}`} />
                {([[false, copy.login, t.urls.login], [true, copy.create, t.urls.register]] as const).map(([value, label, href]) => (
                    <a
                        key={label}
                        href={href}
                        aria-current={value === creating ? 'page' : undefined}
                        onClick={(event) => {
                            if (event.metaKey || event.ctrlKey || event.shiftKey) return;
                            event.preventDefault();
                            switchTo(value);
                        }}
                        className={`relative flex h-12 items-center justify-center rounded-full text-base font-semibold transition-colors duration-300 focus-visible:outline-2 focus-visible:outline-brand ${value === creating ? 'text-ink' : 'text-muted hover:text-ink'}`}
                    >{label}</a>
                ))}
            </nav>

            <button type="button" onClick={google} disabled={Boolean(busy)} className={`${buttonClass('secondary', PRIMARY)} mt-4 bg-white! hover:border-ink! hover:text-ink!`}>
                {busy === 'google' ? <Loader2 aria-hidden className="size-5 animate-spin" /> : <GoogleMark />}
                {copy.google}
            </button>

            <p className="mt-4 flex items-center gap-4 text-[15px] text-muted before:h-px before:flex-1 before:bg-ink/10 after:h-px after:flex-1 after:bg-ink/10">{copy.or}</p>

            <form onSubmit={submit} noValidate className="-mt-1">
                <TextField
                    inputRef={emailRef}
                    label={copy.email}
                    name="email"
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    autoCapitalize="none"
                    spellCheck={false}
                    enterKeyHint="next"
                    value={email}
                    error={errors.email}
                    onChange={(event) => { setEmail(event.target.value); setErrors((now) => ({ ...now, email: undefined })); }}
                />
                <div className="mt-1.5">
                    <TextField
                        key={creating ? 'new' : 'current'}
                        inputRef={passwordRef}
                        label={creating ? copy.newPassword : copy.password}
                        name="password"
                        type="password"
                        autoComplete={creating ? 'new-password' : 'current-password'}
                        enterKeyHint={creating ? 'done' : 'go'}
                        value={password}
                        error={errors.password}
                        hint={creating ? copy.passwordHint : undefined}
                        reveal={copy.reveal}
                        corner={creating ? undefined : <Link href={t.urls.forgotPassword} className={`-mb-2 flex min-h-11 items-center text-[15px] ${LINK}`}>{copy.forgot}</Link>}
                        onChange={(event) => { setPassword(event.target.value); setErrors((now) => ({ ...now, password: undefined })); }}
                    />
                </div>

                <Collapse open={creating}>
                    <div className="pt-4">
                        <CheckField inputRef={termsRef} checked={accepted} invalid={Boolean(errors.terms)} onChange={(value) => { setAccepted(value); setErrors((now) => ({ ...now, terms: undefined })); }}>
                            {copy.accept} <Link href={t.urls.terms} target="_blank" className={LINK}>{copy.terms}</Link> {copy.and} <Link href={t.urls.privacy} target="_blank" className={LINK}>{copy.privacy}</Link>.
                        </CheckField>
                        {errors.terms && <p className="checkout-roll text-[15px] font-semibold text-red-800">{errors.terms}</p>}
                    </div>
                </Collapse>

                {failure && (
                    <div key={failure} role="alert" className="checkout-roll mt-5 w-full rounded-xl bg-red-50 px-5 py-4 text-[17px] leading-relaxed text-red-900">
                        <p className="font-semibold">{copy.failures[failure]}</p>
                        {failure === 'exists' && <button type="button" onClick={() => switchTo(false)} className={`mt-1 min-h-11 cursor-pointer text-[17px]! font-semibold! ${LINK}`}>{copy.goLogin}</button>}
                        {failure === 'unconfirmed' && <button type="button" onClick={sendConfirmation} disabled={Boolean(busy)} className={`mt-1 min-h-11 cursor-pointer text-[17px]! font-semibold! ${LINK}`}>{copy.resendConfirm}</button>}
                    </div>
                )}

                <button type="submit" disabled={Boolean(busy)} className={buttonClass('primary', `mt-6 ${PRIMARY}`)}>
                    {busy === 'form' ? <><Loader2 aria-hidden className="size-5 animate-spin" />{creating ? copy.creating : copy.entering}</> : creating ? copy.createButton : copy.login}
                </button>
            </form>

            <p className="mt-7 text-center text-[15px] text-muted">{copy.help} <a href="https://wa.me/351915206815" target="_blank" rel="noopener noreferrer" className={LINK}>{copy.helpLink}</a></p>
        </AuthFrame>
    );
}

function CheckEmail({ email, lang, redirectTo, onBack }: { email: string; lang: 'pt' | 'en'; redirectTo: () => string; onBack: () => void }) {
    const copy = AUTH_COPY[useSiteLocale().locale === 'es' ? 'es' : lang];
    const [seconds, setSeconds] = useState(RESEND_SECONDS);
    const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'failed'>('idle');

    useEffect(() => {
        if (seconds <= 0) return;
        const timer = window.setTimeout(() => setSeconds((value) => value - 1), 1000);
        return () => window.clearTimeout(timer);
    }, [seconds]);

    const resend = async () => {
        setState('sending');
        const { error } = await supabaseBrowser.auth.resend({ type: 'signup', email, options: { emailRedirectTo: redirectTo() } });
        if (error) console.error('[Auth] Resend', error);
        setState(error ? 'failed' : 'sent');
        setSeconds(RESEND_SECONDS);
    };

    return (
        <div className="checkout-roll w-full">
            <span className="flex size-16 items-center justify-center rounded-full bg-brand/10 text-brand"><Mail size={28} aria-hidden /></span>
            <h1 className="mt-6 text-[clamp(2rem,1.7rem+1.3vw,2.75rem)] font-semibold leading-[1.08] tracking-[-0.04em] text-balance">{copy.sentTitle}</h1>
            <p className="mt-3 text-[17px] leading-relaxed text-muted">{copy.sentText} <strong className="break-words font-semibold text-ink">{email}</strong>. {copy.sentAction}</p>
            <p className="mt-5 rounded-xl bg-ink/[0.05] px-5 py-4 text-[17px] leading-relaxed">{copy.spam}</p>
            <button type="button" onClick={onBack} className={buttonClass('primary', `mt-7 ${PRIMARY}`)}>{copy.goLogin}</button>
            <button type="button" onClick={resend} disabled={seconds > 0 || state === 'sending'} className={buttonClass('secondary', `mt-3 ${PRIMARY}`)}>{seconds > 0 ? copy.resendIn(seconds) : copy.resend}</button>
            <p aria-live="polite" className="mt-3 min-h-6 text-center text-[15px] font-semibold">{state === 'sent' ? copy.resent : state === 'failed' ? copy.resendFailed : ''}</p>
        </div>
    );
}

function GoogleMark() {
    return (
        <svg className="size-5" viewBox="0 0 24 24" aria-hidden>
            <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
            <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
            <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
            <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
        </svg>
    );
}
