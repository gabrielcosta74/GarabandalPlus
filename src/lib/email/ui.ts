/**
 * As peças de todos os emails. Uma só linguagem: página branca, uma coluna,
 * texto à esquerda, hierarquia feita com tamanho e espaço, linhas finas e um
 * único botão azul. Sem cartões dentro de cartões, etiquetas em maiúsculas,
 * sombras ou emojis.
 *
 * Tabelas e estilos inline, para o Gmail, o Outlook e o Mail mostrarem o mesmo.
 */
import { APP_URL, ASSETS_URL } from '../config';
import { EMAIL_FONT_STACK, EMAIL_FONT_URL, EMAIL_THEME as T } from './theme';

export type EmailLocale = 'pt' | 'en';

export const WHATSAPP_CONTACT_URL = 'https://wa.me/351915206815';
export const CONTACT_EMAIL_ADDRESS = 'geral@apostoladodegarabandal.com';
const LOGO = '/images/app-icon-512.png';

const FONT = `font-family:${EMAIL_FONT_STACK};`;
export const LINK_STYLE = `color:${T.brand700};font-weight:500;text-decoration:underline;text-underline-offset:2px;`;
const table = 'role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"';

export const escapeHtml = (value: string) =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');

/* ------------------------------- Contactos -------------------------------- */
/* Os emails saem de no-reply@: nunca pedir para responder. */

export const contactWa = `<a href="${WHATSAPP_CONTACT_URL}" style="${LINK_STYLE}">WhatsApp</a>`;
export const contactMail = `<a href="mailto:${CONTACT_EMAIL_ADDRESS}" style="${LINK_STYLE}">${CONTACT_EMAIL_ADDRESS}</a>`;

/* --------------------------------- Página --------------------------------- */

export const Layout = ({
  title,
  preview,
  children,
  locale = 'pt',
  unsubscribeUrl,
}: {
  title: string;
  preview?: string;
  children: string;
  /** Em espanhol só existem os emails da renovação automática da quota. */
  locale?: EmailLocale | 'es';
  unsubscribeUrl?: string | null;
}) => {
  const isEn = locale === 'en';
  const isEs = locale === 'es';
  const site = isEn ? `${APP_URL}/en` : isEs ? `${APP_URL}/es` : APP_URL;
  const address = process.env.MARKETING_FOOTER_ADDRESS;
  const footerLink = `color:${T.muted};text-decoration:underline;text-underline-offset:2px;`;
  return `<!DOCTYPE html>
<html lang="${locale}" xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="X-UA-Compatible" content="IE=edge">
  <meta name="x-apple-disable-message-reformatting">
  <meta name="format-detection" content="telephone=no, date=no, address=no, email=no">
  <meta name="color-scheme" content="light only">
  <meta name="supported-color-schemes" content="light">
  <title>${title}</title>
  <!--[if !mso]><!--><link href="${EMAIL_FONT_URL}" rel="stylesheet"><!--<![endif]-->
  <!--[if mso]>
  <noscript><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml></noscript>
  <style>* { font-family: 'Segoe UI', Arial, sans-serif !important; }</style>
  <![endif]-->
  <style>
    :root { color-scheme: light only; supported-color-schemes: light; }
    html, body { margin:0 !important; padding:0 !important; width:100% !important; background:${T.white} !important; }
    * { -ms-text-size-adjust:100%; -webkit-text-size-adjust:100%; }
    table, td { mso-table-lspace:0pt !important; mso-table-rspace:0pt !important; }
    img { -ms-interpolation-mode:bicubic; border:0; outline:none; text-decoration:none; }
    .btn-brand:hover { background:${T.brand700} !important; }
    @media only screen and (max-width:620px) {
      .px { padding-left:22px !important; padding-right:22px !important; }
      .top { padding-top:24px !important; }
      .h1 { font-size:28px !important; line-height:34px !important; }
      .btn { width:100% !important; }
      .btn a { display:block !important; }
      .code { font-size:34px !important; letter-spacing:7px !important; padding-left:7px !important; }
    }
    [data-ogsc] body, [data-ogsb] body, [data-ogsb] .page { background:${T.white} !important; }
    [data-ogsc] .ink { color:${T.ink} !important; }
    [data-ogsc] .btn-brand a { color:${T.white} !important; }
  </style>
</head>
<body bgcolor="${T.white}" style="margin:0;padding:0;background:${T.white};${FONT}color:${T.inkSoft};-webkit-font-smoothing:antialiased;">
  <div style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all;color:${T.white};">${preview || title}</div>
  <table ${table} bgcolor="${T.white}" class="page" style="width:100%;background:${T.white};">
    <tr>
      <td align="center" style="padding:0;">
        <!--[if mso]><table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
        <table ${table} style="width:100%;max-width:600px;margin:0 auto;">
          <tr>
            <td class="px top" style="padding:40px 32px 0;">
              <a href="${site}" style="text-decoration:none;">
                <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
                  <td valign="middle" style="padding:0 10px 0 0;"><img src="${ASSETS_URL}${LOGO}" width="32" height="32" alt="" style="display:block;width:32px;height:32px;border-radius:8px;"></td>
                  <td valign="middle" class="ink" style="${FONT}font-size:16px;line-height:22px;font-weight:600;letter-spacing:-0.2px;color:${T.ink};">${isEn ? 'Garabandal Apostolate' : 'Apostolado de Garabandal'}</td>
                </tr></table>
              </a>
            </td>
          </tr>
          <tr><td>${children}</td></tr>
          <tr>
            <td class="px" style="padding:24px 32px 48px;">
              <table ${table}><tr><td style="border-top:1px solid ${T.line};padding:24px 0 0;${FONT}font-size:13px;line-height:21px;color:${T.muted};">
                <p style="margin:0;"><span class="ink" style="color:${T.ink};font-weight:600;">${isEn ? 'Need help?' : isEs ? '¿Necesitas ayuda?' : 'Precisa de ajuda?'}</span> ${isEn ? `Message us on <a href="${WHATSAPP_CONTACT_URL}" style="${footerLink}">WhatsApp</a> or email` : isEs ? `Escríbenos por <a href="${WHATSAPP_CONTACT_URL}" style="${footerLink}">WhatsApp</a> o a` : `Fale conosco pelo <a href="${WHATSAPP_CONTACT_URL}" style="${footerLink}">WhatsApp</a> ou por`} <a href="mailto:${CONTACT_EMAIL_ADDRESS}" style="${footerLink}">${CONTACT_EMAIL_ADDRESS}</a>.</p>
                <p style="margin:12px 0 0;">Apostolado de Garabandal${address ? `<br>${address}` : ''}</p>
                ${unsubscribeUrl ? `<p style="margin:12px 0 0;">${isEn ? `No longer want these emails? You can <a href="${unsubscribeUrl}" style="${footerLink}">unsubscribe</a>.` : `Não quer mais receber estes emails? Pode <a href="${unsubscribeUrl}" style="${footerLink}">cancelar a inscrição</a>.`}</p>` : ''}
              </td></tr></table>
            </td>
          </tr>
        </table>
        <!--[if mso]></td></tr></table><![endif]-->
      </td>
    </tr>
  </table>
</body>
</html>`;
};

/** Título do email. Com `image`, a fotografia vai por cima, limpa, sem texto em cima dela. */
export const Header = ({ title, subtitle, image, imageAlt }: { title: string; subtitle?: string; image?: string; imageAlt?: string }) => `
<table ${table}>
  ${image ? `<tr><td class="px" style="padding:28px 32px 0;">${Photo(image, imageAlt)}</td></tr>` : ''}
  <tr>
    <td class="px" style="padding:${image ? '32px' : '40px'} 32px 0;">
      <h1 class="h1 ink" style="margin:0;${FONT}font-size:34px;line-height:41px;font-weight:600;letter-spacing:-0.9px;color:${T.ink};">${title}</h1>
      ${subtitle ? `<p style="margin:10px 0 0;${FONT}font-size:17px;line-height:26px;color:${T.muted};">${subtitle}</p>` : ''}
    </td>
  </tr>
</table>`;

export const Section = ({ children }: { children: string }) => `
<table ${table}>
  <tr>
    <td class="px" style="padding:26px 32px 14px;${FONT}font-size:16px;line-height:26px;color:${T.inkSoft};">
      ${children}
    </td>
  </tr>
</table>`;

/* --------------------------------- Texto ---------------------------------- */

export const Text = (text: string, style = '') =>
  `<p style="margin:0 0 16px;${FONT}font-size:16px;line-height:26px;color:${T.inkSoft};${style}">${text}</p>`;

/** Letra pequena: avisos de segurança, notas de rodapé. */
export const Note = (text: string) =>
  `<p style="margin:0 0 16px;${FONT}font-size:14px;line-height:22px;color:${T.muted};">${text}</p>`;

export const HeadingSmall = (text: string) =>
  `<h2 class="ink" style="margin:32px 0 10px;${FONT}font-size:20px;line-height:27px;font-weight:600;letter-spacing:-0.35px;color:${T.ink};">${text}</h2>`;

/* --------------------------------- Blocos --------------------------------- */

/** Fundo claro e cantos redondos, sem contorno. Para tabelas de dados e notas. */
const panel = (inner: string, padding: string) => `
<table ${table} style="margin:24px 0;border-collapse:separate;">
  <tr><td bgcolor="${T.paper}" style="background:${T.paper};border-radius:16px;padding:${padding};">${inner}</td></tr>
</table>`;

export const Card = ({ children }: { children: string }) => panel(children, '8px 22px');

export const NotePanel = (title: string, body: string) => panel(`
  <p class="ink" style="margin:0;${FONT}font-size:16px;line-height:24px;font-weight:600;color:${T.ink};">${title}</p>
  <p style="margin:4px 0 0;${FONT}font-size:15px;line-height:24px;color:${T.muted};">${body}</p>`, '20px 22px');

/** Um número ou preço em destaque, com uma linha de contexto. */
export const Highlight = ({ value, text, extra = '' }: { value: string; text?: string; extra?: string }) => panel(`
  <p class="ink" style="margin:0;${FONT}font-size:28px;line-height:35px;font-weight:600;letter-spacing:-0.7px;color:${T.ink};">${value}</p>
  ${text ? `<p style="margin:6px 0 0;${FONT}font-size:15px;line-height:24px;color:${T.muted};">${text}</p>` : ''}${extra}`, '22px');

// Tabela (não flex): o Outlook ignora display:flex e empilhava rótulo e valor.
export const InfoRow = ({ label, value, isLast = false }: { label: string; value: string | number; isLast?: boolean }) => {
  const line = isLast ? '' : `border-bottom:1px solid ${T.line};`;
  return `
<table ${table}>
  <tr>
    <td valign="top" style="padding:13px 16px 13px 0;${line}${FONT}font-size:15px;line-height:22px;color:${T.muted};">${label}</td>
    <td valign="top" align="right" class="ink" style="padding:13px 0;${line}${FONT}font-size:15px;line-height:22px;font-weight:500;color:${T.ink};text-align:right;">${value}</td>
  </tr>
</table>`;
};

const listRow = (inner: string, first: boolean) =>
  `<tr>${inner.replace(/%LINE%/g, first ? '' : `border-top:1px solid ${T.line};`)}</tr>`;

export const List = (title: string, items: string[]) => `
${title ? HeadingSmall(title) : ''}
<table ${table} style="margin:0 0 24px;">
  ${items.map((item, i) => listRow(`<td style="padding:12px 0;%LINE%${FONT}font-size:16px;line-height:25px;color:${T.inkSoft};">${item}</td>`, i === 0)).join('')}
</table>`;

export const Steps = (title: string, steps: string[]) => `
${title ? HeadingSmall(title) : ''}
<table ${table} style="margin:0 0 24px;">
  ${steps.map((step, i) => listRow(`
    <td width="30" valign="top" class="ink" style="width:30px;padding:12px 0;%LINE%${FONT}font-size:16px;line-height:25px;font-weight:600;color:${T.ink};">${i + 1}</td>
    <td valign="top" style="padding:12px 0;%LINE%${FONT}font-size:16px;line-height:25px;color:${T.inkSoft};">${step}</td>`, i === 0)).join('')}
</table>`;

/** Linhas com título e explicação, separadas por uma linha fina. */
export const TitledList = (items: { title: string; body: string }[]) => List('', items.map((item) =>
  `<span class="ink" style="color:${T.ink};font-weight:600;">${item.title}</span><br><span style="color:${T.muted};">${item.body}</span>`));

/** O código de 6 dígitos: grande, na letra do site, e fácil de copiar. */
export const Code = (code: string, label = '') => panel(`
  ${label ? `<p style="margin:0 0 8px;${FONT}font-size:14px;line-height:20px;color:${T.muted};text-align:center;">${label}</p>` : ''}
  <p class="code ink" style="margin:0;padding:0 0 0 10px;${FONT}font-size:40px;line-height:48px;font-weight:600;letter-spacing:10px;font-variant-numeric:tabular-nums;color:${T.ink};text-align:center;white-space:nowrap;">${code}</p>`, '26px 12px');

/* --------------------------------- Imagem --------------------------------- */

export function Photo(src: string, alt = '') {
  return `<img src="${src}" width="536" alt="${alt}" style="display:block;width:100%;max-width:536px;height:auto;border:0;border-radius:16px;">`;
}

/** Fotografia com título e texto por baixo. `meta` é só para factos (datas, vagas). */
export const Feature = ({ image, title, desc = '', meta = '', url }: { image?: string | null; title: string; desc?: string; meta?: string; url?: string }) => `
<table ${table} style="margin:28px 0;">
  ${image ? `<tr><td style="padding:0 0 18px;">${url ? `<a href="${url}" style="text-decoration:none;">${Photo(image)}</a>` : Photo(image)}</td></tr>` : ''}
  <tr><td>
    <p class="ink" style="margin:0;${FONT}font-size:20px;line-height:27px;font-weight:600;letter-spacing:-0.35px;color:${T.ink};">${url ? `<a href="${url}" style="color:${T.ink};text-decoration:none;">${title}</a>` : title}</p>
    ${meta ? `<p style="margin:4px 0 0;${FONT}font-size:15px;line-height:23px;color:${T.muted};">${meta}</p>` : ''}
    ${desc ? `<p style="margin:8px 0 0;${FONT}font-size:16px;line-height:26px;color:${T.inkSoft};">${desc}</p>` : ''}
  </td></tr>
</table>`;

/** Miniatura à esquerda, texto à direita. */
export const MediaRow = ({ image, title, body, url, linkLabel }: { image?: string | null; title: string; body?: string; url?: string; linkLabel?: string }) => `
<table ${table} style="margin:0;">
  <tr>
    ${image ? `<td width="112" valign="top" style="width:112px;padding:20px 20px 20px 0;border-top:1px solid ${T.line};"><img src="${image}" width="112" alt="" style="display:block;width:112px;max-width:112px;height:auto;border-radius:10px;"></td>` : ''}
    <td valign="${url ? 'middle' : 'top'}" style="padding:20px 0;border-top:1px solid ${T.line};">
      <p class="ink" style="margin:0;${FONT}font-size:17px;line-height:24px;font-weight:600;letter-spacing:-0.2px;color:${T.ink};">${title}</p>
      ${body ? `<p style="margin:4px 0 0;${FONT}font-size:15px;line-height:23px;color:${T.muted};">${body}</p>` : ''}
      ${url && linkLabel ? `<p style="margin:10px 0 0;${FONT}font-size:15px;line-height:22px;"><a href="${url}" style="${LINK_STYLE}">${linkLabel}</a></p>` : ''}
    </td>
  </tr>
</table>`;

export const Quote = (text: string, author: string) => `
<table ${table} style="margin:30px 0;">
  <tr><td>
    <p class="ink" style="margin:0;${FONT}font-size:19px;line-height:29px;font-weight:500;letter-spacing:-0.25px;color:${T.ink};">&ldquo;${text}&rdquo;</p>
    <p style="margin:8px 0 0;${FONT}font-size:15px;line-height:22px;color:${T.muted};">${author}</p>
  </td></tr>
</table>`;

/* --------------------------- Peças com os dados da pessoa --------------------------- */
/* O texto recebido já deve vir com escapeHtml quando é escrito por alguém. */

/** Factos aos pares, em duas colunas: nome e datas, quarto e lugares… */
const factGrid = (facts: { label: string; value: string }[], colors: { label: string; value: string }) => {
  const cell = (fact?: { label: string; value: string }) => `
    <td width="50%" valign="top" style="width:50%;padding:14px 12px 0 0;">${fact ? `
      <p style="margin:0;${FONT}font-size:13px;line-height:18px;color:${colors.label};">${fact.label}</p>
      <p style="margin:2px 0 0;${FONT}font-size:16px;line-height:23px;font-weight:600;letter-spacing:-0.2px;color:${colors.value};">${fact.value}</p>` : ''}
    </td>`;
  let rows = '';
  for (let i = 0; i < facts.length; i += 2) rows += `<tr>${cell(facts[i])}${cell(facts[i + 1])}</tr>`;
  return `<table ${table}>${rows}</table>`;
};

/** Bilhete de viagem: o nome da peregrinação, o percurso e os factos da pessoa. */
export const Ticket = ({ title, route, facts, footer = '' }: {
  title: string;
  /** Paragens por ordem; mostra-se numa linha: Fátima · Garabandal · Lourdes. */
  route?: string[];
  facts: { label: string; value: string }[];
  /** HTML por baixo do picotado: `Progress`, um preço… */
  footer?: string;
}) => `
<table ${table} style="margin:24px 0;border-collapse:separate;">
  <tr><td bgcolor="${T.paper}" style="background:${T.paper};border-radius:16px 16px ${footer ? '0 0' : '16px 16px'};padding:22px 22px 24px;">
    <p class="ink" style="margin:0;${FONT}font-size:20px;line-height:27px;font-weight:600;letter-spacing:-0.35px;color:${T.ink};">${title}</p>
    ${route?.length ? `<p style="margin:4px 0 0;${FONT}font-size:15px;line-height:23px;color:${T.muted};">${route.join(' &middot; ')}</p>` : ''}
    ${factGrid(facts, { label: T.muted, value: T.ink })}
  </td></tr>
  ${footer ? `<tr><td bgcolor="${T.paper}" style="background:${T.paper};border-radius:0 0 16px 16px;border-top:2px dashed ${T.white};padding:20px 22px 22px;">${footer}</td></tr>` : ''}
</table>`;

/** Barra de progresso (o que já está pago). `percent` de 0 a 100. */
export const Progress = ({ percent, left, right }: { percent: number; left?: string; right?: string }) => {
  const done = Math.round(Math.min(100, Math.max(0, Number(percent) || 0)));
  const bar = (width: number, color: string) => width > 0
    ? `<td width="${width}%" height="8" bgcolor="${color}" style="width:${width}%;height:8px;line-height:8px;font-size:0;background:${color};border-radius:4px;">&nbsp;</td>` : '';
  return `
<table ${table}><tr>${bar(done, T.brand)}${bar(100 - done, '#dbe2ee')}</tr></table>
${left || right ? `<table ${table}><tr>
  <td style="padding:10px 0 0;${FONT}font-size:14px;line-height:20px;color:${T.ink};font-weight:500;">${left || ''}</td>
  <td align="right" style="padding:10px 0 0;${FONT}font-size:14px;line-height:20px;color:${T.muted};text-align:right;">${right || ''}</td>
</tr></table>` : ''}`;
};

/** Cartão de membro, no azul da marca. */
export const MemberCard = ({ name, facts, locale = 'pt' }: {
  name: string;
  facts: { label: string; value: string }[];
  locale?: EmailLocale;
}) => `
<table ${table} style="margin:24px 0;border-collapse:separate;">
  <tr><td bgcolor="${T.brand}" style="background:${T.brand};border-radius:18px;padding:24px 24px 26px;">
    <table ${table}><tr>
      <td valign="middle" style="${FONT}font-size:15px;line-height:22px;font-weight:600;color:${T.white};">${locale === 'en' ? 'Garabandal Apostolate' : 'Apostolado de Garabandal'}</td>
      <td valign="middle" align="right" width="36"><img src="${ASSETS_URL}${LOGO}" width="36" height="36" alt="" style="display:block;width:36px;height:36px;border-radius:9px;"></td>
    </tr></table>
    <p style="margin:44px 0 0;${FONT}font-size:26px;line-height:32px;font-weight:600;letter-spacing:-0.6px;color:${T.white};">${name}</p>
    ${factGrid(facts, { label: '#dbe5ff', value: T.white })}
  </td></tr>
</table>`;

/** Duas imagens lado a lado, com legenda (hoje e projeto). No telemóvel ficam também lado a lado. */
export const PhotoPair = (left: { src: string; alt: string; caption: string }, right: { src: string; alt: string; caption: string }) => {
  const cell = (p: { src: string; alt: string; caption: string }, pad: string) => `
    <td width="50%" valign="top" style="width:50%;padding:${pad};">
      <img src="${p.src}" width="262" alt="${p.alt}" style="display:block;width:100%;max-width:262px;height:auto;border-radius:14px;">
      <p style="margin:8px 0 0;${FONT}font-size:14px;line-height:20px;color:${T.muted};">${p.caption}</p>
    </td>`;
  return `<table ${table} style="margin:24px 0;"><tr>${cell(left, '0 6px 0 0')}${cell(right, '0 0 0 6px')}</tr></table>`;
};

/** Fecho assinado por uma pessoa. Só com nomes reais e confirmados. */
export const SignedNote = ({ text, name, role }: { text: string; name: string; role?: string }) => `
<table ${table} style="margin:28px 0;"><tr><td>
  <p style="margin:0;${FONT}font-size:16px;line-height:26px;color:${T.inkSoft};">${text}</p>
  <p class="ink" style="margin:14px 0 0;${FONT}font-size:16px;line-height:23px;font-weight:600;color:${T.ink};">${name}</p>
  ${role ? `<p style="margin:0;${FONT}font-size:14px;line-height:21px;color:${T.muted};">${role}</p>` : ''}
</td></tr></table>`;

/* --------------------------------- Botões --------------------------------- */

export const Button = ({ label, url, variant = 'primary', size = 'md', newTab = false }: {
  label: string;
  url: string;
  variant?: 'primary' | 'outline';
  /** `lg` ocupa toda a largura: para emails cuja única ação é clicar. */
  size?: 'md' | 'lg';
  newTab?: boolean;
}) => {
  const primary = variant === 'primary';
  const bg = primary ? T.brand : T.white;
  const large = size === 'lg';
  return `
<table role="presentation" cellpadding="0" cellspacing="0" border="0" class="btn" ${large ? 'width="100%"' : ''} style="margin:26px 0;border-collapse:separate;${large ? 'width:100%;' : ''}">
  <tr>
    <td align="center" bgcolor="${bg}" class="${primary ? 'btn-brand' : ''}" style="background:${bg};border-radius:999px;border:1px solid ${primary ? T.brand : '#cbd3e1'};">
      <a href="${url}"${newTab ? ' target="_blank" rel="noopener noreferrer"' : ''} style="display:${large ? 'block' : 'inline-block'};padding:14px 28px;border-radius:999px;${FONT}font-size:16px;line-height:22px;font-weight:600;letter-spacing:-0.1px;color:${primary ? T.white : T.ink};text-align:center;text-decoration:none;">${label}</a>
    </td>
  </tr>
</table>`;
};

export const WhatsAppButton = (locale: EmailLocale = 'pt') => Button({
  label: locale === 'en' ? 'Chat with us on WhatsApp' : 'Falar pelo WhatsApp',
  url: WHATSAPP_CONTACT_URL,
  variant: 'outline',
});
