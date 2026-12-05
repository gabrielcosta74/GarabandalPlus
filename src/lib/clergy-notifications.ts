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
 * GUIA DA PRIMEIRA SEMANA (padres verificados; app: docs/PLANO_AVISOS_PADRE.md):
 *
 *   2  dia seguinte, sem paróquia                  push "Sua paróquia na app"
 *   3  dia 2, ainda sem paróquia                   email com os 3 toques
 *   4  dia seguinte a criar a paróquia             push do primeiro passo em falta:
 *                                                  horários → aviso → QR (nenhum fiel entrou)
 *   5  5 dias depois de criar, nenhum fiel entrou  email "Como trazer os paroquianos"
 *
 * Os pushes do guia saem entre as 9h e as 11h no fuso do padre. Na primeira
 * semana depois de verificado, no máximo 3 pushes e 2 emails (as boas-vindas
 * contam). Cada passo sai uma vez por conta e só se ainda estiver por fazer.
 * "Partilhou o QR" só existe no telefone: o servidor lê "algum fiel entrou".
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
import type { ClergyEmailKind, ClergyVariant } from './email-renderer';

type ClergyKind = 'priest' | 'deacon';
type Decision = 'verified' | 'rejected' | 'revoked';

const CHANNEL = 'avisos';
const PUSH_KIND = 'clergy';
const QUIET_FROM = 22;
const QUIET_UNTIL = 8;
/** O guia sai de manhã no fuso do padre: o cron corre de hora a hora. */
const GUIDE_FROM = 9;
const GUIDE_UNTIL = 11;
const FALLBACK_TIMEZONE = 'Europe/Lisbon';
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
/** O email de pedido recebido promete resposta neste prazo. */
const STALE_AFTER_MS = 2 * DAY_MS;
/** Quanto tempo o cron insiste num push adiado ou num email que falhou. */
const RETRY_WINDOW_MS = 3 * DAY_MS;
/** "O dia seguinte": pelo menos 20 horas depois, na manhã seguinte. */
const NEXT_DAY_MS = 20 * HOUR_MS;
const FIRST_WEEK_MS = 7 * DAY_MS;
const FIRST_WEEK_PUSHES = 3;
const FIRST_WEEK_EMAILS = 2;
/** Só os padres verificados há menos disto entram no guia. */
const GUIDE_WINDOW_MS = 30 * DAY_MS;

const PUSH_TYPE = {
    invite: 'clergy_invite',
    verified: 'clergy_verified',
    rejected: 'clergy_rejected',
    guideParish: 'clergy_guide_parish',
    guideStep: 'clergy_guide_step',
} as const;

/**
 * Destinos que todas as versões publicadas da app abrem (lib/notifications/destination.ts).
 * O pedido e o estado estão no Perfil; o Ministério (e a paróquia) estão no Rezar.
 */
const URL = { profile: '/profile', pray: '/pray' } as const;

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

const PROFILE_COLUMNS = 'user_id, kind, title, public_name, diocese, contact, status, review_note, submitted_at, reviewed_at';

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

export type PushLanguage = 'en' | ClergyVariant;

/** Inglês, português de Portugal ("pt-PT") ou, por omissão, do Brasil. */
export function languageOf(locale: string | null | undefined): PushLanguage {
    const value = (locale || '').toLowerCase().replace('_', '-');
    if (value.startsWith('en')) return 'en';
    if (value === 'pt-pt' || value.startsWith('pt-pt')) return 'pt';
    return 'br';
}

/** Os emails são só em português: quem tem a app em inglês recebe pt-BR. */
export const emailVariantOf = (locale: string | null | undefined): ClergyVariant =>
    languageOf(locale) === 'pt' ? 'pt' : 'br';

export type PushStage = 'invite' | 'verified' | 'rejected' | 'guide_parish' | 'guide_schedule' | 'guide_notice' | 'guide_qr';

/**
 * Títulos curtos (até 25 caracteres) e corpo até 90. O corpo nunca leva o motivo
 * de uma recusa. Os avisos da paróquia não chegam por push aos fiéis: o texto
 * não o promete.
 */
export function clergyPushCopy(
    stage: PushStage,
    locale: string | null,
    who: { kind: ClergyKind; title?: string | null; publicName?: string | null },
) {
    const lang = languageOf(locale);
    const w = (br: string, pt: string, en: string) => (lang === 'en' ? en : lang === 'pt' ? pt : br);
    switch (stage) {
        case 'invite': {
            const priest = who.kind === 'priest';
            return {
                title: w(priest ? 'Padre, falta um passo' : 'Diácono, falta um passo', priest ? 'Padre, falta um passo' : 'Diácono, falta um passo', priest ? 'Father, one step left' : 'Deacon, one step left'),
                body: w(
                    'Verifique sua conta e receba o Ministério: Missa do dia, pedidos dos fiéis e Ritual de Bênçãos.',
                    'Verifique a sua conta e receba o Ministério: Missa do dia, pedidos dos fiéis e Ritual de Bênçãos.',
                    "Verify your account to open the Ministry: today's Mass, prayer requests and the Book of Blessings.",
                ),
            };
        }
        case 'verified': {
            const first = firstName(who.publicName);
            const name = who.title && first ? `${who.title} ${first}` : null;
            return lang === 'en'
                ? { title: 'Your account is verified', body: 'Tap Pray → Ministry and create your parish page.' }
                : { title: name ? `Conta verificada, ${name}` : 'Conta verificada', body: 'Toque em Rezar → Ministério e crie a página da sua paróquia.' };
        }
        case 'rejected':
            return {
                title: w('Pedido de verificação', 'Pedido de verificação', 'Verification request'),
                body: w('Falta acertar um detalhe. Veja o motivo no seu perfil.', 'Falta acertar um detalhe. Veja o motivo no seu perfil.', 'One detail needs fixing. See why in your profile.'),
            };
        case 'guide_parish':
            return {
                title: w('Sua paróquia na app', 'A sua paróquia na app', 'Your parish in the app'),
                body: w('Nome e cidade bastam. Depois os fiéis entram pelo QR.', 'Nome e cidade bastam. Depois os fiéis entram pelo QR.', 'A name and a city are enough. Then people join with the QR code.'),
            };
        case 'guide_schedule':
            return {
                title: w('Os horários da Missa', 'Os horários da Missa', 'Mass times'),
                body: w('No cartão da paróquia, toque em Horários e adicione as Missas.', 'No cartão da paróquia, toque em Horários e adicione as Missas.', 'On the parish card, tap Times and add the Masses.'),
            };
        case 'guide_notice':
            return {
                title: w('Primeiro aviso', 'Primeiro aviso', 'First notice'),
                body: w('Abra a paróquia e, em Avisos, toque em Escrever. Fica na página da paróquia.', 'Abra a paróquia e, em Avisos, toque em Escrever. Fica na página da paróquia.', 'Open the parish and, under Notices, tap Write. It shows on the parish page.'),
            };
        case 'guide_qr':
            return {
                title: w('O QR da paróquia', 'O QR da paróquia', 'The parish QR code'),
                body: w('Toque em Mostrar QR e mostre-o no fim da Missa. É assim que eles entram.', 'Toque em Mostrar QR e mostre-o no fim da Missa. É assim que entram.', 'Tap Show QR and show it after Mass. That is how people join.'),
            };
    }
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

/** O aparelho visto mais recentemente (com ou sem push) manda na língua e no fuso. */
async function primaryDeviceOf(supabase: SupabaseClient, userId: string): Promise<Device | undefined> {
    const { data } = await supabase
        .from('member_devices')
        .select('expo_push_token, timezone, locale, last_seen_at')
        .eq('user_id', userId)
        .order('last_seen_at', { ascending: false, nullsFirst: false })
        .limit(1);
    return ((data || []) as Device[])[0];
}

function primaryDevice(devices: Device[]) {
    return [...devices].sort((a, b) => (b.last_seen_at || '').localeCompare(a.last_seen_at || ''))[0];
}

function localHour(device: Device | undefined, now: Date) {
    return localHourFor(device?.timezone || FALLBACK_TIMEZONE, now) ?? localHourFor(FALLBACK_TIMEZONE, now) ?? 12;
}

const isQuiet = (hour: number) => hour >= QUIET_FROM || hour < QUIET_UNTIL;
export const isGuideHour = (hour: number) => hour >= GUIDE_FROM && hour < GUIDE_UNTIL;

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
    type: string,
    stage: PushStage,
    url: string,
    reference: string,
    userId: string,
    who: { kind: ClergyKind; title?: string | null; publicName?: string | null },
    now: Date,
): Promise<SendOutcome> {
    const devices = await devicesFor(supabase, userId);
    if (devices.length === 0) return 'no_devices';
    const device = primaryDevice(devices);
    // De noite não se envia nem se reserva: o cron volta a tentar de manhã.
    if (isQuiet(localHour(device, now))) return 'quiet_hours';

    const recordId = await claimPush(supabase, type, reference, userId);
    if (!recordId) return 'already_sent';

    const copy = clergyPushCopy(stage, device?.locale ?? null, who);
    const messages: ExpoPushMessage[] = devices.map((item) => ({
        to: item.expo_push_token as string,
        title: copy.title,
        body: copy.body,
        channelId: CHANNEL,
        sound: 'default',
        data: { kind: PUSH_KIND, url },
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

/** Língua dos emails: a do aparelho mais recente, senão a da conta. */
async function emailVariantFor(supabase: SupabaseClient, userId: string, user: AccountLike | null): Promise<ClergyVariant> {
    const device = await primaryDeviceOf(supabase, userId);
    const meta = user?.user_metadata?.locale;
    return emailVariantOf(device?.locale || (typeof meta === 'string' ? meta : null));
}

const displayName = (profile: Pick<ProfileRow, 'title' | 'public_name'>) => `${profile.title} ${profile.public_name}`;
const shortNameOf = (profile: Pick<ProfileRow, 'title' | 'public_name'>) => {
    const first = firstName(profile.public_name);
    return first ? `${profile.title} ${first}` : null;
};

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
    const variant = await emailVariantFor(supabase, userId, user);
    const email = await emailOnce(supabase, 'clergy_invite', userId, userId, user.email ?? null, () =>
        sendClergyEmail({ kind: 'invite', clergyKind: kind, name: accountName(user), variant, email: user.email as string }));
    const push = await pushOnce(supabase, PUSH_TYPE.invite, 'invite', URL.profile, userId, userId, { kind }, now);
    return { status: 'ok' as const, email, push };
}

/** Avisa o padre da decisão da equipa. Seguro de chamar mais de uma vez. */
export async function notifyClergyDecision(supabase: SupabaseClient, userId: string, now = new Date()) {
    const { data } = await supabase.from('clergy_profiles').select(PROFILE_COLUMNS).eq('user_id', userId).maybeSingle();
    const profile = data as ProfileRow | null;
    if (!profile || profile.status === 'pending' || !profile.reviewed_at) return { status: 'not_decided' as const };

    const decision = profile.status;
    const reference = `${profile.user_id}:${profile.reviewed_at}`;
    const user = await accountOf(supabase, userId);
    const variant = await emailVariantFor(supabase, userId, user);
    const email = await emailOnce(supabase, `clergy_${decision}`, reference, userId, user?.email ?? null, () =>
        sendClergyEmail({
            kind: decision as ClergyEmailKind,
            clergyKind: profile.kind,
            name: displayName(profile),
            note: profile.review_note,
            shortName: shortNameOf(profile),
            variant,
            email: user?.email as string,
        }));
    // Retirar o selo é conversa para email, não para o ecrã bloqueado.
    const push = decision === 'revoked'
        ? null
        : await pushOnce(
            supabase,
            PUSH_TYPE[decision],
            decision,
            decision === 'verified' ? URL.pray : URL.profile,
            reference,
            userId,
            { kind: profile.kind, title: profile.title, publicName: profile.public_name },
            now,
        );
    return { status: decision, email, push };
}

/* -------------------------------------------------------------------------- */
/*                         Guia da primeira semana                            */
/* -------------------------------------------------------------------------- */

export type ParishState = {
    parish: { id: string; name: string; created_at: string } | null;
    schedules: number;
    notices: number;
    /** Fiéis que entraram, sem contar o clero da paróquia. */
    members: number;
};

export type GuideAction =
    | { channel: 'push'; type: string; stage: PushStage }
    | { channel: 'email'; type: 'clergy_guide_parish' | 'clergy_guide_members'; kind: 'guide_parish' | 'guide_members' };

/**
 * O que o guia faz agora por este padre (uma ação, ou nada). Puro, para testar:
 * quem chama sabe o estado, a hora local e o que já saiu.
 */
export function nextGuideAction(input: {
    now: Date;
    verifiedAt: string;
    localHour: number;
    state: ParishState;
    /** Tipos (push e email) do guia que já saíram para este padre. */
    sentTypes: Set<string>;
    /** Pushes e emails de padre enviados desde a verificação. */
    pushesSinceVerified: number;
    emailsSinceVerified: number;
}): GuideAction | null {
    const { now, state, sentTypes } = input;
    if (!isGuideHour(input.localHour)) return null;
    const sinceVerified = now.getTime() - Date.parse(input.verifiedAt);
    if (!(sinceVerified >= 0) || sinceVerified > GUIDE_WINDOW_MS) return null;
    const firstWeek = sinceVerified < FIRST_WEEK_MS;
    const canPush = !firstWeek || input.pushesSinceVerified < FIRST_WEEK_PUSHES;
    const canEmail = !firstWeek || input.emailsSinceVerified < FIRST_WEEK_EMAILS;

    if (!state.parish) {
        // Sem paróquia, o guia só fala na primeira semana: depois disso, silêncio.
        if (!firstWeek) return null;
        if (sinceVerified >= 2 * DAY_MS && canEmail && !sentTypes.has('clergy_guide_parish:email')) {
            return { channel: 'email', type: 'clergy_guide_parish', kind: 'guide_parish' };
        }
        if (sinceVerified >= NEXT_DAY_MS && canPush && !sentTypes.has(PUSH_TYPE.guideParish)) {
            return { channel: 'push', type: PUSH_TYPE.guideParish, stage: 'guide_parish' };
        }
        return null;
    }

    const sinceParish = now.getTime() - Date.parse(state.parish.created_at);
    if (sinceParish >= 5 * DAY_MS && sinceParish <= GUIDE_WINDOW_MS && state.members === 0 && canEmail
        && !sentTypes.has('clergy_guide_members:email')) {
        return { channel: 'email', type: 'clergy_guide_members', kind: 'guide_members' };
    }
    if (sinceParish >= NEXT_DAY_MS && sinceParish <= 14 * DAY_MS && canPush && !sentTypes.has(PUSH_TYPE.guideStep)) {
        const stage: PushStage | null = state.schedules === 0 ? 'guide_schedule'
            : state.notices === 0 ? 'guide_notice'
                : state.members === 0 ? 'guide_qr'
                    : null;
        if (stage) return { channel: 'push', type: PUSH_TYPE.guideStep, stage };
    }
    return null;
}

export async function parishStateOf(supabase: SupabaseClient, userId: string): Promise<ParishState> {
    const { data: links } = await supabase.from('parish_clergy').select('parish_id').eq('user_id', userId);
    const linked = ((links || []) as { parish_id: string }[]).map((row) => row.parish_id);
    let query = supabase.from('parishes').select('id, name, created_at').eq('hidden', false).order('created_at', { ascending: true }).limit(1);
    query = linked.length ? query.or(`created_by.eq.${userId},id.in.(${linked.join(',')})`) : query.eq('created_by', userId);
    const { data: parishes } = await query;
    const parish = ((parishes || []) as { id: string; name: string; created_at: string }[])[0] ?? null;
    if (!parish) return { parish: null, schedules: 0, notices: 0, members: 0 };

    const [{ count: schedules }, { count: notices }, { data: clergy }, { data: members }] = await Promise.all([
        supabase.from('parish_schedule').select('id', { count: 'exact', head: true }).eq('parish_id', parish.id),
        supabase.from('parish_notices').select('id', { count: 'exact', head: true }).eq('parish_id', parish.id),
        supabase.from('parish_clergy').select('user_id').eq('parish_id', parish.id),
        supabase.from('parish_members').select('user_id').eq('parish_id', parish.id).limit(500),
    ]);
    const clergyIds = new Set([userId, ...((clergy || []) as { user_id: string }[]).map((row) => row.user_id)]);
    const faithful = ((members || []) as { user_id: string }[]).filter((row) => !clergyIds.has(row.user_id)).length;
    return { parish, schedules: schedules ?? 0, notices: notices ?? 0, members: faithful };
}

async function guideOne(supabase: SupabaseClient, profile: ProfileRow, now: Date) {
    const userId = profile.user_id;
    const verifiedAt = profile.reviewed_at as string;
    const device = await primaryDeviceOf(supabase, userId);
    const hour = localHour(device, now);
    if (!isGuideHour(hour)) return null;

    const [{ data: pushes }, { data: emails }, state] = await Promise.all([
        supabase.from('push_notifications').select('type, sent_at').eq('user_id', userId).like('type', 'clergy_%').not('sent_at', 'is', null),
        supabase.from('email_notifications').select('type, sent_at').eq('user_id', userId).like('type', 'clergy_%').not('sent_at', 'is', null),
        parishStateOf(supabase, userId),
    ]);
    const pushRows = (pushes || []) as { type: string; sent_at: string }[];
    const emailRows = (emails || []) as { type: string; sent_at: string }[];
    const sentTypes = new Set([...pushRows.map((row) => row.type), ...emailRows.map((row) => `${row.type}:email`)]);
    const action = nextGuideAction({
        now,
        verifiedAt,
        localHour: hour,
        state,
        sentTypes,
        pushesSinceVerified: pushRows.filter((row) => row.sent_at >= verifiedAt).length,
        emailsSinceVerified: emailRows.filter((row) => row.sent_at >= verifiedAt).length,
    });
    if (!action) return null;

    if (action.channel === 'push') {
        const outcome = await pushOnce(supabase, action.type, action.stage, URL.pray, userId, userId,
            { kind: profile.kind, title: profile.title, publicName: profile.public_name }, now);
        return outcome === 'sent' ? action.stage : null;
    }
    const user = await accountOf(supabase, userId);
    const variant = emailVariantOf(device?.locale || (typeof user?.user_metadata?.locale === 'string' ? user.user_metadata.locale : null));
    const outcome = await emailOnce(supabase, action.type, userId, userId, user?.email ?? null, () =>
        sendClergyEmail({
            kind: action.kind,
            clergyKind: profile.kind,
            name: displayName(profile),
            shortName: shortNameOf(profile),
            parishName: state.parish?.name ?? null,
            variant,
            email: user?.email as string,
        }));
    return outcome === 'sent' ? action.kind : null;
}

/* -------------------------------------------------------------------------- */
/*                                Cron horário                                */
/* -------------------------------------------------------------------------- */

/**
 * Corre no cron horário de push: pedidos recebidos, pedidos parados, o que ficou
 * por enviar das decisões e convites recentes, e o guia da primeira semana.
 */
export async function processClergyNotifications(supabase: SupabaseClient, now = new Date()) {
    const summary = { received: 0, team: 0, stale: 0, decisions: 0, invites: 0, guide: [] as string[] };
    const since = (ms: number) => new Date(now.getTime() - ms).toISOString();

    // 1 e 2. Pedidos à espera: confirmação ao próprio, aviso e lembrete à equipa.
    const { data: pending } = await supabase
        .from('clergy_profiles')
        .select(PROFILE_COLUMNS)
        .eq('status', 'pending')
        .gte('submitted_at', since(30 * DAY_MS));
    for (const profile of (pending || []) as ProfileRow[]) {
        const reference = `${profile.user_id}:${profile.submitted_at}`;
        const team = { name: displayName(profile), clergyKind: profile.kind, diocese: profile.diocese, contact: profile.contact, submittedAt: profile.submitted_at };
        if (profile.submitted_at >= since(7 * DAY_MS)) {
            const user = await accountOf(supabase, profile.user_id);
            const variant = await emailVariantFor(supabase, profile.user_id, user);
            if (await emailOnce(supabase, 'clergy_received', reference, profile.user_id, user?.email ?? null, () =>
                sendClergyEmail({ kind: 'received', clergyKind: profile.kind, name: displayName(profile), shortName: shortNameOf(profile), variant, email: user?.email as string })) === 'sent') {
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
        if (await pushOnce(supabase, PUSH_TYPE.invite, 'invite', URL.profile, row.user_id, row.user_id, { kind: inviteKindFor(user) }, now) === 'sent') {
            summary.invites += 1;
        }
    }

    // 5. Guia da primeira semana: só padres (as paróquias são deles), verificados há menos de 30 dias.
    const { data: verified } = await supabase
        .from('clergy_profiles')
        .select(PROFILE_COLUMNS)
        .eq('status', 'verified')
        .eq('kind', 'priest')
        .gte('reviewed_at', since(GUIDE_WINDOW_MS));
    for (const profile of (verified || []) as ProfileRow[]) {
        if (!profile.reviewed_at) continue;
        const done = await guideOne(supabase, profile, now).catch((error) => {
            console.error('[clergy] guide failed', profile.user_id, error);
            return null;
        });
        if (done) summary.guide.push(done);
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
