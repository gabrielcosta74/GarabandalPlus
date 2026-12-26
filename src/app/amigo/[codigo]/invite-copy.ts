/** Quem convida: só o primeiro nome, que é o que a pessoa que recebe já conhece. */
export type FriendInvitePreview = { name: string | null };

export const FRIEND_ART = '/images/rezar/community-dagnan-bouveret.jpg';

export function friendInviteTitle(name: string | null, english: boolean): string {
  if (!name) return english ? 'You have been invited to pray' : 'Você recebeu um convite para rezar';
  return english ? `${name} invited you to pray` : `${name} convidou você para rezar`;
}

/** A resposta do servidor; `null` quando o convite terminou ou não existe. */
export function parseFriendInvite(data: unknown): FriendInvitePreview | null {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  const { name } = data as Record<string, unknown>;
  return { name: typeof name === 'string' && name.trim() ? name.trim().slice(0, 40) : null };
}
