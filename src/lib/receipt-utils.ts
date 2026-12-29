import { supabaseServer } from './supabase';

/**
 * Get a signed URL for a receipt/file in Supabase Storage
 */
export async function getSignedUrl(path: string, bucket: string = 'receipts', expiresIn = 3600): Promise<string | null> {
    if (!supabaseServer) return null;

    try {
        const { data, error } = await supabaseServer
            .storage
            .from(bucket)
            .createSignedUrl(path, expiresIn);

        if (error || !data) {
            console.error('Error creating signed URL:', error);
            return null;
        }

        return data.signedUrl;
    } catch (e) {
        console.error('Exception creating signed URL:', e);
        return null;
    }
}

const RECEIPTS_PUBLIC_MARKER = '/storage/v1/object/public/receipts/';
const RECEIPTS_SIGNED_MARKER = '/storage/v1/object/sign/receipts/';

export function extractReceiptPath(value?: string | null): string | null {
    if (!value) return null;
    const raw = String(value).trim();
    if (!raw) return null;

    // Already a bare storage path
    if (!raw.startsWith('http://') && !raw.startsWith('https://')) {
        return raw.replace(/^\/+/, '');
    }

    const publicIdx = raw.indexOf(RECEIPTS_PUBLIC_MARKER);
    if (publicIdx !== -1) {
        return decodeURIComponent(raw.slice(publicIdx + RECEIPTS_PUBLIC_MARKER.length));
    }

    const signedIdx = raw.indexOf(RECEIPTS_SIGNED_MARKER);
    if (signedIdx !== -1) {
        const tail = raw.slice(signedIdx + RECEIPTS_SIGNED_MARKER.length);
        const clean = tail.split('?')[0] || '';
        return decodeURIComponent(clean);
    }

    return null;
}

export async function toSignedReceiptUrl(value?: string | null, expiresIn = 3600): Promise<string | null> {
    if (!value) return null;
    const path = extractReceiptPath(value);
    if (!path) return value;
    return getSignedUrl(path, 'receipts', expiresIn);
}

const STORED_ADDRESS = /\/storage\/v1\/object\/(?:public|sign)\/(receipts|payment-proofs)\/([^?#]+)/;

/** Where a saved receipt is: a bare path, or an old permanent address from before links were signed. */
export function locateReceipt(value: string, bucket = 'receipts'): { bucket: string; path: string } | null {
    const raw = value.trim();
    if (!raw) return null;
    if (!/^https?:\/\//i.test(raw)) return { bucket, path: raw.replace(/^\/+/, '') };
    try {
        const match = raw.match(STORED_ADDRESS);
        return match && { bucket: match[1], path: decodeURIComponent(match[2]) };
    } catch {
        return null;
    }
}

/**
 * Signed links for a whole list, with one request per bucket. The answer goes from
 * each saved value to its link; a value we cannot open is left out.
 */
export async function signReceipts(values: (string | null | undefined)[], bucket = 'receipts', expiresIn = 3600): Promise<Map<string, string>> {
    const links = new Map<string, string>();
    if (!supabaseServer) return links;

    const wanted = new Map<string, Map<string, string>>();
    for (const value of values) {
        const place = value ? locateReceipt(value, bucket) : null;
        if (!value || !place) continue;
        wanted.set(place.bucket, (wanted.get(place.bucket) ?? new Map()).set(value, place.path));
    }

    for (const [from, files] of wanted) {
        const { data, error } = await supabaseServer.storage.from(from).createSignedUrls([...new Set(files.values())], expiresIn);
        if (error) console.error('Error creating signed URLs:', error);
        const signed = new Map((data ?? []).filter(file => !file.error && file.signedUrl).map(file => [file.path, file.signedUrl]));
        for (const [value, path] of files) {
            const link = signed.get(path);
            if (link) links.set(value, link);
        }
    }
    return links;
}

/**
 * Upload a receipt to Supabase Storage
 */
export async function uploadReceipt(
    file: File | Blob,
    path: string,
    bucket: string = 'receipts'
): Promise<{ path: string; error: any }> {
    if (!supabaseServer) return { path: '', error: 'Server config error' };

    const { data, error } = await supabaseServer
        .storage
        .from(bucket)
        .upload(path, file, {
            upsert: true
        });

    return { path: data?.path || '', error };
}
