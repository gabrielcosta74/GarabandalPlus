import type { Draft } from './mail-api';
import { EMAIL_FONT_STACK, EMAIL_THEME } from '../../../../lib/email/theme';
import { SENDERS, type SenderId, type SignatureSettings } from './email-template';

/** Letra por omissão dos emails — a mesma do editor, para o que se vê ser o que sai. */
export const EMAIL_FONT = 'Arial, Helvetica, sans-serif';
export const EMAIL_FONT_SIZE = '14px';
export const EMAIL_TEXT_COLOR = '#202124';

const applyStyles = (el: HTMLElement, styles: Record<string, string>) => {
    for (const [prop, value] of Object.entries(styles)) {
        if (!el.style.getPropertyValue(prop)) el.style.setProperty(prop, value);
    }
};

/**
 * HTML do editor → HTML que se vê igual no Gmail, Outlook e telemóvel: tudo
 * em estilos inline (os clientes de email ignoram <style>), parágrafos sem
 * espaço como no editor e linhas vazias que não desaparecem. Em `branded` ficam
 * iguais aos dos emails do site (Text, em lib/email/ui.ts); em `quote`, a
 * mensagem original, cada linha é um parágrafo e não leva espaço.
 */
export function inlineEmailStyles(html: string, kind: 'plain' | 'branded' | 'quote') {
    const branded = kind === 'branded';
    const doc = new DOMParser().parseFromString(`<div id="root">${html}</div>`, 'text/html');
    const root = doc.getElementById('root')!;

    const text: Record<string, string> = branded
        ? { 'font-family': EMAIL_FONT_STACK, 'font-size': '16px', 'line-height': '26px', color: EMAIL_THEME.inkSoft }
        : {};
    const gap = { branded: '0 0 16px', plain: '0 0 14px', quote: '0' }[kind];

    root.querySelectorAll('p').forEach((p) => {
        const empty = !p.textContent && !p.querySelector('br,img');
        if (empty) p.appendChild(doc.createElement('br'));
        applyStyles(p, { margin: empty || p.closest('li') ? '0' : gap, ...text });
    });
    root.querySelectorAll('blockquote').forEach((el) =>
        applyStyles(el as HTMLElement, { margin: kind === 'quote' ? '6px 0 6px 4px' : gap, 'padding-left': '14px', 'border-left': `2px solid ${EMAIL_THEME.line}`, color: EMAIL_THEME.muted }));
    root.querySelectorAll('ul,ol').forEach((el) => applyStyles(el as HTMLElement, { margin: gap, 'padding-left': branded ? '22px' : '26px' }));
    if (branded) root.querySelectorAll('li').forEach((el) => applyStyles(el, { margin: '0 0 6px', ...text }));
    root.querySelectorAll('a').forEach((el) => applyStyles(el as HTMLElement, { color: EMAIL_THEME.brand700, 'text-decoration': 'underline' }));
    root.querySelectorAll('mark').forEach((el) => applyStyles(el as HTMLElement, { color: 'inherit', padding: '0 1px' }));

    return root.innerHTML;
}

export const htmlToText = (html: string) => {
    const doc = new DOMParser().parseFromString(
        html.replace(/<\/(p|div|li|blockquote|h\d)>/g, '</$1>\n').replace(/<br\s*\/?>/g, '\n'),
        'text/html',
    );
    return (doc.body.textContent || '').replace(/\n{3,}/g, '\n\n').trim();
};

export const isHtmlEmpty = (html: string) => !html.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim();

/* -------------------- Preferências e rascunho (neste browser) -------------------- */

const SIGNATURE_KEY = 'mbx:signature:v2';
const SENDER_KEY = 'mbx:sender';
const BRANDED_KEY = 'mbx:branded';
const AUTOSAVE_KEY = 'mbx:autosave';

const read = (key: string) => {
    try { return window.localStorage.getItem(key); } catch { return null; }
};
const write = (key: string, value: string | null) => {
    try {
        if (value === null) window.localStorage.removeItem(key);
        else window.localStorage.setItem(key, value);
    } catch {
        // Sem localStorage (modo privado): funciona, só não guarda.
    }
};

const signatureKey = (sender: SenderId) => (sender === 'rui' ? SIGNATURE_KEY : `${SIGNATURE_KEY}:${sender}`);

export const loadSignatureSettings = (sender: SenderId): SignatureSettings => {
    try {
        return { ...SENDERS[sender].signature, ...JSON.parse(read(signatureKey(sender)) || '{}') };
    } catch {
        return SENDERS[sender].signature;
    }
};
export const saveSignatureSettings = (sender: SenderId, settings: SignatureSettings) => write(signatureKey(sender), JSON.stringify(settings));

/** Quem escreve por omissão: a última escolha. */
export const loadSender = (): SenderId => (read(SENDER_KEY) === 'equipe' ? 'equipe' : 'rui');
export const saveSender = (sender: SenderId) => write(SENDER_KEY, sender);

/** Modelo do Apostolado ligado por omissão; a escolha fica lembrada. */
export const loadBranded = () => read(BRANDED_KEY) !== '0';
export const saveBranded = (on: boolean) => write(BRANDED_KEY, on ? '1' : '0');

type Autosave = { draft: Omit<Draft, 'files'>; at: number };

export const loadAutosave = (): Autosave | null => {
    const raw = read(AUTOSAVE_KEY);
    if (!raw) return null;
    try {
        const saved = JSON.parse(raw) as Autosave;
        // Rascunhos com mais de uma semana já não interessam.
        return Date.now() - saved.at < 7 * 86_400_000 ? saved : null;
    } catch {
        return null;
    }
};
export const saveAutosave = (draft: Draft) => {
    // Os anexos ficam de fora: pesam demasiado para o localStorage.
    write(AUTOSAVE_KEY, JSON.stringify({ draft: { ...draft, files: undefined }, at: Date.now() }));
};
export const clearAutosave = () => write(AUTOSAVE_KEY, null);
