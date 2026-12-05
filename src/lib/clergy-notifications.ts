/**
 * Avisos do caminho de um padre ou diácono na app (05-12-2026).
 *
 *   convite      equipa carrega em "Convidar" no admin   push + email ao próprio
 *   recebido     o pedido chega (cron horário)            email ao próprio + email à equipa
 *   parado       pedido à espera há mais de 48 h          email à equipa
 *   verificado   decisão no admin                         push + email
 *   recusado     decisão no admin                         push + email com o motivo
 *   retirado     decisão no admin                         só email, com o motivo
 *
 * REGRA DO DONO: ninguém é convidado sem a equipa confirmar no admin. O "Você
 * é…" da app e um "Pe." no nome só põem a pessoa na lista; o convite sai do clique.
 *
 * Tudo é idempotente pela chave única (type, reference) de `push_notifications`
 * e `email_notifications`. A referência das decisões leva `reviewed_at` e a do
 * pedido leva `submitted_at`: um pedido recusado e enviado de novo é outro aviso.
 * O cron volta a passar pelas decisões e convites dos últimos 3 dias, e assim
 * apanha o push que ficou para depois por ser de noite no fuso do padre.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { localHourFor, sendExpoPush, type ExpoPushMessage } from './expo-push';
import { firstName } from './intention-notifications';
import { sendClergyEmail, sendClergyTeamEmail } from './email';
import { ensureNotificationRecord, markNotificationSent, type NotificationType } from './email-notifications';
import type { ClergyEmailKind } from './email-renderer';

type ClergyKind = 'priest' | 'deacon';
type Decision = 'verified' | 'rejected' | 'revoked';

const CHANNEL = 'avisos';
const PUSH_KIND = 'clergy';
const QUIET_FROM = 22;
const QUIET_UNTIL = 8;
const FALLBACK_TIMEZONE = 'Europe/Lisbon';
const DAY_MS = 24 * 60 * 60 * 1000;
/** O email de pedido recebido promete resposta neste prazo. */
const STALE_AFTER_MS = 2 * DAY_MS;
/** Quanto tempo o cron insiste num push adiado ou num email que falhou. */
const RETRY_WINDOW_MS = 3 * DAY_MS;

const PUSH_TYPE = { invite: 'clergy_invite', verified: 'clergy_verified', rejected: 'clergy_rejected' } as const;

/**
 * Destinos que todas as versões publicadas da app abrem (lib/notifications/destination.ts).
 * O pedido e o estado estão no Perfil; o Ministério está no Rezar.
 */
const URL = { invite: '/profile', verified: '/pray', rejected: '/profile' } as const;

type Device = { expo_push_token: string | null; timezone: string | null; locale: string | null; last_seen_at: string | null };

type ProfileRow = {
    user_id: string;
    kind: ClergyKind;
    title: string;
    public_name: string;
    diocese: string;
    contact: string;
    status: 'pending' | Decision;
    review_note: string | null;
    submitted_at: string;
    reviewed_at: string | null;
};

export type SendOutcome = 'sent' | 'already_sent' | 'quiet_hours' | 'no_devices' | 'no_email' | 'failed';

/* -------------------------------------------------------------------------- */
/*                            Quem pode ser padre                             */
/* -------------------------------------------------------------------------- */

/**
 * "Pe. André", "Padre João", "Frei Luís", "Diác. Paulo": só no início do nome.
 * É uma pista para a equipa, nunca uma decisão: o convite sai do clique no admin.
 */
export function guessClergyKindFromName(name: string | null | undefined): ClergyKind | null {
    const value = (name || '').trim();
    if (/^(di[aá]c\.?|di[aá]cono)\s+\S/i.test(value)) return 'deacon';
    // Abreviatura com ponto ("Pe.Rui") ou palavra inteira seguida de espaço: "Domingos" não é "Dom".
    if (/^(pe|fr|mons)\.\s*\S/i.test(value) || /^(pe|padre|frei|mons|monsenhor|c[oô]nego|dom)\s+\S/i.test(value)) return 'priest';
    return null;
}

type AccountLike = { id: string; email?: string | null; user_metadata?: Record<string, unknown> | null };

export function accountName(user: AccountLike | null | undefined): string | null {
    const meta = user?.user_metadata || {};
    const name = typeof meta.full_name === 'string' ? meta.full_name : typeof meta.name === 'string' ? meta.name : '';
    return name.trim() || null;
}

/** O que a pessoa disse no "Você é…", senão o que o nome sugere, senão padre. */
export function inviteKindFor(user: AccountLike | null | undefined): ClergyKind {
    const vocation = user?.user_metadata?.vocation;
    if (vocation === 'priest' || vocation === 'deacon') return vocation;
    return guessClergyKindFromName(accountName(user)) ?? 'priest';
}

/* -------------------------------------------------------------------------- */
/*                                   Textos                                   */
/* -------------------------------------------------------------------------- */

const isEnglish = (locale: string | null) => (locale || '').toLowerCase().startsWith('en');

/** Títulos curtos, como os outros lembretes; o corpo nunca leva o motivo da recusa. */
export function clergyPushCopy(
    stage: keyof typeof PUSH_TYPE,
    locale: string | null,
    who: { kind: ClergyKind; title?: string | null; publicName?: string | null },
) {
    const en = isEnglish(locale);
    if (stage === 'invite') {
        return en
            ? { title: who.kind === 'priest' ? 'Father, one step left' : 'Deacon, one step left', body: "Verify your account to open the Ministry: today's Mass, prayer requests and the Book of Blessings." }
            : { title: who.kind === 'priest' ? 'Padre, falta um passo' : 'Diácono, falta um passo', body: 'Verifique a sua conta e receba o Ministério: Missa do dia, pedidos dos fiéis e Ritual de Bênçãos.' };
    }
    if (stage === 'verified') {
        const first = firstName(who.publicName);
        const name = who.title && first ? `${who.title} ${first}` : null;
        return en
            ? { title: 'Your account is verified', body: 'The Ministry is now at the top of Pray.' }
            : { title: name ? `Conta verificada, ${name}` : 'Conta verificada', body: 'Toque em Rezar → Ministério e crie a página da sua paróquia.' };
    }
    return en
        ? { title: 'Verification request', body: 'One detail needs fixing. See why in your profile.' }
        : { title: 'Pedido de verificação', body: 'Falta acertar um detalhe. Veja o motivo no seu perfil.' };
}

/* -------------------------------------------------------------------------- */
/*                                   Envio                                    */
/* -------------------------------------------------------------------------- */

async function devicesFor(supabase: SupabaseClient, userId: string): Promise<Device[]> {
    const { data } = await supabase
        .from('member_devices')
        .select('expo_push_token, timezone, locale, last_seen_at')
        .eq('user_id', userId)
        .eq('push_enabled', true)
        .not('expo_push_token', 'is', null);
    return (data || []) as Device[];
}

function primaryDevice(devices: Device[]) {
    return [...devices].sort((a, b) => (b.last_seen_at || '').localeCompare(a.last_seen_at || ''))[0];
}

function isQuiet(device: Device | undefined, now: Date) {
    const hour = localHourFor(device?.timezone || FALLBACK_TIMEZONE, now) ?? localHourFor(FALLBACK_TIMEZONE, now) ?? 12;
    return hour >= QUIET_FROM || hour < QUIET_UNTIL;
}

/** Igual ao de intention-notifications: reserva (type, reference) ou devolve null se já saiu. */
async function claimPush(supabase: SupabaseClient, type: string, reference: string, userId: string) {
    const { data: existing } = await supabase
        .from('push_notifications')
        .select('id, sent_at')
        .eq('type', type)
        .eq('reference', reference)
        .limit(1)
        .maybeSingle();
    if (existing?.sent_at) return null;
    if (existing?.id) return existing.id as string;
    const { data: inserted, error } = await supabase
        .from('push_notifications')
        .insert({ user_id: userId, type, reference, sent_at: null })
        .select('id')
        .maybeSingle();
    if (error) return null;
    return (inserted as { id?: string } | null)?.id ?? null;
}

async function pushOnce(
    supabase: SupabaseClient,
    stage: keyof typeof PUSH_TYPE,
    reference: string,
    userId: string,
    who: { kind: ClergyKind; title?: string | null; publicName?: string | null },
    now: Date,
): Promise<SendOutcome> {
    const devices = await devicesFor(supabase, userId);
    if (devices.length === 0) return 'no_devices';
    const device = primaryDevice(devices);
    // De noite não se envia nem se reserva: o cron volta a tentar de manhã.
    if (isQuiet(device, now)) return 'quiet_hours';

    const recordId = await claimPush(supabase, PUSH_TYPE[stage], reference, userId);
    if (!recordId) return 'already_sent';

    const copy = clergyPushCopy(stage, device?.locale ?? null, who);
    const messages: ExpoPushMessage[] = devices.map((item) => ({
        to: item.expo_push_token as string,
        title: copy.title,
        body: copy.body,
        channelId: CHANNEL,
        sound: 'default',
        data: { kind: PUSH_KIND, url: URL[stage] },
    }));
    const outcome = await sendExpoPush(messages);
    if (outcome.invalidTokens.length > 0) {
        await supabase.from('member_devices').delete().in('expo_push_token', outcome.invalidTokens);
    }
    if (outcome.delivered === 0) return 'failed';
    await supabase
        .from('push_notifications')
        .update({ sent_at: new Date().toISOString(), delivered_count: outcome.delivered })
        .eq('id', recordId);
    return 'sent';
}

async function emailOnce(
    supabase: SupabaseClient,
    type: NotificationType,
    reference: string,
    userId: string | null,
    email: string | null,
    send: () => Promise<boolean>,
): Promise<SendOutcome> {
    if (!email) return 'no_email';
    const { shouldSend, recordId } = await ensureNotificationRecord(supabase, { type, reference, userId, email });
    if (!shouldSend) return 'already_sent';
    const ok = await send().catch((error) => {
        console.error(`[clergy] ${type} email failed`, error);
        return false;
    });
    if (!ok) return 'failed';
    await markNotificationSent(supabase, recordId);
    return 'sent';
}

async function accountOf(supabase: SupabaseClient, userId: string) {
    const { data } = await supabase.auth.admin.getUserById(userId);
    return data?.user ?? null;
}

const displayName = (profile: Pick<ProfileRow, 'title' | 'public_name'>) => `${profile.title} ${profile.public_name}`;

/* -------------------------------------------------------------------------- */
/*                                  Momentos                                  */
/* -------------------------------------------------------------------------- */

/** Convite enviado pela equipa a quem ainda não fez o pedido. Uma vez por conta. */
export async function inviteClergy(supabase: SupabaseClient, userId: string, now = new Date()) {
    const { data: applied } = await supabase.from('clergy_profiles').select('user_id').eq('user_id', userId).maybeSingle();
    if (applied) return { status: 'already_applied' as const };
    const user = await accountOf(supabase, userId);
    if (!user) return { status: 'not_found' as const };

    const kind = inviteKindFor(user);
    const email = await emailOnce(supabase, 'clergy_invite', userId, userId, user.email ?? null, () =>
        sendClergyEmail({ kind: 'invite', clergyKind: kind, name: accountName(user), email: user.email as string }));
    const push = await pushOnce(supabase, 'invite', userId, userId, { kind }, now);
    return { status: 'ok' as const, email, push };
}

/** Avisa o padre da decisão da equipa. Seguro de chamar mais de uma vez. */
export async function notifyClergyDecision(supabase: SupabaseClient, userId: string, now = new Date()) {
    const { data } = await supabase
        .from('clergy_profiles')
        .select('user_id, kind, title, public_name, diocese, contact, status, review_note, submitted_at, reviewed_at')
        .eq('user_id', userId)
        .maybeSingle();
    const profile = data as ProfileRow | null;
    if (!profile || profile.status === 'pending' || !profile.reviewed_at) return { status: 'not_decided' as const };

    const decision = profile.status;
    const reference = `${profile.user_id}:${profile.reviewed_at}`;
    const user = await accountOf(supabase, userId);
    const email = await emailOnce(supabase, `clergy_${decision}`, reference, userId, user?.email ?? null, () =>
        sendClergyEmail({
            kind: decision as ClergyEmailKind,
            clergyKind: profile.kind,
            name: displayName(profile),
            note: profile.review_note,
            shortName: firstName(profile.public_name) ? `${profile.title} ${firstName(profile.public_name)}` : null,
            email: user?.email as string,
        }));
    // Retirar o selo é conversa para email, não para o ecrã bloqueado.
    const push = decision === 'revoked'
        ? null
        : await pushOnce(supabase, decision, reference, userId, { kind: profile.kind, title: profile.title, publicName: profile.public_name }, now);
    return { status: decision, email, push };
}

/**
 * Corre no cron horário de push: pedidos recebidos, pedidos parados e o que
 * ficou por enviar das decisões e convites recentes.
 */
export async function processClergyNotifications(supabase: SupabaseClient, now = new Date()) {
    const summary = { received: 0, team: 0, stale: 0, decisions: 0, invites: 0 };
    const since = (ms: number) => new Date(now.getTime() - ms).toISOString();

    // 1 e 2. Pedidos à espera: confirmação ao próprio, aviso e lembrete à equipa.
    const { data: pending } = await supabase
        .from('clergy_profiles')
        .select('user_id, kind, title, public_name, diocese, contact, status, review_note, submitted_at, reviewed_at')
        .eq('status', 'pending')
        .gte('submitted_at', since(30 * DAY_MS));
    for (const profile of (pending || []) as ProfileRow[]) {
        const reference = `${profile.user_id}:${profile.submitted_at}`;
        const team = { name: displayName(profile), clergyKind: profile.kind, diocese: profile.diocese, contact: profile.contact, submittedAt: profile.submitted_at };
        const fresh = profile.submitted_at >= since(7 * DAY_MS);
        if (fresh) {
            const user = await accountOf(supabase, profile.user_id);
            if (await emailOnce(supabase, 'clergy_received', reference, profile.user_id, user?.email ?? null, () =>
                sendClergyEmail({ kind: 'received', clergyKind: profile.kind, name: displayName(profile), email: user?.email as string })) === 'sent') {
                summary.received += 1;
            }
            if (await emailOnce(supabase, 'clergy_team_new', reference, profile.user_id, 'team', () =>
                sendClergyTeamEmail({ stage: 'new', ...team })) === 'sent') {
                summary.team += 1;
            }
        }
        if (profile.submitted_at <= since(STALE_AFTER_MS)) {
            if (await emailOnce(supabase, 'clergy_team_stale', reference, profile.user_id, 'team', () =>
                sendClergyTeamEmail({ stage: 'stale', ...team })) === 'sent') {
                summary.stale += 1;
            }
        }
    }

    // 3. Decisões recentes: o push adiado pela noite, ou um email que falhou.
    const { data: decided } = await supabase
        .from('clergy_profiles')
        .select('user_id')
        .in('status', ['verified', 'rejected', 'revoked'])
        .gte('reviewed_at', since(RETRY_WINDOW_MS));
    for (const row of (decided || []) as { user_id: string }[]) {
        const result = await notifyClergyDecision(supabase, row.user_id, now);
        if ('email' in result && (result.email === 'sent' || result.push === 'sent')) summary.decisions += 1;
    }

    // 4. Convites recentes cujo push ainda não saiu.
    const { data: invited } = await supabase
        .from('email_notifications')
        .select('user_id')
        .eq('type', 'clergy_invite')
        .not('sent_at', 'is', null)
        .gte('sent_at', since(RETRY_WINDOW_MS));
    for (const row of (invited || []) as { user_id: string | null }[]) {
        if (!row.user_id) continue;
        const { data: applied } = await supabase.from('clergy_profiles').select('user_id').eq('user_id', row.user_id).maybeSingle();
        if (applied) continue;
        const user = await accountOf(supabase, row.user_id);
        if (await pushOnce(supabase, 'invite', row.user_id, row.user_id, { kind: inviteKindFor(user) }, now) === 'sent') {
            summary.invites += 1;
        }
    }
    return summary;
}

/** Para o admin: quando cada conta foi convidada (email ou push). */
export async function invitedAt(supabase: SupabaseClient, userIds: string[]) {
    const result = new Map<string, string>();
    if (userIds.length === 0) return result;
    const [emails, pushes] = await Promise.all([
        supabase.from('email_notifications').select('reference, sent_at').eq('type', 'clergy_invite').in('reference', userIds).not('sent_at', 'is', null),
        supabase.from('push_notifications').select('reference, sent_at').eq('type', PUSH_TYPE.invite).in('reference', userIds).not('sent_at', 'is', null),
    ]);
    for (const row of [...(emails.data || []), ...(pushes.data || [])] as { reference: string; sent_at: string }[]) {
        const current = result.get(row.reference);
        if (!current || row.sent_at < current) result.set(row.reference, row.sent_at);
    }
    return result;
}
