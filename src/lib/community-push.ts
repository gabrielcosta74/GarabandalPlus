import type { SupabaseClient } from '@supabase/supabase-js';
import { isExpoPushToken, localHourFor, sendExpoPush, type ExpoPushMessage } from './expo-push';
import { storePushTickets } from './push-receipts';
import { loadPushSender, senderPhotoFields } from './push-sender';

type CommunityKind = 'comment' | 'friend_request' | 'gathering_invite' | 'gathering_join' | 'friend_accept' | 'like'
    | 'friend_post' | 'friend_intention' | 'room_start';

/** Avisos que não vêm de `community_activity`: o autor e o resto vêm na própria linha. */
const SYNTHETIC: CommunityKind[] = ['friend_post', 'friend_intention', 'room_start'];

/**
 * Quem ignorou os últimos avisos só recebe estes: alguém falou consigo ou
 * convidou-o. As novidades dos amigos, as salas e os gostos ficam para quando
 * voltar a abrir.
 */
export const ESSENTIAL_KINDS: CommunityKind[] = ['comment', 'friend_request', 'friend_accept', 'gathering_invite'];
/** Avisos seguidos sem abrir nenhum que levam a só receber os essenciais. */
export const FATIGUE_UNOPENED = 3;
const FATIGUE_LOOKBACK_MS = 30 * 24 * 60 * 60 * 1000;

type Activity = {
    id: string;
    recipient_id: string;
    kind: CommunityKind;
    post_id: string | null;
    intention_id: string | null;
    gathering_id: string | null;
    created_at: string;
    /** Só nos avisos sem linha em `community_activity`. */
    actor_id?: string | null;
    /** Só na sala: o nome, para o corpo do aviso. */
    title?: string | null;
};

type Device = {
    user_id: string;
    expo_push_token: string | null;
    timezone: string | null;
    locale: string | null;
    platform: string | null;
    last_seen_at: string;
};

type SentPush = { user_id: string; reference: string | null; sent_at: string };

type PushChoice = { kind: CommunityKind; activity: Activity; reference: string };

export function communityPushData(choice: PushChoice, actorId: string) {
    // O aviso da sala abre a própria sala, como o lembrete local de 10 minutos.
    if (choice.kind === 'room_start') {
        return {
            kind: 'gathering-reminder', room: true, url: `/room/${choice.activity.id}`,
            gatheringId: choice.activity.id, scheduledFor: choice.activity.created_at,
        };
    }
    return {
        kind: 'community-activity',
        // Older app releases understand this safe fallback; newer ones use the IDs below.
        url: '/community',
        activityType: choice.kind,
        // Os avisos dos amigos não têm linha na Atividade para marcar como lida.
        ...(SYNTHETIC.includes(choice.kind) ? {} : { activityId: choice.activity.id }),
        actorId,
        ...(choice.activity.post_id ? { postId: choice.activity.post_id } : {}),
        ...(choice.activity.intention_id ? { intentionId: choice.activity.intention_id } : {}),
        ...(choice.activity.gathering_id ? { gatheringId: choice.activity.gathering_id } : {}),
    };
}

export type CommunityPushResult = {
    enabled: boolean;
    candidates: number;
    eligible: number;
    sent: number;
    acceptedDevices: number;
    failed: number;
    dryRun: boolean;
    testTicketIds: string[];
};

const TYPE = 'community_social';
const CHANNEL = 'avisos';
// A sala a começar só serve nos próximos minutos: canal com banner, como o lembrete local.
const ROOM_CHANNEL = 'eventos';
const LOOKBACK_MS = 36 * 60 * 60 * 1000;
const MIN_GAP_MS = 2 * 60 * 60 * 1000;
// Invitations are chosen separately (see chooseInvite).
const PRIORITY: CommunityKind[] = [
    'comment', 'friend_request', 'friend_accept', 'gathering_join', 'friend_intention', 'friend_post', 'like',
];
const DELAY_MS: Record<CommunityKind, number> = {
    comment: 5 * 60 * 1000, // Leave time for moderation or deletion.
    friend_request: 0,
    gathering_invite: 0,
    gathering_join: 10 * 60 * 1000, // Several people often join together after an invite.
    friend_accept: 0,
    like: 20 * 60 * 1000, // Collect likes rather than interrupting on each one.
    friend_post: 10 * 60 * 1000, // Moderation, and several posts become one push.
    friend_intention: 10 * 60 * 1000,
    room_start: 0,
};

/**
 * Os últimos FATIGUE_UNOPENED avisos enviados, todos sem nenhuma abertura
 * depois do mais antigo deles. Com menos avisos do que isso, nunca.
 */
export function isPushFatigued(sentAt: readonly string[], openedAt: readonly string[]): boolean {
    const recent = [...sentAt].sort((a, b) => Date.parse(b) - Date.parse(a)).slice(0, FATIGUE_UNOPENED);
    if (recent.length < FATIGUE_UNOPENED) return false;
    const oldest = Date.parse(recent[recent.length - 1]);
    return !openedAt.some((opened) => Date.parse(opened) >= oldest);
}

function localDay(timezone: string, now: Date): string | null {
    try {
        const parts = new Intl.DateTimeFormat('en-US', {
            timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit',
        }).formatToParts(now);
        const part = (type: string) => parts.find((item) => item.type === type)?.value;
        const year = part('year');
        const month = part('month');
        const day = part('day');
        return year && month && day ? `${year}-${month}-${day}` : null;
    } catch {
        return null;
    }
}

function shortActorName(value: string | null, english: boolean): string {
    const cleaned = (value || '')
        .replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, ' ')
        .replace(/\s+/g, ' ').trim();
    if (!cleaned) return english ? 'Someone' : 'Alguém';
    // O primeiro nome, e o segundo só se os dois couberem em 14 ("Ana Paula"):
    // "Maria Aparecida Silva rezou por você" cortava o título no Android.
    const [first, second] = cleaned.split(' ');
    const pair = second ? `${first} ${second}` : first;
    if (Array.from(pair).length <= 14) return pair;
    return Array.from(first).length <= 14 ? first : (english ? 'Someone' : 'Alguém');
}

/** A sala não tem autor: o nome da sala e os minutos que faltam. */
/**
 * Aviso de sala a começar: título curto com o tempo que falta; o corpo diz pelo
 * que se reza hoje (o sentido) e faz um convite pessoal. "Terço do Advento, pelas
 * famílias" -> "Hoje rezamos pelas famílias.". Sem emojis nem números inventados.
 */
export function roomStartCopy(english: boolean, title: string | null, startsAt: string, now: Date) {
    const minutes = Math.max(1, Math.round((Date.parse(startsAt) - now.getTime()) / 60_000));
    const name = (title || '').replace(/\s+/g, ' ').trim();
    const kind = /^ter[çc]o\b/i.test(name) ? 'rosary' : /^novena\b/i.test(name) ? 'novena' : 'room';
    if (english) {
        const heading = kind === 'rosary' ? 'The rosary' : kind === 'novena' ? 'The novena' : 'Praying together';
        const body = kind === 'novena'
            ? 'Every day counts. Pray today’s day with the community.'
            : 'Bring someone in your heart and pray with the community.';
        return { title: `${heading} ${kind === 'room' ? 'in' : 'starts in'} ${minutes} min`, body };
    }
    if (kind === 'rosary') {
        const comma = name.indexOf(', ');
        const intention = comma > 0 ? name.slice(comma + 2) : '';
        const lead = intention ? `Hoje rezamos ${intention}.` : `Hoje é o ${name.charAt(0).toLowerCase()}${name.slice(1)}.`;
        return { title: `O terço começa em ${minutes} min`, body: `${lead} Traga alguém no coração e reze com a comunidade.` };
    }
    if (kind === 'novena') {
        return { title: `A novena começa em ${minutes} min`, body: `${name}. Cada dia conta: reze o de hoje com a comunidade.` };
    }
    return {
        title: `Rezar juntos em ${minutes} min`,
        body: `${name ? `${name}. ` : ''}Traga alguém no coração e reze com a comunidade.`,
    };
}

export function communityPushCopy(kind: Exclude<CommunityKind, 'room_start'>, english: boolean, actorName: string | null, grouped: boolean) {
    const name = shortActorName(actorName, english);
    // The members app speaks Brazilian Portuguese ("você").
    const pt = {
        comment: { title: grouped ? 'Novos comentários' : 'Novo comentário',
            body: grouped ? `${name} e mais pessoas comentaram.` : `${name} comentou sua publicação.` },
        friend_request: { title: grouped ? 'Pedidos de amizade' : 'Pedido de amizade',
            body: grouped ? `${name} e mais pessoas querem ser seus amigos.` : `${name} enviou um pedido de amizade.` },
        gathering_invite: { title: 'Convite para rezar', body: `${name} convidou você para rezar.` },
        gathering_join: { title: 'Vão rezar com você',
            body: grouped ? `${name} e mais pessoas entraram no seu grupo de oração.` : `${name} entrou no seu grupo de oração.` },
        friend_accept: { title: grouped ? 'Convites aceitos' : 'Convite aceito',
            body: grouped ? `${name} e mais pessoas aceitaram seu convite de amizade.` : `${name} aceitou seu convite de amizade.` },
        like: { title: grouped ? 'Novas curtidas' : 'Nova curtida',
            body: grouped ? `${name} e mais pessoas curtiram.` : `${name} curtiu sua publicação.` },
        friend_post: { title: grouped ? 'Novas publicações' : 'Nova publicação',
            body: grouped ? `${name} e mais amigos publicaram na comunidade.` : `${name} publicou na comunidade.` },
        friend_intention: { title: grouped ? 'Pedidos de oração' : 'Pedido de oração',
            body: grouped ? `${name} e mais amigos pediram oração.` : `${name} pediu oração. Reze por esse pedido.` },
    };
    const en = {
        comment: { title: grouped ? 'New comments' : 'New comment',
            body: grouped ? `${name} and others commented.` : `${name} commented on your post.` },
        friend_request: { title: grouped ? 'Friend requests' : 'Friend request',
            body: grouped ? `${name} and others want to be friends.` : `${name} wants to be friends.` },
        gathering_invite: { title: 'Prayer invitation', body: `${name} invited you to pray.` },
        gathering_join: { title: 'Praying with you',
            body: grouped ? `${name} and others joined your prayer group.` : `${name} joined your prayer group.` },
        friend_accept: { title: grouped ? 'Invitations accepted' : 'Invitation accepted',
            body: grouped ? `${name} and others accepted your friend invitation.` : `${name} accepted your friend invitation.` },
        like: { title: grouped ? 'New likes' : 'New like',
            body: grouped ? `${name} and others liked your posts.` : `${name} liked your post.` },
        friend_post: { title: grouped ? 'New posts' : 'New post',
            body: grouped ? `${name} and other friends posted.` : `${name} shared a post.` },
        friend_intention: { title: grouped ? 'Prayer requests' : 'Prayer request',
            body: grouped ? `${name} and other friends asked for prayer.` : `${name} asked for prayer. Pray for this request.` },
    };
    return (english ? en : pt)[kind];
}

/**
 * On iOS the system replaces the title with the sender's name, so the body drops
 * it ("Curtiu sua publicação."). Grouped texts ("Ana e mais pessoas…") stay whole.
 */
export function communitySenderBody(body: string, name: string, grouped: boolean): string {
    if (grouped || !body.startsWith(`${name} `)) return body;
    const rest = body.slice(name.length + 1);
    return rest.charAt(0).toUpperCase() + rest.slice(1);
}

const inviteReference = (userId: string, gatheringId: string) => `${userId}:gathering_invite:${gatheringId}`;

/**
 * A prayer invitation is addressed to one person and has a time attached, so
 * each one gets its own push (once per gathering). The daily cap, two-hour gap,
 * and quiet hours still apply.
 */
function chooseInvite(activities: Activity[], sent: SentPush[], userId: string): PushChoice | null {
    for (const activity of activities) {
        if (activity.kind !== 'gathering_invite' || !activity.gathering_id) continue;
        const reference = inviteReference(userId, activity.gathering_id);
        if (sent.some((item) => item.user_id === userId && item.reference === reference)) continue;
        return { kind: 'gathering_invite', activity, reference };
    }
    return null;
}

/** Uma vez por sala e por dia de sala (a novena de 9 dias avisa em cada um). */
function chooseRoomStart(activities: Activity[], sent: SentPush[], userId: string): PushChoice | null {
    for (const activity of activities) {
        if (activity.kind !== 'room_start') continue;
        const reference = `${userId}:room_start:${activity.id}:${activity.created_at.slice(0, 10)}`;
        if (sent.some((item) => item.user_id === userId && item.reference === reference)) continue;
        return { kind: 'room_start', activity, reference };
    }
    return null;
}

/**
 * Invitations first (one push each), without the two-hour gap: an invitation
 * often points to a session later the same day. Everything else: one push per
 * kind and local day, with the gap. All pushes share the daily cap.
 */
export function chooseCommunityPush(
    activities: Activity[], sent: SentPush[], userId: string, timezone: string,
    now: Date, dailyCap: number, fatigued = false,
): PushChoice | null {
    const hour = localHourFor(timezone, now);
    const day = localDay(timezone, now);
    if (hour === null || hour < 8 || hour >= 22 || !day) return null;

    const recent = sent.filter((item) => item.user_id === userId &&
        now.getTime() - new Date(item.sent_at).getTime() < 24 * 60 * 60 * 1000);
    if (recent.length >= dailyCap) return null;

    const invite = chooseInvite(activities, sent, userId);
    if (invite) return invite;
    // A sala tem hora marcada: como o convite, não espera pelo intervalo de duas horas.
    const room = fatigued ? null : chooseRoomStart(activities, sent, userId);
    if (room) return room;
    if (recent.some((item) => now.getTime() - new Date(item.sent_at).getTime() < MIN_GAP_MS)) return null;

    for (const kind of PRIORITY) {
        if (fatigued && !ESSENTIAL_KINDS.includes(kind)) continue;
        const reference = `${userId}:${kind}:${day}`;
        if (sent.some((item) => item.user_id === userId && item.reference === reference)) continue;
        const lastKindPush = sent
            .filter((item) => item.user_id === userId && item.reference?.startsWith(`${userId}:${kind}:`))
            .reduce((latest, item) => Math.max(latest, new Date(item.sent_at).getTime()), 0);
        const activity = activities.find((item) => item.kind === kind &&
            new Date(item.created_at).getTime() > lastKindPush &&
            now.getTime() - new Date(item.created_at).getTime() >= DELAY_MS[kind]);
        if (activity) return { kind, activity, reference };
    }
    return null;
}

/** Railway invokes this from the existing push cron; it never reads message text. */
export async function processCommunityPush(
    supabase: SupabaseClient, now: Date = new Date(), dryRun = false,
): Promise<CommunityPushResult> {
    const result: CommunityPushResult = {
        enabled: false, candidates: 0, eligible: 0, sent: 0,
        acceptedDevices: 0, failed: 0, dryRun,
        testTicketIds: [],
    };

    const { data: config, error: configError } = await supabase
        .from('community_push_config')
        .select('enabled, daily_cap, test_user_id')
        .eq('id', true)
        .single();
    if (configError) throw new Error(`Community push config: ${configError.message}`);
    if (!config?.enabled) return result;
    result.enabled = true;

    const since = new Date(now.getTime() - LOOKBACK_MS).toISOString();
    const { data: candidates, error: candidatesError } = await supabase
        .rpc('list_community_push_candidates', { p_since: since, p_limit: 500 });
    if (candidatesError) throw new Error(`Community push candidates: ${candidatesError.message}`);
    // As listas novas (02-12-2026) dependem de uma migração: sem ela, seguem só as de sempre.
    const [{ data: friendRows, error: friendError }, { data: roomRows, error: roomError }] = await Promise.all([
        supabase.rpc('list_friend_push_candidates', { p_since: since, p_limit: 1000 }),
        supabase.rpc('list_room_start_candidates', { p_now: now.toISOString() }),
    ]);
    if (friendError) console.warn('Friend push candidates:', friendError.message);
    if (roomError) console.warn('Room push candidates:', roomError.message);
    const activities = [
        ...((candidates || []) as Activity[]),
        ...(friendError ? [] : (friendRows || []) as Activity[]),
        ...(roomError ? [] : (roomRows || []) as Activity[]),
    ];
    result.candidates = activities.length;
    if (activities.length === 0) return result;

    const userIds = [...new Set(activities.map((item) => item.recipient_id))];
    const [{ data: deviceData, error: deviceError }, { data: sentData, error: sentError }] = await Promise.all([
        supabase.from('member_devices')
            .select('user_id, expo_push_token, timezone, locale, platform, last_seen_at')
            .in('user_id', userIds)
            .eq('push_enabled', true)
            .eq('community_push_enabled', true)
            .not('expo_push_token', 'is', null),
        supabase.from('push_notifications')
            .select('user_id, reference, sent_at')
            .eq('type', TYPE)
            .in('user_id', userIds)
            .not('sent_at', 'is', null)
            .gte('sent_at', new Date(now.getTime() - LOOKBACK_MS).toISOString()),
    ]);
    if (deviceError) throw new Error(`Community push devices: ${deviceError.message}`);
    if (sentError) throw new Error(`Community push history: ${sentError.message}`);

    const devices = (deviceData || []) as Device[];
    const history = (sentData || []) as SentPush[];
    const fatigue = await loadFatigue(supabase, userIds, now);
    for (const userId of userIds) {
        const userDevices = devices.filter((item) => item.user_id === userId)
            .sort((a, b) => new Date(b.last_seen_at).getTime() - new Date(a.last_seen_at).getTime());
        const timezone = userDevices[0]?.timezone;
        if (!timezone) continue;
        const targets = [...new Map(userDevices
            .filter((item) => isExpoPushToken(item.expo_push_token))
            .map((item) => [item.expo_push_token as string, item.platform] as const)
            .reverse())]; // The most recent row of a repeated token wins.
        if (targets.length === 0) continue;

        const choice = chooseCommunityPush(
            activities.filter((item) => item.recipient_id === userId),
            history, userId, timezone, now, Number(config.daily_cap) || 3, fatigue.has(userId),
        );
        if (!choice) continue;
        result.eligible++;
        if (dryRun) continue;

        const { data: recordId, error: claimError } = await supabase
            .rpc('claim_community_push', { p_user: userId, p_reference: choice.reference });
        if (claimError) throw new Error(`Community push claim: ${claimError.message}`);
        if (!recordId) continue; // Already sent or leased by another run.

        const english = (userDevices[0].locale || '').toLowerCase().startsWith('en');
        if (choice.kind === 'room_start') {
            const room = roomStartCopy(english, choice.activity.title ?? null, choice.activity.created_at, now);
            const data = communityPushData(choice, '');
            await deliver(supabase, targets.map(([token]) => ({
                to: token, title: room.title, body: room.body, channelId: ROOM_CHANNEL, sound: 'default', data,
            })), recordId, config.test_user_id === userId, result);
            continue;
        }

        // A comment may be hidden, a friendship cancelled, or a person blocked
        // between the initial scan and the actual send.
        const synthetic = SYNTHETIC.includes(choice.kind);
        const { data: stillVisible, error: visibleError } = synthetic
            ? await supabase.rpc('friend_push_visible', {
                p_kind: choice.kind, p_source: choice.activity.id, p_actor: choice.activity.actor_id, p_user: userId,
            })
            : await supabase.rpc('community_push_event_visible', { p_event: choice.activity.id, p_user: userId });
        if (visibleError) throw new Error(`Community push visibility: ${visibleError.message}`);
        if (!stillVisible) continue;

        let actor: { actor_id: string } | null = synthetic && choice.activity.actor_id
            ? { actor_id: choice.activity.actor_id } : null;
        if (!synthetic) {
            const { data: row, error: actorError } = await supabase
                .from('community_activity')
                .select('actor_id')
                .eq('id', choice.activity.id)
                .eq('recipient_id', userId)
                .maybeSingle();
            if (actorError) throw new Error(`Community push actor: ${actorError.message}`);
            actor = row;
        }
        if (!actor) continue;
        const sender = await loadPushSender(supabase, actor.actor_id);

        const others = choice.kind === 'gathering_invite' ? [] : activities.filter((item) =>
            item.recipient_id === userId && item.kind === choice.kind && item.id !== choice.activity.id &&
            new Date(item.created_at).getTime() >= new Date(choice.activity.created_at).getTime() &&
            now.getTime() - new Date(item.created_at).getTime() >= DELAY_MS[choice.kind]);
        // "Ana e mais pessoas" only when someone else is there, not two likes from Ana.
        let grouped = false;
        if (synthetic) {
            grouped = others.some((item) => item.actor_id && item.actor_id !== actor!.actor_id);
        } else if (others.length > 0) {
            const { data: otherActors, error: othersError } = await supabase
                .from('community_activity')
                .select('actor_id')
                .eq('recipient_id', userId)
                .in('id', others.map((item) => item.id));
            grouped = !othersError && ((otherActors || []) as { actor_id: string }[])
                .some((item) => item.actor_id !== actor.actor_id);
        }
        const message = communityPushCopy(choice.kind, english, sender.name, grouped);
        const senderName = shortActorName(sender.name, english);
        const photoOf = {
            name: senderName, avatar: sender.avatar,
            body: communitySenderBody(message.body, senderName, grouped),
        };
        const data = communityPushData(choice, actor.actor_id);
        const messages: ExpoPushMessage[] = targets.map(([token, platform]) => {
            const photo = senderPhotoFields(platform, photoOf);
            return {
                ...photo,
                to: token, title: message.title, body: message.body,
                channelId: CHANNEL, sound: 'default',
                data: { ...data, ...photo.data },
            };
        });
        await deliver(supabase, messages, recordId, config.test_user_id === userId, result);
    }
    return result;
}

/** Envia, guarda os recibos, apaga tokens mortos e marca o envio. Devolve se chegou a algum aparelho. */
async function deliver(
    supabase: SupabaseClient, messages: ExpoPushMessage[], recordId: string, isTestUser: boolean,
    result: CommunityPushResult,
): Promise<boolean> {
    const outcome = await sendExpoPush(messages);
    await storePushTickets(supabase, TYPE, outcome.tickets);
    if (isTestUser) {
        result.testTicketIds.push(...outcome.ticketIds);
    }
    if (outcome.invalidTokens.length > 0) {
        await supabase.from('member_devices').delete()
            .in('expo_push_token', outcome.invalidTokens);
    }
    if (outcome.delivered === 0) {
        result.failed++;
        return false;
    }
    const { error: updateError } = await supabase.from('push_notifications')
        .update({ sent_at: new Date().toISOString(), delivered_count: outcome.delivered })
        .eq('id', recordId);
    if (updateError) throw new Error(`Community push record: ${updateError.message}`);
    result.sent++;
    result.acceptedDevices += outcome.delivered;
    return true;
}

/**
 * Quem recebeu os últimos avisos da Comunidade e não abriu nenhum. Sem a
 * migração (ou com erro), ninguém fica de fora: é um travão, não um filtro.
 */
async function loadFatigue(supabase: SupabaseClient, userIds: string[], now: Date): Promise<Set<string>> {
    const since = new Date(now.getTime() - FATIGUE_LOOKBACK_MS).toISOString();
    const [{ data: sentRows, error: sentError }, { data: openRows, error: openError }] = await Promise.all([
        supabase.from('push_notifications')
            .select('user_id, sent_at')
            .eq('type', TYPE)
            .in('user_id', userIds)
            .not('sent_at', 'is', null)
            .gte('sent_at', since),
        supabase.rpc('community_push_opens', { p_users: userIds, p_since: since }),
    ]);
    if (sentError || openError) return new Set();
    const sent = (sentRows || []) as { user_id: string; sent_at: string }[];
    const opens = (openRows || []) as { user_id: string; opened_at: string }[];
    return new Set(userIds.filter((userId) => isPushFatigued(
        sent.filter((row) => row.user_id === userId).map((row) => row.sent_at),
        opens.filter((row) => row.user_id === userId).map((row) => row.opened_at),
    )));
}
