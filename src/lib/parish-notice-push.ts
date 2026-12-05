/**
 * Push dos avisos da paróquia (05-12-2026).
 *
 * Quando o padre publica um aviso na página da paróquia, quem é dessa paróquia
 * recebe um push com o nome da paróquia e o começo do aviso. Corre no cron de
 * 5 em 5 minutos da Comunidade.
 *
 *   - espera 3 minutos depois de publicado (o padre ainda pode apagar);
 *   - só os membros que já eram da paróquia quando o aviso saiu, nunca o autor;
 *   - por pessoa e paróquia, só o aviso mais recente; e no máximo um push da
 *     mesma paróquia por hora, para três avisos seguidos não darem três pushes;
 *   - de noite (22h–8h no fuso do aparelho) fica para a manhã: o cron volta a
 *     passar pelos avisos das últimas 36 horas;
 *   - idempotente pela chave única (type, reference) de `push_notifications`.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { localHourFor, sendExpoPush, type ExpoPushMessage } from './expo-push';

const PUSH_TYPE = 'parish_notice';
const CHANNEL = 'avisos';
const QUIET_FROM = 22;
const QUIET_UNTIL = 8;
const FALLBACK_TIMEZONE = 'Europe/Lisbon';
const MINUTE_MS = 60 * 1000;
/** O padre ainda pode apagar um aviso escrito à pressa. */
export const SETTLE_MS = 3 * MINUTE_MS;
/** Quanto tempo o cron insiste num aviso que ficou para a manhã. */
export const WINDOW_MS = 36 * 60 * MINUTE_MS;
/** Um só push da mesma paróquia por pessoa dentro deste intervalo. */
export const GAP_MS = 60 * MINUTE_MS;
/** Um envio que falhou a meio volta a ser tentado depois disto. */
const STALE_CLAIM_MS = 10 * MINUTE_MS;
const BODY_MAX = 150;

export type NoticeRow = { id: string; parish_id: string; author_id: string | null; body: string; created_at: string };
export type MemberRow = { user_id: string; parish_id: string; joined_at: string };
export type Delivery = { userId: string; notice: NoticeRow; reference: string };

/** A referência leva a paróquia para se saber quando foi o último push dela. */
export function noticeReference(notice: Pick<NoticeRow, 'id' | 'parish_id'>, userId: string) {
    return `${notice.parish_id}:${notice.id}:${userId}`;
}

/**
 * Quem recebe o quê. `recent` é (userId → paróquias com push enviado há menos
 * de uma hora); `done` são as referências já enviadas.
 */
export function pickNoticeDeliveries(
    notices: NoticeRow[],
    members: MemberRow[],
    recent: Map<string, Set<string>>,
    done: Set<string>,
): Delivery[] {
    const newest = new Map<string, NoticeRow>();
    for (const notice of notices) {
        const current = newest.get(notice.parish_id);
        if (!current || notice.created_at > current.created_at) newest.set(notice.parish_id, notice);
    }
    const out: Delivery[] = [];
    for (const member of members) {
        const notice = newest.get(member.parish_id);
        if (!notice) continue;
        if (member.user_id === notice.author_id) continue;
        // Entrou depois do aviso: já o vê na página, não precisa de push.
        if (member.joined_at > notice.created_at) continue;
        if (recent.get(member.user_id)?.has(member.parish_id)) continue;
        const reference = noticeReference(notice, member.user_id);
        if (done.has(reference)) continue;
        out.push({ userId: member.user_id, notice, reference });
    }
    return out;
}

/** Título: a paróquia. Corpo: "Pe. João: aviso…", numa linha e curto. */
export function noticePushCopy(parishName: string, authorName: string | null, body: string) {
    const flat = body.replace(/\s+/g, ' ').trim();
    const text = authorName ? `${authorName}: ${flat}` : flat;
    return {
        title: parishName,
        body: text.length > BODY_MAX ? `${text.slice(0, BODY_MAX - 1).trimEnd()}…` : text,
    };
}

export function isQuietHour(timezone: string | null | undefined, now: Date) {
    const hour = localHourFor(timezone || FALLBACK_TIMEZONE, now) ?? localHourFor(FALLBACK_TIMEZONE, now) ?? 12;
    return hour >= QUIET_FROM || hour < QUIET_UNTIL;
}

const ID_CHUNK = 150;
const PAGE = 1000;

function chunks<T>(items: T[], size = ID_CHUNK) {
    const out: T[][] = [];
    for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
    return out;
}

/** O Supabase devolve no máximo 1000 linhas por pedido: lê os membros às páginas. */
async function membersOf(supabase: SupabaseClient, parishIds: string[]) {
    const rows: MemberRow[] = [];
    for (let from = 0; ; from += PAGE) {
        const { data, error } = await supabase
            .from('parish_members')
            .select('user_id, parish_id, joined_at')
            .in('parish_id', parishIds)
            .order('joined_at', { ascending: true })
            .range(from, from + PAGE - 1);
        if (error) throw error;
        rows.push(...((data || []) as MemberRow[]));
        if (!data || data.length < PAGE) return rows;
    }
}

type Device = { user_id: string; expo_push_token: string | null; timezone: string | null; last_seen_at: string | null };

/** Reserva o envio; devolve o id do registo ou null se já saiu ou outro cron o tem. */
async function claim(supabase: SupabaseClient, reference: string, userId: string, now: Date) {
    const { data: inserted, error } = await supabase
        .from('push_notifications')
        .insert({ user_id: userId, type: PUSH_TYPE, reference, sent_at: null })
        .select('id')
        .maybeSingle();
    if (!error && inserted) return (inserted as { id: string }).id;
    const { data: existing } = await supabase
        .from('push_notifications')
        .select('id, sent_at, created_at')
        .eq('type', PUSH_TYPE)
        .eq('reference', reference)
        .maybeSingle();
    const row = existing as { id: string; sent_at: string | null; created_at: string } | null;
    if (!row || row.sent_at) return null;
    // Reserva antiga sem envio (falhou a meio): tenta de novo.
    if (now.getTime() - new Date(row.created_at).getTime() < STALE_CLAIM_MS) return null;
    return row.id;
}

export type ParishNoticePushResult = {
    notices: number;
    candidates: number;
    sent: number;
    quiet: number;
    failed: number;
};

export async function processParishNoticePush(
    supabase: SupabaseClient,
    now: Date = new Date(),
    dryRun = false,
): Promise<ParishNoticePushResult> {
    const result: ParishNoticePushResult = { notices: 0, candidates: 0, sent: 0, quiet: 0, failed: 0 };

    const { data: noticeData, error: noticeError } = await supabase
        .from('parish_notices')
        .select('id, parish_id, author_id, body, created_at')
        .gte('created_at', new Date(now.getTime() - WINDOW_MS).toISOString())
        .lte('created_at', new Date(now.getTime() - SETTLE_MS).toISOString())
        .order('created_at', { ascending: false })
        .limit(500);
    if (noticeError) throw noticeError;
    const notices = (noticeData || []) as NoticeRow[];
    result.notices = notices.length;
    if (notices.length === 0) return result;

    const parishIds = [...new Set(notices.map((notice) => notice.parish_id))];
    const [{ data: parishData }, memberData] = await Promise.all([
        supabase.from('parishes').select('id, name').in('id', parishIds),
        membersOf(supabase, parishIds),
    ]);
    const parishName = new Map(((parishData || []) as { id: string; name: string }[]).map((row) => [row.id, row.name]));
    const members = memberData.filter((member) => parishName.has(member.parish_id));
    if (members.length === 0) return result;

    // O que já saiu: este aviso (referência) e qualquer push da paróquia há menos de uma hora.
    const userIds = [...new Set(members.map((member) => member.user_id))];
    const sentRows: { user_id: string; reference: string; sent_at: string | null }[] = [];
    for (const ids of chunks(userIds)) {
        const { data } = await supabase
            .from('push_notifications')
            .select('user_id, reference, sent_at')
            .eq('type', PUSH_TYPE)
            .in('user_id', ids)
            .gte('created_at', new Date(now.getTime() - WINDOW_MS - GAP_MS).toISOString());
        sentRows.push(...((data || []) as typeof sentRows));
    }
    const done = new Set<string>();
    const recent = new Map<string, Set<string>>();
    for (const row of sentRows) {
        if (!row.sent_at) continue;
        done.add(row.reference);
        if (now.getTime() - new Date(row.sent_at).getTime() < GAP_MS) {
            const parish = row.reference.split(':')[0];
            const set = recent.get(row.user_id) ?? new Set<string>();
            set.add(parish);
            recent.set(row.user_id, set);
        }
    }

    const deliveries = pickNoticeDeliveries(notices, members, recent, done);
    if (deliveries.length === 0) return result;

    const recipients = [...new Set(deliveries.map((delivery) => delivery.userId))];
    const authorIds = [...new Set(deliveries.map((delivery) => delivery.notice.author_id).filter(Boolean))] as string[];
    const deviceData: Device[] = [];
    for (const ids of chunks(recipients)) {
        const { data } = await supabase
            .from('member_devices')
            .select('user_id, expo_push_token, timezone, last_seen_at')
            .in('user_id', ids)
            .eq('push_enabled', true)
            .not('expo_push_token', 'is', null);
        deviceData.push(...((data || []) as Device[]));
    }
    const [{ data: clergyData }] = await Promise.all([
        authorIds.length
            ? supabase.from('clergy_profiles').select('user_id, title, public_name').in('user_id', authorIds).eq('status', 'verified')
            : Promise.resolve({ data: [] }),
    ]);
    const devicesByUser = new Map<string, Device[]>();
    for (const device of deviceData) {
        const list = devicesByUser.get(device.user_id) ?? [];
        list.push(device);
        devicesByUser.set(device.user_id, list);
    }
    const authorName = new Map(
        ((clergyData || []) as { user_id: string; title: string | null; public_name: string | null }[])
            .map((row) => [row.user_id, [row.title, row.public_name].filter(Boolean).join(' ').trim() || null]),
    );

    for (const delivery of deliveries) {
        const devices = devicesByUser.get(delivery.userId) ?? [];
        if (devices.length === 0) continue;
        result.candidates += 1;
        const primary = [...devices].sort((a, b) => (b.last_seen_at || '').localeCompare(a.last_seen_at || ''))[0];
        if (isQuietHour(primary?.timezone, now)) { result.quiet += 1; continue; }
        if (dryRun) continue;

        const recordId = await claim(supabase, delivery.reference, delivery.userId, now);
        if (!recordId) continue;
        const { notice } = delivery;
        const copy = noticePushCopy(
            parishName.get(notice.parish_id) || '',
            notice.author_id ? authorName.get(notice.author_id) ?? null : null,
            notice.body,
        );
        const messages: ExpoPushMessage[] = devices.map((device) => ({
            to: device.expo_push_token as string,
            title: copy.title,
            body: copy.body,
            channelId: CHANNEL,
            sound: 'default',
            data: { kind: 'parish-notice', url: `/parish/${notice.parish_id}` },
        }));
        const outcome = await sendExpoPush(messages);
        if (outcome.invalidTokens.length > 0) {
            await supabase.from('member_devices').delete().in('expo_push_token', outcome.invalidTokens);
        }
        if (outcome.delivered === 0) { result.failed += 1; continue; }
        await supabase
            .from('push_notifications')
            .update({ sent_at: new Date().toISOString(), delivered_count: outcome.delivered })
            .eq('id', recordId);
        result.sent += 1;
    }
    return result;
}
