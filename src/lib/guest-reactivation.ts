/**
 * Reativação de quem usa a app SEM conta.
 *
 * Os convidados não estão em `member_devices` (não há `user_id`), por isso até
 * aqui o servidor não lhes chegava: a 30-11-2026 eram 56% dos telefones ativos.
 * A app regista-os em `guest_devices` pela identificação da instalação
 * (`register_guest_device`), e este passo fala com eles nas mesmas regras da
 * reativação das contas: ausentes há `inactivity_days`, no máximo uma vez a
 * cada `cooldown_days`, à hora certa no fuso deles.
 *
 * O texto é outro de propósito. O das contas abre os pedidos de oração, que
 * pedem conta; um convidado ia dar com o muro. Este abre o Evangelho do dia,
 * que é livre.
 *
 * NADA AQUI LANÇA: sem a tabela (migração por aplicar) devolve o erro e o cron
 * segue para as contas.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { isExpoPushToken, localHourFor, sendExpoPush, type ExpoPushMessage } from './expo-push';
import { storePushTickets } from './push-receipts';

export const GUEST_REACTIVATION_TYPE = 'reactivation_guest';
const CHANNEL = 'avisos';
const DAY_MS = 24 * 60 * 60 * 1000;
/** O Evangelho do dia: livre para quem não tem conta. */
export const GUEST_REACTIVATION_URL = '/pray/liturgy?tab=gospel';

export type GuestDeviceRow = {
    install_id: string;
    expo_push_token: string | null;
    timezone: string | null;
    locale: string | null;
    last_seen_at: string;
    last_reactivation_at: string | null;
};

export type GuestReactivationResult = {
    candidates: number;
    eligible: number;
    sent: number;
    failed: number;
    deadTokens: number;
    error?: string;
};

type Rules = { inactivity_days: number; cooldown_days: number; send_hour_local: number };

export function guestReactivationCopy(locale: string | null) {
    return (locale || '').toLowerCase().startsWith('en')
        ? { title: 'Today’s Gospel', body: 'Read today’s Gospel and pray for a minute.' }
        : { title: 'Evangelho de hoje', body: 'Leia o Evangelho de hoje e reze um minuto.' };
}

/** Quem recebe agora: ausente, fora do intervalo, com fuso conhecido e à hora certa. */
export function pickGuestReactivations(rows: GuestDeviceRow[], rules: Rules, now: Date): GuestDeviceRow[] {
    const dormantBefore = now.getTime() - rules.inactivity_days * DAY_MS;
    const cooldownBefore = now.getTime() - rules.cooldown_days * DAY_MS;
    const seenTokens = new Set<string>();
    return rows.filter((row) => {
        const token = row.expo_push_token?.trim();
        if (!token || !isExpoPushToken(token) || seenTokens.has(token)) return false;
        if (!(Date.parse(row.last_seen_at) < dormantBefore)) return false;
        if (row.last_reactivation_at && Date.parse(row.last_reactivation_at) >= cooldownBefore) return false;
        if (localHourFor(row.timezone, now) !== rules.send_hour_local) return false;
        seenTokens.add(token);
        return true;
    });
}

export async function processGuestReactivation(
    supabase: SupabaseClient, rules: Rules, now: Date = new Date(), dryRun = false,
): Promise<GuestReactivationResult> {
    const result: GuestReactivationResult = { candidates: 0, eligible: 0, sent: 0, failed: 0, deadTokens: 0 };
    try {
        const { data, error } = await supabase
            .from('guest_devices')
            .select('install_id, expo_push_token, timezone, locale, last_seen_at, last_reactivation_at')
            .not('expo_push_token', 'is', null)
            .eq('push_enabled', true)
            .lt('last_seen_at', new Date(now.getTime() - rules.inactivity_days * DAY_MS).toISOString())
            .limit(2000);
        if (error) return { ...result, error: error.message };

        const rows = (data || []) as GuestDeviceRow[];
        result.candidates = rows.length;
        const picked = pickGuestReactivations(rows, rules, now);
        result.eligible = picked.length;
        if (dryRun || picked.length === 0) return result;

        // Marca antes de enviar, só se ninguém o fez entretanto: duas corridas
        // ao mesmo tempo nunca mandam o mesmo aviso duas vezes.
        const cooldownBefore = new Date(now.getTime() - rules.cooldown_days * DAY_MS).toISOString();
        const claimed: GuestDeviceRow[] = [];
        for (const row of picked) {
            const { data: won } = await supabase
                .from('guest_devices')
                .update({ last_reactivation_at: now.toISOString() })
                .eq('install_id', row.install_id)
                .or(`last_reactivation_at.is.null,last_reactivation_at.lt.${cooldownBefore}`)
                .select('install_id');
            if (won && won.length > 0) claimed.push(row);
        }
        if (claimed.length === 0) return result;

        const messages: ExpoPushMessage[] = claimed.map((row) => ({
            to: (row.expo_push_token as string).trim(),
            ...guestReactivationCopy(row.locale),
            channelId: CHANNEL,
            sound: 'default',
            data: { kind: 'reactivation-guest', url: GUEST_REACTIVATION_URL },
        }));
        const outcome = await sendExpoPush(messages);
        await storePushTickets(supabase, GUEST_REACTIVATION_TYPE, outcome.tickets);
        result.sent = outcome.delivered;
        result.failed = outcome.failed;

        if (outcome.invalidTokens.length > 0) {
            await supabase.from('guest_devices')
                .update({ expo_push_token: null })
                .in('expo_push_token', [...new Set(outcome.invalidTokens)]);
            result.deadTokens = outcome.invalidTokens.length;
        }
    } catch (error) {
        result.error = error instanceof Error ? error.message : String(error);
    }
    return result;
}
