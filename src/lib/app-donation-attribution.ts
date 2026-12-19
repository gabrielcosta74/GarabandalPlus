/**
 * Donativos que vêm da app Garabandal+: o pedido da app abre
 * `/donations?donate=1&source=members-app&campaign=casa&amount=25&ref=…&moment=…`.
 *
 * - `amount` só escolhe o valor no modal; o servidor valida o valor como sempre.
 * - `ref` é um código aleatório criado pela app para cada pedido (sem dados da
 *   pessoa). Fica em `donations.metadata.app` para juntar o pedido ao donativo.
 * - Depois do pagamento a página de agradecimento oferece «Voltar à app».
 *
 * A atribuição sobrevive ao redirecionamento da Reduniq em `sessionStorage`.
 */

export const APP_DONATION_SOURCE = 'members-app';
const STORAGE_KEY = 'garabandal.app-donation.v1';
const APP_SCHEME = 'garabandalmembros';

export type AppDonationAttribution = {
  source: typeof APP_DONATION_SOURCE;
  ref: string | null;
  moment: string | null;
  campaign: string | null;
};

const REF = /^[a-z0-9]{6,32}$/;
const SLUG = /^[a-z0-9_-]{1,40}$/;

const pick = (value: string | null | undefined, pattern: RegExp) => {
  const clean = value?.trim().toLowerCase();
  return clean && pattern.test(clean) ? clean : null;
};

/** Só quando o link veio da app; qualquer outro `source` não conta. */
export function attributionFromParams(params: { get(name: string): string | null }): AppDonationAttribution | null {
  if (params.get('source') !== APP_DONATION_SOURCE) return null;
  return {
    source: APP_DONATION_SOURCE,
    ref: pick(params.get('ref'), REF),
    moment: pick(params.get('moment'), SLUG),
    campaign: pick(params.get('campaign'), SLUG),
  };
}

/** O valor pedido pela app, entre 1 e 10 000 €; fora disso o modal fica como está. */
export function initialAmountFromParams(params: { get(name: string): string | null }): number | null {
  const raw = Number((params.get('amount') || '').replace(',', '.'));
  return Number.isFinite(raw) && raw >= 1 && raw <= 10_000 ? Math.round(raw * 100) / 100 : null;
}

/** Validação no servidor do que o cliente manda (nunca confiar no navegador). */
export function sanitizeAttribution(value: unknown): AppDonationAttribution | null {
  if (!value || typeof value !== 'object') return null;
  const source = value as Record<string, unknown>;
  if (source.source !== APP_DONATION_SOURCE) return null;
  const text = (key: string, pattern: RegExp) => pick(typeof source[key] === 'string' ? (source[key] as string) : null, pattern);
  return {
    source: APP_DONATION_SOURCE,
    ref: text('ref', REF),
    moment: text('moment', SLUG),
    campaign: text('campaign', SLUG),
  };
}

export function saveAttribution(value: AppDonationAttribution) {
  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(value));
  } catch {
    // Sem armazenamento: o donativo segue, só sem a ligação de volta.
  }
}

export function loadAttribution(): AppDonationAttribution | null {
  try {
    return sanitizeAttribution(JSON.parse(window.sessionStorage.getItem(STORAGE_KEY) || 'null'));
  } catch {
    return null;
  }
}

/** Abre a app no ecrã de donativos, que agradece e deixa de pedir durante um ano. */
export function appReturnUrl(attribution: AppDonationAttribution | null) {
  const ref = attribution?.ref ? `&ref=${attribution.ref}` : '';
  return `${APP_SCHEME}://support?thanks=1${ref}`;
}
