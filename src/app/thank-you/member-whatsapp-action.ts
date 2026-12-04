'use server';

import { memberWhatsAppInviteUrl } from '../../lib/member-whatsapp-invite';
import { isActiveMember } from '../../lib/store-discounts';
import { createSupabaseServer } from '../../lib/supabase-server';

export async function getMemberWhatsAppInvite(locale: 'pt' | 'en' = 'pt'): Promise<string | null> {
  const supabase = await createSupabaseServer();
  if (!supabase) return null;

  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return null;

  const [member, fees] = await Promise.all([
    supabase.from('membros').select('is_membro, estado_quota, tipo_subscricao, proxima_quota').eq('id', user.id).maybeSingle(),
    supabase.from('pagamentos_quotas').select('id').eq('user_id', user.id).eq('estado', 'pago').limit(2),
  ]);
  if (member.error || fees.error || !isActiveMember(member.data) || fees.data?.length !== 1) return null;

  return memberWhatsAppInviteUrl(locale);
}
