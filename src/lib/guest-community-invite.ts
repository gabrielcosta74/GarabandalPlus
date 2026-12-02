/**
 * Convite semanal a quem usa a app SEM conta: quantas pessoas pediram oração
 * esta semana, e o pedido de conta para rezar por elas.
 *
 * Conta para o limite dos avisos de conta de cada convidado (1 por semana, 3 no
 * total, em `guest_devices`), o mesmo das campanhas com `account_reason`. Sai às
 * 12h no fuso do telefone, só com pelo menos 5 pessoas reais a pedir oração, e
 * só a quem abriu a app nos últimos 60 dias. Nunca fala em Rezar+.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { isExpoPushToken, localHourFor, sendExpoPush, type ExpoPushMessage } from './expo-push';
import { storePushTickets } from './push-receipts';
import { GUEST_ACCOUNT_PUSH_GAP_DAYS, GUEST_ACCOUNT_PUSH_MAX } from './guest-account-push';

export const GUEST_COMMUNITY_TYPE = 'guest_community_invite';
export const GUEST_COMMUNITY_URL = '/community';
export const GUEST_COMMUNITY_HOUR = 12;
export const GUEST_COMMUNITY_MIN_PEOPLE = 5;
const ACTIVE_DAYS = 60;
const DAY_MS = 86_400_000;
const CHANNEL = 'avisos';

export type GuestInviteRow = {
    install_id: string;
    expo_push_token: string | null;
    timezone: string | null;
    locale: string | null;
    last_seen_at: string;
    account_push_count: number | null;
    last_account_push_at: string | null;
};

export function guestCommunityCopy(locale: string | null, people: number) {
    return (locale || '').toLowerCase().startsWith('en')
        ? { title: 'Prayer requests', body: `${people} people asked for prayer this week. Create an account and pray for them.` }
        : { title: 'Pedidos de oração', body: `${people} pessoas pediram oração esta semana. Crie uma conta e reze por elas.` };
}

/** Quem recebe agora: ativo, abaixo do limite, fora do intervalo e às 12h locais. */
export function pickGuestCommunityInvites(rows: GuestInviteRow[], now: Date): GuestInviteRow[] {
    const activeAfter = now.getTime() - ACTIVE_DAYS * DAY_MS;
    const gapBefore = now.getTime() - GUEST_ACCOUNT_PUSH_GAP_DAYS * DAY_MS;
    const seen = new Set<string>();
    return rows.filter((row) => {
        const token = row.expo_push_token?.trim();
        if (!token || !isExpoPushToken(token) || seen.has(token)) return false;
        if (!(Date.parse(row.last_seen_at) >= activeAfter)) return false;
        if ((row.account_push_count || 0) >= GUEST_ACCOUNT_PUSH_MAX) return false;
        if (row.last_account_push_at && Date.parse(row.last_account_push_at) >= gapBefore) return false;
        if (localHourFor(row.timezone, now) !== GUEST_COMMUNITY_HOUR) return false;
        seen.add(token);
        return true;
    });
}

export type GuestCommunityResult = { people: number; candidates: number; eligible: number; sent: number; failed: number; error?: string };

export async function processGuestCommunityInvite(
    supabase: SupabaseClient, now: Date = new Date(), dryRun = false,
): Promise<GuestCommunityResult> {
    const result: GuestCommunityResult = { people: 0, candidates: 0, eligible: 0, sent: 0, failed: 0 };
    try {
        // Pessoas diferentes com pedidos visíveis à comunidade nos últimos 7 dias.
        const { data: intentions, error: intentionsError } = await supabase
            .from('novena_intentions')
            .select('user_id')
            .eq('visibility', 'community')
            .or('is_hidden.is.null,is_hidden.eq.false')
            .gte('created_at', new Date(now.getTime() - 7 * DAY_MS).toISOString())
            .limit(5000);
        if (intentionsError) return { ...result, error: intentionsError.message };
        result.people = new Set(((intentions || []) as { user_id: string | null }[]).map((row) => row.user_id).filter(Boolean)).size;
        if (result.people < GUEST_COMMUNITY_MIN_PEOPLE) return result;

        const { data, error } = await supabase
            .from('guest_devices')
            .select('install_id, expo_push_token, timezone, locale, last_seen_at, account_push_count, last_account_push_at')
            .eq('push_enabled', true)
            .not('expo_push_token', 'is', null)
            .lt('account_push_count', GUEST_ACCOUNT_PUSH_MAX)
            .limit(5000);
        if (error) return { ...result, error: error.message };
        const rows = (data || []) as GuestInviteRow[];
        result.candidates = rows.length;
        const picked = pickGuestCommunityInvites(rows, now);
        result.eligible = picked.length;
        if (dryRun || picked.length === 0) return result;

        // Marca antes de enviar, só se ninguém o fez entretanto.
        const gapBefore = new Date(now.getTime() - GUEST_ACCOUNT_PUSH_GAP_DAYS * DAY_MS).toISOString();
        const claimed: GuestInviteRow[] = [];
        for (const row of picked) {
            const { data: won } = await supabase
                .from('guest_devices')
                .update({ account_push_count: (row.account_push_count || 0) + 1, last_account_push_at: now.toISOString() })
                .eq('install_id', row.install_id)
                .eq('account_push_count', row.account_push_count || 0)
                .or(`last_account_push_at.is.null,last_account_push_at.lt.${gapBefore}`)
                .select('install_id');
            if (won && won.length > 0) claimed.push(row);
        }
        if (claimed.length === 0) return result;

        const messages: ExpoPushMessage[] = claimed.map((row) => ({
            to: (row.expo_push_token as string).trim(),
            ...guestCommunityCopy(row.locale, result.people),
            channelId: CHANNEL,
            sound: 'default',
            data: { kind: 'guest-community', account: 'community', url: GUEST_COMMUNITY_URL },
        }));
        const outcome = await sendExpoPush(messages);
        await storePushTickets(supabase, GUEST_COMMUNITY_TYPE, outcome.tickets);
        result.sent = outcome.delivered;
        result.failed = outcome.failed;
        if (outcome.invalidTokens.length > 0) {
            await supabase.from('guest_devices')
                .update({ expo_push_token: null })
                .in('expo_push_token', [...new Set(outcome.invalidTokens)]);
        }
    } catch (error) {
        result.error = error instanceof Error ? error.message : String(error);
    }
    return result;
}
