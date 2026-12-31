import { APP_URL, CANONICAL_APP_URL } from '../../../../lib/config';
import { EMAIL_FONT_STACK, EMAIL_THEME } from '../../../../lib/email/theme';
import { Button, Card, Header, InfoRow, Layout, Section, SignedNote, Text } from '../../../../lib/email/ui';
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

/** O que o desenho do site junta ao texto: título, quadro de dados, botão e fecho. */
export type Design = {
    title: string;
    rows: { label: string; value: string; hint?: string }[];
    button: { label: string; url: string } | null;
    closing: string;
};
export const EMPTY_DESIGN: Design = { title: '', rows: [], button: null, closing: '' };

const esc = (value: string) =>
    value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Assinatura de um email simples, com o ícone; no desenho do site usa-se signOffHtml. */
export function signatureHtml(sig: SignatureSettings, from: string | null) {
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
          <td valign="middle" style="padding:0 14px 0 0;">
            <img src="${LOGO}" width="46" height="46" alt="Apostolado de Garabandal" style="display:block;width:46px;height:46px;border:0;border-radius:10px;" />
          </td>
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
    quote ? `<div style="margin-top:28px;padding-top:14px;border-top:1px solid ${EMAIL_THEME.line};font-family:${EMAIL_FONT};font-size:13px;line-height:1.5;color:${MUTED};">${inlineEmailStyles(quote, 'quote')}</div>` : '';

/** Fecho e assinatura dentro do desenho do site (o rodapé já tem os contactos). */
export function signOffHtml(sig: SignatureSettings, closing = '') {
    if (!sig.enabled || !sig.name.trim()) return closing.trim() ? Text(esc(closing.trim())) : '';
    const hand = sig.handwritten ? `<img src="${HANDWRITTEN}" width="132" alt="" style="display:block;width:132px;height:auto;border:0;margin:0 0 4px -14px;" />` : '';
    return SignedNote({
        text: esc(closing.trim()),
        name: hand + esc(sig.name.trim()),
        role: [sig.role, sig.phone].map((part) => esc(part.trim())).filter(Boolean).join(' &middot; '),
    });
}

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
        return `<div style="font-family:${EMAIL_FONT};font-size:14px;line-height:1.6;color:${TEXT};">${inlineEmailStyles(body, 'plain')}${signatureHtml(signature, from)}${quoteBlock(quote || '')}</div>`;
    }
    const rows = filledRows(design);
    const button = validButton(design);
    const title = design.title.trim();
    const html = Layout({
        title: esc(title || subject?.trim() || 'Apostolado de Garabandal'),
        preview: esc(htmlToText(body).replace(/\s+/g, ' ').slice(0, 140)),
        children: `${title ? Header({ title: esc(title) }) : ''}${Section({
            children: [
                inlineEmailStyles(body, 'branded'),
                rows.length ? Card({ children: rows.map((row, i) => InfoRow({ label: esc(row.label.trim()), value: esc(row.value.trim()), isLast: i === rows.length - 1 })).join('') }) : '',
                button ? Button({ label: esc(button.label), url: esc(button.url) }) : '',
                signOffHtml(signature, design.closing),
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
        signatureText(signature, from),
        quote && htmlToText(quote),
    ].filter(Boolean).join('\n\n');
}
