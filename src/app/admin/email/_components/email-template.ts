import { EMAIL_FONT_STACK, EMAIL_THEME } from '../../../../lib/email/theme';
import { EMAIL_FONT, inlineEmailStyles } from './email-html';

/**
 * Modelo do Apostolado para os emails escritos na caixa geral, e a assinatura.
 *
 * Tudo em tabelas e estilos inline: é o único HTML que o Gmail, o Outlook
 * (incluindo o do Windows) e o Mail do iPhone mostram da mesma maneira.
 */

const SITE = 'https://apostoladodegarabandal.com';
const LOGO = `${SITE}/images/app-icon-512.png`;
const HANDWRITTEN = `${SITE}/images/assinatura-garabandal.png`;

const INK = EMAIL_THEME.ink;
const TEXT = EMAIL_THEME.inkSoft;
const MUTED = EMAIL_THEME.muted;
const LINE = EMAIL_THEME.line;

export type SignatureSettings = {
    enabled: boolean;
    name: string;
    role: string;
    phone: string;
    handwritten: boolean;
};

export const DEFAULT_SIGNATURE: SignatureSettings = {
    enabled: true,
    name: 'Rui Costa',
    role: 'Apostolado de Garabandal',
    phone: '',
    handwritten: false,
};

const esc = (value: string) =>
    value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Com `logo` a assinatura leva o ícone; dentro do modelo não, que o cabeçalho já o tem. */
export function signatureHtml(sig: SignatureSettings, from: string | null, { logo = true }: { logo?: boolean } = {}) {
    if (!sig.enabled || !sig.name.trim()) return '';
    const email = from || 'geral@apostoladodegarabandal.com';
    const phone = sig.phone.trim();
    const contacts = [
        `<a href="mailto:${esc(email)}" style="color:${MUTED};text-decoration:none;">${esc(email)}</a>`,
        `<a href="${SITE}" style="color:${MUTED};text-decoration:none;">apostoladodegarabandal.com</a>`,
        ...(phone ? [`<a href="tel:${esc(phone.replace(/[^\d+]/g, ''))}" style="color:${MUTED};text-decoration:none;">${esc(phone)}</a>`] : []),
    // Espaços normais à volta do "·": a linha tem de poder partir no telemóvel.
    ].join(`<span style="color:#cbd5e1;"> &nbsp;·&nbsp; </span>`);

    return `
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin-top:28px;border-collapse:collapse;">
  ${sig.handwritten ? `<tr><td style="padding:0 0 2px;"><img src="${HANDWRITTEN}" width="132" alt="" style="display:block;width:132px;height:auto;border:0;margin-left:-14px;" /></td></tr>` : ''}
  <tr>
    <td style="padding:0;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;">
        <tr>
          ${logo ? `<td valign="middle" style="padding:0 14px 0 0;">
            <img src="${LOGO}" width="46" height="46" alt="Apostolado de Garabandal" style="display:block;width:46px;height:46px;border:0;border-radius:10px;" />
          </td>` : ''}
          <td valign="middle" style="padding:0;">
            <div style="font-family:${EMAIL_FONT_STACK};font-size:16px;line-height:1.35;color:${INK};font-weight:600;">${esc(sig.name.trim())}</div>
            ${sig.role.trim() ? `<div style="font-family:${EMAIL_FONT};font-size:13px;line-height:1.5;color:${MUTED};">${esc(sig.role.trim())}</div>` : ''}
            <div style="font-family:${EMAIL_FONT};font-size:12.5px;line-height:1.6;color:${MUTED};">${contacts}</div>
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>`.trim();
}

/** Texto simples da assinatura (parte text/plain do email). */
export function signatureText(sig: SignatureSettings, from: string | null) {
    if (!sig.enabled || !sig.name.trim()) return '';
    return ['--', sig.name.trim(), sig.role.trim(), [from || 'geral@apostoladodegarabandal.com', 'apostoladodegarabandal.com', sig.phone.trim()].filter(Boolean).join(' · ')]
        .filter(Boolean)
        .join('\n');
}

const quoteBlock = (quote: string) =>
    quote ? `<div style="margin-top:28px;padding-top:14px;border-top:1px solid #e5e7eb;font-family:${EMAIL_FONT};font-size:13px;line-height:1.5;color:#6b7280;">${inlineEmailStyles(quote)}</div>` : '';

/**
 * Junta texto + assinatura + mensagem original. Com `branded`, dentro do
 * modelo do Apostolado (logótipo, texto e rodapé); sem ele, como um
 * email normal.
 */
export function buildEmail({ body, quote, signature, from, branded }: {
    body: string;
    quote?: string;
    signature: SignatureSettings;
    from: string | null;
    branded: boolean;
}) {
    const content = `${inlineEmailStyles(body)}${signatureHtml(signature, from, { logo: !branded })}${quoteBlock(quote || '')}`;

    if (!branded) {
        return `<div style="font-family:${EMAIL_FONT};font-size:14px;line-height:1.6;color:${TEXT};">${content}</div>`;
    }

    return `<!doctype html>
<html lang="pt">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<meta name="color-scheme" content="light" />
<meta name="supported-color-schemes" content="light" />
<style>
  @media (max-width: 480px) {
    .mbx-pad { padding-left: 20px !important; padding-right: 20px !important; }
    .mbx-outer { padding: 12px 6px !important; }
  }
</style>
</head>
<body style="margin:0;padding:0;background:#ffffff;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#ffffff;border-collapse:collapse;">
  <tr>
    <td align="center" class="mbx-outer" style="padding:28px 12px;">
      <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background:#ffffff;border-collapse:separate;">
        <tr>
          <td class="mbx-pad" style="padding:12px 32px 4px;">
            <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;">
              <tr>
                <td valign="middle" style="padding:0 10px 0 0;">
                  <a href="${SITE}" style="text-decoration:none;"><img src="${LOGO}" width="32" height="32" alt="" style="display:block;width:32px;height:32px;border:0;border-radius:8px;" /></a>
                </td>
                <td valign="middle" style="padding:0;">
                  <a href="${SITE}" style="text-decoration:none;">
                    <div style="font-family:${EMAIL_FONT_STACK};font-size:16px;line-height:22px;color:${INK};font-weight:600;">Apostolado de Garabandal</div>
                  </a>
                </td>
              </tr>
            </table>
          </td>
        </tr>
        <tr>
          <td class="mbx-pad" style="padding:28px 32px 32px;font-family:${EMAIL_FONT};font-size:15px;line-height:1.65;color:${TEXT};">
            ${content}
          </td>
        </tr>
        <tr>
          <td class="mbx-pad" style="padding:0 32px 24px;">
            <div style="border-top:1px solid ${LINE};padding-top:20px;font-family:${EMAIL_FONT_STACK};font-size:13px;line-height:21px;color:${MUTED};">Apostolado de Garabandal &nbsp;·&nbsp; <a href="${SITE}" style="color:${MUTED};text-decoration:underline;">apostoladodegarabandal.com</a></div>
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>
</body>
</html>`;
}
