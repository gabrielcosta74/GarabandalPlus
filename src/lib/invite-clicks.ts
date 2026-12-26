import { supabaseServer } from './supabase';

/**
 * Convites que sobrevivem à instalação (docs/PLANO_CONVITE_PAROQUIA.md na app).
 *
 * O iOS não passa nada desta página para a app acabada de instalar. Por isso a
 * página do convite regista o clique com o IP (cifrado na base de dados, apagado
 * ao fim de 24 h) e, no 1.º arranque, a app pergunta a `/api/app/invite-claim`,
 * que compara o IP do telemóvel. Os dois pedidos chegam ao mesmo domínio, pela
 * Cloudflare, e por isso veem o mesmo endereço (IPv4 ou IPv6).
 */

export type InviteKind = 'parish' | 'together' | 'friend';
export type InvitePlatform = 'ios' | 'android' | 'other';

/** O IP do visitante: a Cloudflare põe-no em `cf-connecting-ip`. */
export function clientIpFromHeaders(h: Headers): string | null {
  const raw = h.get('cf-connecting-ip') || h.get('x-forwarded-for')?.split(',')[0] || h.get('x-real-ip') || '';
  return normalizeIp(raw);
}

/**
 * IPv4 inteiro. IPv6 só os primeiros 64 bits: o telemóvel muda a parte final
 * (endereços temporários) entre o navegador e a app.
 */
export function normalizeIp(raw: string | null | undefined): string | null {
  let value = (raw ?? '').trim().toLowerCase();
  if (!value) return null;
  if (value.startsWith('::ffff:') && value.includes('.')) value = value.slice(7);
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(value)) {
    return value.split('.').every((part) => Number(part) <= 255) ? value : null;
  }
  if (!value.includes(':') || !/^[0-9a-f:]+$/.test(value)) return null;
  const halves = value.split('::');
  if (halves.length > 2) return null;
  const head = halves[0] ? halves[0].split(':') : [];
  const tail = halves.length === 2 && halves[1] ? halves[1].split(':') : [];
  const missing = 8 - head.length - tail.length;
  if (missing < 0 || (halves.length === 1 && missing !== 0)) return null;
  const groups = [...head, ...Array(missing).fill('0'), ...tail];
  if (groups.some((group) => group.length > 4)) return null;
  return `${groups.slice(0, 4).map((group) => group.replace(/^0+(?=.)/, '')).join(':')}::/64`;
}

export function invitePlatformFromUserAgent(ua: string): InvitePlatform {
  if (/android/i.test(ua)) return 'android';
  if (/iphone|ipad|ipod/i.test(ua)) return 'ios';
  return 'other';
}

/** Regista o clique de um telemóvel. Nunca falha para quem visita. */
export async function recordInviteClick({ code, headers, kind }: { code: string; headers: Headers; kind: InviteKind }) {
  if (!supabaseServer) return;
  const ip = clientIpFromHeaders(headers);
  const platform = invitePlatformFromUserAgent(headers.get('user-agent') ?? '');
  // Só telemóveis: no computador ninguém instala a app a seguir.
  if (!ip || platform === 'other') return;
  try {
    await supabaseServer.rpc('record_invite_click', { p_code: code, p_ip: ip, p_kind: kind, p_platform: platform });
  } catch {
    // Sem registo, a pessoa ainda pode escrever o código na app.
  }
}

export type ClaimedInvite = { kind: InviteKind; code: string; ageSeconds: number };

export async function claimInviteClick(ip: string, platform: InvitePlatform): Promise<ClaimedInvite | null> {
  if (!supabaseServer) return null;
  const { data, error } = await supabaseServer.rpc('claim_invite_click', { p_ip: ip, p_platform: platform });
  if (error || !data || typeof data !== 'object') return null;
  const row = data as Record<string, unknown>;
  if ((row.kind !== 'parish' && row.kind !== 'together' && row.kind !== 'friend') || typeof row.code !== 'string') return null;
  return { kind: row.kind, code: row.code, ageSeconds: Number(row.age_seconds) || 0 };
}
