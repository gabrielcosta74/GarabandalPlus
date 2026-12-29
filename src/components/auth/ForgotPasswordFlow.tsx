'use client';

import { useSiteLocale } from '../../contexts/LocaleContext';
import { FormEvent, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertCircle, Check, KeyRound, Loader2, Mail } from 'lucide-react';
import { captureAnalyticsEvent } from '../../lib/analytics';
import RecoveryShell, {
  recoveryInputClassName,
  recoveryPrimaryButtonClassName,
  recoverySecondaryButtonClassName,
} from './RecoveryShell';

type ForgotPasswordFlowProps = {
  locale: 'pt' | 'en';
};

const RECOVERY_EMAIL_KEY = 'garabandal_recovery_email';
const RESEND_SECONDS = 60;

export default function ForgotPasswordFlow({ locale }: ForgotPasswordFlowProps) {
    const isSpanishUI = useSiteLocale().locale === 'es';
  const isEn = locale === 'en';
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resendSeconds, setResendSeconds] = useState(0);

  const normalizedEmail = email.trim().toLowerCase();
  const canSubmit = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail);

  useEffect(() => {
    if (resendSeconds <= 0) return;
    const timer = window.setInterval(() => {
      setResendSeconds((current) => Math.max(0, current - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendSeconds]);

  const sendRecoveryEmail = async (isResend = false) => {
    if (!canSubmit || loading) return;

    setError(null);
    setLoading(true);

    try {
      const response = await fetch('/api/auth/send-recovery-link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: normalizedEmail, locale }),
      });
      const payload = await response.json().catch(() => ({}));

      if (response.status === 429) {
        const retryAfter = Number(response.headers.get('Retry-After')) || RESEND_SECONDS;
        setResendSeconds(retryAfter);
        throw new Error(isEn
          ? `Please wait ${retryAfter} seconds before trying again.`
          : `Aguarde ${retryAfter} segundos antes de tentar novamente.`);
      }

      if (!response.ok || !payload?.success) {
        throw new Error(isEn
          ? 'We could not send the email. Please try again.'
          : 'Não foi possível enviar o email. Tente novamente.');
      }

      window.sessionStorage.setItem(RECOVERY_EMAIL_KEY, normalizedEmail);
      setSent(true);
      setResendSeconds(RESEND_SECONDS);
      captureAnalyticsEvent(isResend ? 'auth_recovery_resent' : 'auth_recovery_requested', {
        locale,
      });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : (isEn
        ? 'We could not send the email. Please try again.'
        : 'Não foi possível enviar o email. Tente novamente.'));
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void sendRecoveryEmail(false);
  };

  const useCode = () => {
    captureAnalyticsEvent('auth_recovery_code_selected', { locale });
    router.push(isEn ? '/en/auth/update-password?mode=code' : '/auth/update-password?mode=code');
  };

  if (sent) {
    return (
      <RecoveryShell
        locale={locale}
        step={2}
        title={isSpanishUI ? "Ahora abra su correo electrónico" : isEn ? 'Now open your email' : 'Agora abra o seu email'}
        subtitle={isSpanishUI ? "Envimos las instrucciones para:" : isEn ? 'We sent the instructions to:' : 'Enviámos as instruções para:'}
        showHelp
      >
        <div className="rounded-2xl bg-ink/[0.05] p-5">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand text-white">
              <Mail className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="break-all text-[17px] font-semibold">{normalizedEmail}</p>
              <p className="mt-1 text-[15px] leading-relaxed text-muted">
                {isSpanishUI ? "Vea también la carpeta Spam o Lixo." : isEn ? 'Also check your Spam or Junk folder.' : 'Veja também a pasta Spam ou Lixo.'}
              </p>
            </div>
          </div>
        </div>

        <ol className="mt-6 space-y-4" aria-label={isSpanishUI ? "Siguientes pasos" : isEn ? 'Next steps' : 'Próximos passos'}>
          <li className="flex gap-3 text-[17px] leading-7">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-ink text-[15px] font-semibold text-white">1</span>
            <span>{isSpanishUI ? "Abra el correo electrónico enviado por Apostolado." : isEn ? 'Open the email from the Garabandal Apostolate.' : 'Abra o email enviado pelo Apostolado.'}</span>
          </li>
          <li className="flex gap-3 text-[17px] leading-7">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-ink text-[15px] font-semibold text-white">2</span>
            <span>{isSpanishUI ? "Toca \"Definir nueva contraseña\"." : isEn ? 'Tap “Set new password”.' : 'Toque em “Definir nova password”.'}</span>
          </li>
        </ol>

        {error && (
          <div role="alert" className="mt-5 flex gap-3 rounded-xl bg-red-50 px-5 py-4 text-[17px] font-semibold leading-relaxed text-red-900">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <div className="mt-7 space-y-3">
          <button type="button" onClick={useCode} className={recoverySecondaryButtonClassName}>
            <KeyRound className="h-5 w-5" aria-hidden="true" />
            {isSpanishUI ? "Usar código de 6 dígitos" : isEn ? 'Use the 6-digit code' : 'Usar o código de 6 dígitos'}
          </button>

          <button
            type="button"
            onClick={() => void sendRecoveryEmail(true)}
            disabled={loading || resendSeconds > 0}
            className="flex min-h-11 w-full items-center justify-center rounded-xl px-3 text-[15px]! font-semibold! text-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-brand disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading ? (
              <><Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />{isSpanishUI ? "Enviar..." : isEn ? 'Sending…' : 'A enviar…'}</>
            ) : resendSeconds > 0 ? (
              isEn ? `Resend in ${resendSeconds}s` : `Reenviar em ${resendSeconds}s`
            ) : (
              isEn ? 'Resend email' : 'Reenviar email'
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setSent(false);
              setError(null);
            }}
            className="flex min-h-11 w-full items-center justify-center rounded-xl px-3 text-[15px]! font-semibold! text-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-brand"
          >
            {isSpanishUI ? "Cambiar correo electrónico" : isEn ? 'Change email address' : 'Alterar o email'}
          </button>
        </div>
      </RecoveryShell>
    );
  }

  return (
    <RecoveryShell
      locale={locale}
      step={1}
      title={isSpanishUI ? "Recuperar acceso" : isEn ? 'Recover access' : 'Recuperar acesso'}
      subtitle={isSpanishUI ? "Escriba el correo electrónico que usa para entrar." : isEn ? 'Enter the email address you use to sign in.' : 'Escreva o email que usa para entrar.'}
    >
      <form onSubmit={handleSubmit} noValidate>
        {error && (
          <div role="alert" className="mb-5 flex gap-3 rounded-xl bg-red-50 px-5 py-4 text-[17px] font-semibold leading-relaxed text-red-900">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <label htmlFor="recovery-email" className="mb-2 block text-[15px] font-semibold">
          Email
        </label>
        <input
          id="recovery-email"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          spellCheck={false}
          placeholder={isEn ? 'name@example.com' : 'nome@exemplo.com'}
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          disabled={loading}
          aria-invalid={Boolean(email && !canSubmit)}
          className={recoveryInputClassName}
        />

        <button type="submit" disabled={!canSubmit || loading} className={`${recoveryPrimaryButtonClassName} mt-5`}>
          {loading ? (
            <><Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />{isSpanishUI ? "Enviar..." : isEn ? 'Sending…' : 'A enviar…'}</>
          ) : (
            <><Check className="h-5 w-5" aria-hidden="true" />{isSpanishUI ? "Enviar correo" : isEn ? 'Send email' : 'Enviar email'}</>
          )}
        </button>
      </form>
    </RecoveryShell>
  );
}
