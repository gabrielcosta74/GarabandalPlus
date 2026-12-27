import { reasonOf } from './code-error';
import { supabaseBrowser } from './supabase-browser';

export type Authenticator = { id: string; name: string; createdAt: string };

/** The phones that can confirm a sign-in, oldest first. */
export async function authenticators(): Promise<Authenticator[]> {
  const { data, error } = await supabaseBrowser.auth.mfa.listFactors();
  if (error) throw error;
  return data.totp
    .filter(factor => factor.status === 'verified')
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
    .map((factor, index) => ({
      id: factor.id,
      name: factor.friendly_name?.trim() || (index === 0 ? 'Telemóvel principal' : `Telemóvel ${index + 1}`),
      createdAt: factor.created_at,
    }));
}

export type CodeResult = { ok: true; accessToken: string } | { ok: false; reason: 'wrong' | 'slow-down' | 'offline' };

export const CODE_ERRORS = {
  wrong: 'Esse código não está certo. Espera pelo próximo e tenta outra vez.',
  'slow-down': 'Foram demasiadas tentativas. Espera um minuto e tenta outra vez.',
  offline: 'Não foi possível verificar o código. Confirma a ligação à internet.',
} as const;

const LAST_USED = 'admin:last-authenticator';

/**
 * Accepts the code of any of the phones, so nobody has to say which one they
 * are holding. The last one that worked is tried first.
 */
export async function verifyCode(code: string, factorIds: string[]): Promise<CodeResult> {
  let last: string | null = null;
  try { last = localStorage.getItem(LAST_USED); } catch { /* Private mode: the order is only a shortcut. */ }

  for (const factorId of [...factorIds].sort((a, b) => Number(b === last) - Number(a === last))) {
    const { data, error } = await supabaseBrowser.auth.mfa.challengeAndVerify({ factorId, code });
    if (data) {
      try { localStorage.setItem(LAST_USED, factorId); } catch { /* Same as above. */ }
      return { ok: true, accessToken: data.access_token };
    }
    const reason = error ? reasonOf(error) : 'offline';
    if (reason !== 'wrong') return { ok: false, reason };
  }
  return { ok: false, reason: 'wrong' };
}
