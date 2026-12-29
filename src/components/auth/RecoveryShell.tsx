import { useSiteLocale } from '../../contexts/LocaleContext';
import type { ReactNode } from 'react';
import { WHATSAPP_NUMBER } from '../../lib/chat-config';
import { buttonClass } from '../home/ui';
import AuthFrame from './AuthFrame';
import { CONTROL } from './fields';

type RecoveryShellProps = {
  children: ReactNode;
  locale: 'pt' | 'en';
  step: 1 | 2 | 3;
  title: string;
  subtitle?: string;
  align?: 'left' | 'center';
  showHelp?: boolean;
};

export default function RecoveryShell({
  children,
  locale,
  step,
  title,
  subtitle,
  align = 'left',
  showHelp = false,
}: RecoveryShellProps) {
    const isSpanishUI = useSiteLocale().locale === 'es';
  const isEn = locale === 'en';
  const loginPath = isEn ? '/en/login' : '/login';
  const helpMessage = isEn
    ? 'Hello, I need help recovering access to my account.'
    : 'Olá, preciso de ajuda para recuperar o acesso à minha conta.';
  const helpUrl = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(helpMessage)}`;

  return (
    <AuthFrame locale={locale} back={{ href: loginPath, label: isEn ? 'Sign in' : 'Entrar' }}>
      <div className="mb-6" aria-label={isEn ? `Step ${step} of 3` : `Passo ${step} de 3`}>
        <div className="flex gap-2" aria-hidden="true">
          {[1, 2, 3].map((item) => (
            <span key={item} className="h-1 flex-1 overflow-hidden rounded-full bg-ink/10"><span className={`block h-full origin-left rounded-full bg-brand transition-transform duration-[600ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${item <= step ? '' : 'scale-x-0'}`} /></span>
          ))}
        </div>
      </div>

      <div key={title} className="checkout-step">
        <div className={align === 'center' ? 'text-center' : ''}>
          <h1 className="text-[clamp(2rem,1.7rem+1.3vw,2.75rem)] font-semibold leading-[1.08] tracking-[-0.04em] text-balance">{title}</h1>
          {subtitle && <p className="mt-2.5 text-[17px] leading-relaxed text-muted text-pretty">{subtitle}</p>}
        </div>
        <div className="mt-7">{children}</div>
      </div>

      {showHelp && (
        <p className="mt-7 text-center text-[15px] text-muted">
          {isSpanishUI ? "¿Necesita ayuda?" : isEn ? 'Need help?' : 'Precisa de ajuda?'}{' '}
          <a href={helpUrl} target="_blank" rel="noopener noreferrer" className={LINK}>{isSpanishUI ? "Hable con nosotros por WhatsApp" : isEn ? 'Talk to us on WhatsApp' : 'Fale connosco pelo WhatsApp'}</a>
        </p>
      )}
    </AuthFrame>
  );
}

const LINK = 'rounded font-semibold text-ink underline decoration-ink/30 underline-offset-4 hover:decoration-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand';
const BUTTON = 'min-h-14 w-full cursor-pointer text-[17px]! font-semibold! motion-safe:active:scale-[0.98] disabled:pointer-events-none disabled:opacity-45';

export const recoveryInputClassName = CONTROL;
export const recoveryPrimaryButtonClassName = buttonClass('primary', BUTTON);
export const recoverySecondaryButtonClassName = buttonClass('secondary', BUTTON);
