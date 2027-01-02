export type NotificationType =
  | 'membership_paid'
  | 'membership_renewal'
  | 'donation_paid'
  | 'donation_monthly_started'
  | 'donation_monthly_paid'
  | 'donation_monthly_failed'
  | 'donation_monthly_cancelled'
  | 'auction_paid'
  | 'store_order_owner'
  | 'store_order_buyer'
  | 'store_order_preparing'
  | 'store_order_shipped'
  | 'quota_reminder_30d'
  | 'quota_reminder_7d'
  | 'quota_reminder_1d'
  | 'quota_reminder_manual'
  | 'quota_overdue_7d'
  | 'quota_overdue_14d'
  | 'quota_overdue_30d'
  | 'pilgrimage_deposit_reminder_3d'
  | 'pilgrimage_deposit_reminder_1d'
  | 'pilgrimage_deposit_due_today'
  | 'pilgrimage_deposit_overdue_2d'
  | 'pilgrimage_deposit_overdue_5d'
  | 'pilgrimage_payment_reminder_7d'
  | 'pilgrimage_payment_reminder_2d'
  | 'pilgrimage_payment_due_today'
  | 'pilgrimage_payment_overdue_3d'
  | 'pilgrimage_payment_overdue_10d'
  | 'booking_autopay_started'
  | 'booking_autopay_not_saved'
  | 'booking_autopay_notice'
  | 'booking_autopay_paid'
  | 'booking_autopay_failed'
  | 'booking_autopay_stopped'
  | 'booking_autopay_finished'
  | 'quota_autopay_started'
  | 'quota_autopay_not_saved'
  | 'quota_autopay_notice'
  | 'quota_autopay_failed'
  | 'quota_autopay_expired'
  | 'quota_autopay_stopped'
  | 'clergy_invite'
  | 'clergy_received'
  | 'clergy_verified'
  | 'clergy_rejected'
  | 'clergy_revoked'
  | 'clergy_team_new'
  | 'clergy_team_stale'
  | 'clergy_guide_parish'
  | 'clergy_guide_members';

type NotificationRecord = {
  id: string;
  sent_at: string | null;
};

type NotificationInput = {
  type: NotificationType;
  reference?: string | null;
  userId?: string | null;
  email?: string | null;
};

export const ensureNotificationRecord = async (
  supabaseServer: any,
  input: NotificationInput,
): Promise<{ shouldSend: boolean; recordId?: string | null }> => {
  if (!supabaseServer) {
    return { shouldSend: true, recordId: null };
  }

  const reference = input.reference || null;
  if (!reference) {
    return { shouldSend: true, recordId: null };
  }

  const { data: existing, error: fetchError } = await supabaseServer
    .from('email_notifications')
    .select('id, sent_at')
    .eq('type', input.type)
    .eq('reference', reference)
    .limit(1)
    .maybeSingle();

  if (!fetchError && existing?.sent_at) {
    return { shouldSend: false, recordId: existing.id };
  }

  if (!fetchError && existing?.id) {
    return { shouldSend: true, recordId: existing.id };
  }

  const { data: inserted, error: insertError } = await supabaseServer
    .from('email_notifications')
    .insert({
      type: input.type,
      reference,
      user_id: input.userId ?? null,
      email: input.email ?? null,
      sent_at: null,
    })
    .select('id')
    .maybeSingle();

  if (insertError) {
    // Concurrent requests may race on unique(type, reference).
    if (String((insertError as any)?.code || '') === '23505') {
      const { data: racedExisting, error: raceFetchError } = await supabaseServer
        .from('email_notifications')
        .select('id, sent_at')
        .eq('type', input.type)
        .eq('reference', reference)
        .limit(1)
        .maybeSingle();

      if (!raceFetchError && racedExisting?.sent_at) {
        return { shouldSend: false, recordId: racedExisting.id };
      }
      if (!raceFetchError && racedExisting?.id) {
        return { shouldSend: true, recordId: racedExisting.id };
      }
    }

    console.warn('Nao foi possivel criar registo de email:', insertError);
    return { shouldSend: true, recordId: null };
  }

  return { shouldSend: true, recordId: (inserted as { id?: string } | null)?.id ?? null };
};

export const markNotificationSent = async (
  supabaseServer: any,
  recordId?: string | null,
) => {
  if (!supabaseServer || !recordId) return;
  const { error } = await supabaseServer
    .from('email_notifications')
    .update({ sent_at: new Date().toISOString() })
    .eq('id', recordId);
  if (error) {
    console.warn('Nao foi possivel marcar envio de email:', error);
  }
};
