import { APP_URL, CANONICAL_APP_URL } from '../../../../lib/config';
import { EMAIL_FONT_STACK, EMAIL_THEME } from '../../../../lib/email/theme';
import { emailPhoto, type EmailPhotoName } from '../../../../lib/email/photos';
import { Button, Card, Header, InfoRow, Layout, Photo, Section, Text } from '../../../../lib/email/ui';
import { EMAIL_FONT, htmlToText, inlineEmailStyles } from './email-html';

/**
 * Os emails escritos na caixa geral, com o desenho e as peças dos emails que o
 * site envia sozinho (src/lib/email/ui.ts), e a assinatura.
 */

const SITE = 'https://apostoladodegarabandal.com';
const LOGO = `${SITE}/images/app-icon-512.png`;
const HANDWRITTEN = `${SITE}/images/assinatura-garabandal.png`;

const INK = EMAIL_THEME.ink;
const TEXT = EMAIL_THEME.inkSoft;
const MUTED = EMAIL_THEME.muted;

export type SignatureSettings = {
    enabled: boolean;
    name: string;
    role: string;
    phone: string;
    handwritten: boolean;
};

/** Quem escreve: muda a assinatura e a voz dos modelos. */
export type SenderId = 'rui' | 'equipe';

const signature = (name: string, role: string): SignatureSettings => ({ enabled: true, name, role, phone: '', handwritten: false });

export const SENDERS: Record<SenderId, { label: string; signature: SignatureSettings }> = {
    rui: { label: 'Rui Costa', signature: signature('Rui Costa', 'Apostolado de Garabandal') },
    equipe: { label: 'Equipe', signature: signature('Equipe do Apostolado de Garabandal', '') },
};

/** O que o desenho do site junta ao texto, e a despedida (que vai em todos). */
export type Design = {
    title: string;
    photo: EmailPhotoName | null;
    rows: { label: string; value: string; hint?: string }[];
    button: { label: string; url: string } | null;
    closing: string;
    farewell: string;
};
export const EMPTY_DESIGN: Design = { title: '', photo: null, rows: [], button: null, closing: '', farewell: 'Abraço fraterno,' };

const esc = (value: string) =>
    value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/**
 * Assinatura com o ícone do Apostolado, igual nos emails simples e nos que levam
 * o desenho do site; só muda a letra e o espaço por cima.
 */
export function signatureHtml(sig: SignatureSettings, from: string | null, branded = false) {
    if (!sig.enabled || !sig.name.trim()) return '';
    const font = branded ? EMAIL_FONT_STACK : EMAIL_FONT;
    const email = from || 'geral@apostoladodegarabandal.com';
    const phone = sig.phone.trim();
    const link = `color:${MUTED};text-decoration:none;`;
    const contacts = [
        `<a href="mailto:${esc(email)}" style="${link}">${esc(email)}</a>`,
        `<a href="${SITE}" style="${link}">apostoladodegarabandal.com</a>`,
        ...(phone ? [`<a href="tel:${esc(phone.replace(/[^\d+]/g, ''))}" style="${link}">${esc(phone)}</a>`] : []),
    ].join('<br />');

    return `
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0;border-collapse:collapse;">
  ${sig.handwritten ? `<tr><td colspan="2" style="padding:0 0 2px;"><img src="${HANDWRITTEN}" width="132" alt="" style="display:block;width:132px;height:auto;border:0;margin-left:-14px;" /></td></tr>` : ''}
  <tr>
    <td valign="top" width="68" style="width:68px;padding:2px 16px 0 0;">
      <img src="${LOGO}" width="52" height="52" alt="Apostolado de Garabandal" style="display:block;width:52px;height:52px;border:0;border-radius:12px;" />
    </td>
    <td valign="top" style="padding:0;">
      <div class="ink" style="font-family:${font};font-size:16px;line-height:23px;color:${INK};font-weight:600;">${esc(sig.name.trim())}</div>
      ${sig.role.trim() ? `<div style="font-family:${font};font-size:14px;line-height:21px;color:${TEXT};">${esc(sig.role.trim())}</div>` : ''}
      <div style="font-family:${font};font-size:13px;line-height:20px;color:${MUTED};">${contacts}</div>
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
    quote ? `<div style="margin-top:28px;padding-top:14px;border-top:1px solid ${EMAIL_THEME.line};font-family:${EMAIL_FONT};font-size:13px;line-height:1.5;color:${MUTED};">${inlineEmailStyles(quote, 'quote')}</div>` : '';

/** «Abraço fraterno,» e a assinatura. */
const signOff = (farewell: string, sig: SignatureSettings, from: string | null, branded: boolean) => {
    const words = esc(farewell.trim());
    const line = branded ? Text(words, 'margin-top:26px;') : `<p style="margin:24px 0 14px;">${words}</p>`;
    return `${words ? line : ''}${signatureHtml(sig, from, branded)}`;
};

/** Linhas sem valor não seguem: preenche-se só o que se sabe. */
const filledRows = (design: Design) => design.rows.filter((row) => row.label.trim() && row.value.trim());
const validButton = (design: Design) => {
    const label = design.button?.label.trim();
    const url = design.button?.url.trim();
    return label && url && /^(https?:\/\/|mailto:)/i.test(url) ? { label, url } : null;
};

type EmailParts = {
    subject?: string;
    body: string;
    quote?: string;
    signature: SignatureSettings;
    from: string | null;
    branded: boolean;
    design?: Design;
};

/**
 * Junta texto, assinatura e mensagem original. Com `branded`, no desenho dos
 * emails do site; sem ele, como um email normal.
 */
export function buildEmail({ subject, body, quote, signature, from, branded, design = EMPTY_DESIGN }: EmailParts) {
    if (!branded) {
        return `<div style="font-family:${EMAIL_FONT};font-size:14px;line-height:1.6;color:${TEXT};">${inlineEmailStyles(body, 'plain')}${signOff(design.farewell, signature, from, false)}${quoteBlock(quote || '')}</div>`;
    }
    const rows = filledRows(design);
    const button = validButton(design);
    const title = design.title.trim();
    const photo = design.photo && emailPhoto(design.photo);
    const top = title
        ? Header({ title: esc(title), ...(photo ? { image: photo.src, imageAlt: esc(photo.alt) } : {}) })
        : photo ? Section({ children: Photo(photo.src, esc(photo.alt)) }) : '';
    const html = Layout({
        title: esc(title || subject?.trim() || 'Apostolado de Garabandal'),
        preview: esc(htmlToText(body).replace(/\s+/g, ' ').slice(0, 140)),
        children: `${top}${Section({
            children: [
                inlineEmailStyles(body, 'branded'),
                rows.length ? Card({ children: rows.map((row, i) => InfoRow({ label: esc(row.label.trim()), value: esc(row.value.trim()), isLast: i === rows.length - 1 })).join('') }) : '',
                button ? Button({ label: esc(button.label), url: esc(button.url) }) : '',
                design.closing.trim() ? Text(esc(design.closing.trim())) : '',
                signOff(design.farewell, signature, from, true),
                quoteBlock(quote || ''),
            ].join(''),
        })}`,
    });
    // Um email a sério nunca leva endereços do computador onde foi escrito.
    return APP_URL === CANONICAL_APP_URL ? html : html.split(APP_URL).join(CANONICAL_APP_URL);
}

/** A mesma mensagem em texto simples. */
export function buildEmailText({ body, quote, signature, from, branded, design = EMPTY_DESIGN }: EmailParts) {
    const button = branded ? validButton(design) : null;
    return [
        branded && design.title.trim(),
        htmlToText(body),
        branded && filledRows(design).map((row) => `${row.label.trim()}: ${row.value.trim()}`).join('\n'),
        button && `${button.label}: ${button.url}`,
        branded && design.closing.trim(),
        design.farewell.trim(),
        signatureText(signature, from),
        quote && htmlToText(quote),
    ].filter(Boolean).join('\n\n');
}
