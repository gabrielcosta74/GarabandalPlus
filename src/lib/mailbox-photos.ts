import { supabaseServer } from './supabase';
import { photoUrl } from './pilgrim-photos';

/**
 * Fotografias de perfil de quem nos escreve, pelo email da conta no site.
 * Só dados nossos: os endereços nunca vão para um serviço de fora.
 */
type Account = { id: string; email?: string | null; user_metadata?: { avatar_url?: unknown; picture?: unknown } | null };
type Member = { id: string; email: string | null; avatar_url: string | null };
type Profile = { user_id: string; avatar_url: string | null };

const clean = (email?: string | null) => (email || '').trim().toLowerCase();

/** A fotografia que a pessoa escolheu ganha à da conta Google. */
export function photosByEmail(accounts: Account[], members: Member[], profiles: Profile[]) {
    const photos = new Map<string, string>();
    const chosen = new Map<string, string>();
    for (const row of profiles) if (photoUrl(row.avatar_url)) chosen.set(row.user_id, row.avatar_url!);
    for (const row of members) {
        if (!photoUrl(row.avatar_url)) continue;
        chosen.set(row.id, row.avatar_url!);
        if (clean(row.email)) photos.set(clean(row.email), row.avatar_url!);
    }
    for (const account of accounts) {
        const photo = chosen.get(account.id) || photoUrl(account.user_metadata?.avatar_url) || photoUrl(account.user_metadata?.picture);
        // O email da conta foi confirmado; o da ficha pode ter sido escrito à mão.
        if (photo && clean(account.email)) photos.set(clean(account.email), photo);
    }
    return photos;
}

const KEEP_MS = 10 * 60_000;
let cache: { at: number; photos: Promise<Map<string, string>> } | null = null;

async function load() {
    const db = supabaseServer;
    if (!db) return new Map<string, string>();
    const [members, profiles] = await Promise.all([
        db.from('membros').select('id, email, avatar_url').not('avatar_url', 'is', null),
        db.from('community_profiles').select('user_id, avatar_url').not('avatar_url', 'is', null),
    ]);
    if (members.error) throw members.error;
    if (profiles.error) throw profiles.error;
    const accounts: Account[] = [];
    for (let page = 1; ; page += 1) {
        const { data, error } = await db.auth.admin.listUsers({ page, perPage: 1000 });
        if (error) throw error;
        accounts.push(...data.users);
        if (data.users.length < 1000) break;
    }
    return photosByEmail(accounts, members.data || [], profiles.data || []);
}

export async function mailboxPhotos(emails: string[]): Promise<Record<string, string>> {
    if (!cache || Date.now() - cache.at > KEEP_MS) {
        const entry = { at: Date.now(), photos: load() };
        entry.photos.catch(() => { if (cache === entry) cache = null; });
        cache = entry;
    }
    const photos = await cache.photos;
    return Object.fromEntries(emails.map(clean).flatMap((email) => {
        const photo = photos.get(email);
        return photo ? [[email, photo]] : [];
    }));
}
