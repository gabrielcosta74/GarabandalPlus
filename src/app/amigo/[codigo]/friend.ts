import { cache } from 'react';
import { supabaseServer } from '../../../lib/supabase';
import { parseCode } from '../../rezar/[codigo]/invite';
import { parseFriendInvite, type FriendInvitePreview } from './invite-copy';

export { parseCode };

/** `null`: o convite terminou ou não existe. `'unknown'`: não foi possível confirmar. */
export const loadFriendInvite = cache(async (code: string): Promise<FriendInvitePreview | null | 'unknown'> => {
  if (!supabaseServer) return 'unknown';
  const { data, error } = await supabaseServer.rpc('friend_invite_preview', { p_code: code });
  return error ? 'unknown' : parseFriendInvite(data);
});
