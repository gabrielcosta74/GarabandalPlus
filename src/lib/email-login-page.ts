import { NextResponse } from 'next/server';

type Locale = 'pt' | 'en';
type State = 'confirm' | 'stale' | 'sent' | 'busy';

const COPY = {
  pt: {
    brand: 'Apostolado de Garabandal', login: 'Entrar com a palavra-passe',
    confirm: { title: 'Entrar na sua inscrição', text: '', button: 'Continuar' },
    stale: { title: 'Este link já não abre', text: 'Por segurança, cada link só serve uma vez. Enviamos-lhe outro por email.', button: 'Receber um link novo' },
    sent: { title: 'Veja o seu email', text: 'Enviámos um link novo para', button: '' },
    busy: { title: 'Aguarde uns minutos', text: 'Já enviámos vários links há pouco. Veja também a pasta de spam.', button: '' },
  },
  en: {
    brand: 'Garabandal Apostolate', login: 'Log in with a password',
    confirm: { title: 'Open your registration', text: '', button: 'Continue' },
    stale: { title: 'This link no longer opens', text: 'For your security, each link works only once. We can email you another.', button: 'Get a new link' },
    sent: { title: 'Check your email', text: 'We sent a new link to', button: '' },
    busy: { title: 'Please wait a few minutes', text: 'We have just sent you several links. Check your spam folder too.', button: '' },
  },
};

const STYLE = `*{box-sizing:border-box;margin:0}body{min-height:100dvh;display:flex;flex-direction:column;font-family:Inter,ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif;color:#0f1b33;background:#0f1b33 url(/images/pilgrimages/garabandal-aldeia-1672.webp) 46% 50%/cover fixed;-webkit-font-smoothing:antialiased}
body:before{content:"";position:fixed;inset:0;background:linear-gradient(rgba(15,27,51,.5),rgba(15,27,51,.08) 45%);-webkit-backdrop-filter:blur(5px);backdrop-filter:blur(5px)}
header{position:relative;padding:20px;text-align:center;color:#fff;font-size:15px;font-weight:600;text-shadow:0 1px 12px rgba(15,27,51,.6)}
main{position:relative;flex:1;display:flex;align-items:flex-end;justify-content:center;padding:12px}
section{width:100%;max-width:480px;padding:32px 24px 24px;border-radius:28px;border:1px solid rgba(255,255,255,.6);background:rgba(255,255,255,.92);box-shadow:0 30px 70px -24px rgba(15,27,51,.6)}
h1{font-size:clamp(2rem,1.7rem + 1.3vw,2.75rem);line-height:1.08;letter-spacing:-.04em;font-weight:600;text-wrap:balance}
p{margin-top:12px;font-size:17px;line-height:1.6;color:#5b6475}strong{color:#0f1b33;overflow-wrap:anywhere}
button{width:100%;min-height:56px;margin-top:28px;border:0;border-radius:999px;background:#3563e9;color:#fff;font-family:inherit;font-size:17px;font-weight:600;cursor:pointer;transition:background .2s,transform .2s}button:hover{background:#2b51c7}button:active{transform:scale(.98)}
a{display:flex;justify-content:center;align-items:center;min-height:48px;margin-top:8px;color:#0f1b33;font-size:15px;font-weight:600;text-underline-offset:4px}:focus-visible{outline:2px solid #3563e9;outline-offset:2px}
@media(min-width:640px){main{align-items:center}section{padding:40px}}@media(prefers-reduced-motion:reduce){button{transition:none}}`;

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

/**
 * The page behind a login link in an email. Mail scanners open links, so opening one
 * must not use it up: only the button does. Works without scripts, and loads none,
 * so the signed address never reaches the analytics.
 */
export function emailLoginPage(state: State, locale: Locale, { loginUrl, email = '' }: { loginUrl?: string; email?: string } = {}) {
  const { brand, login, [state]: copy } = COPY[locale];
  const html = `<!doctype html><html lang="${locale}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>${copy.title} · ${brand}</title><style>${STYLE}</style></head><body><header>${brand}</header><main><section><h1>${copy.title}</h1>${copy.text ? `<p>${copy.text}${email ? ` <strong>${escapeHtml(email)}</strong>.` : ''}</p>` : ''}${copy.button ? `<form method="post"><button name="action" value="${state === 'stale' ? 'renew' : 'login'}">${copy.button}</button></form>` : ''}${loginUrl ? `<a href="${escapeHtml(loginUrl)}">${login}</a>` : ''}</section></main></body></html>`;
  return new NextResponse(html, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'private, no-store',
      'Referrer-Policy': 'no-referrer',
      'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
      'X-Robots-Tag': 'noindex, nofollow',
    },
  });
}

/** Enough to recognise one's own address, not enough to learn somebody else's. */
export const maskEmail = (email: string) => email.replace(/^(.)[^@]*/, '$1•••');
