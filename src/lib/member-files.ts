import type { SupabaseClient } from '@supabase/supabase-js';
import { storageObjectPath } from './storage-path';

export const MEMBER_FILES_BUCKET = 'member-private-files';
const SIGNED_URL_SECONDS = 12 * 60 * 60;
const REUSE_MS = 60 * 60 * 1000;

type FileRow = {
  file_url?: string | null;
  file_url_en?: string | null;
  cover_image_url?: string | null;
  member_gallery_images?: { image_url?: string | null }[] | null;
};

const FILE_FIELDS = ['file_url', 'file_url_en', 'cover_image_url'] as const;

const memberFilePath = (address?: string | null) => storageObjectPath(address, MEMBER_FILES_BUCKET);

/**
 * The address to store. Pages send back the signed link they received, which expires, so files
 * of the members' bucket always go to the database by their permanent address, without a token.
 */
export function permanentFileUrl(address?: string | null): string | null {
  if (!address) return null;
  if (!memberFilePath(address)) return address;
  const { origin, pathname } = new URL(address);
  return origin + pathname.replace(/\/object\/(?:sign|authenticated)\//, '/object/public/');
}

const reusable = new Map<string, { url: string; signedAt: number }>();

async function signPaths(supabase: SupabaseClient, paths: string[], reuse: boolean) {
  const now = Date.now();
  const signed = new Map<string, string>();
  const missing = paths.filter((path) => {
    const known = reuse ? reusable.get(path) : undefined;
    if (!known || now - known.signedAt >= REUSE_MS) return true;
    signed.set(path, known.url);
    return false;
  });
  if (missing.length === 0) return signed;

  try {
    const { data, error } = await supabase.storage
      .from(MEMBER_FILES_BUCKET)
      .createSignedUrls(missing, SIGNED_URL_SECONDS);
    if (error) throw error;
    for (const item of data ?? []) {
      if (!item.path || !item.signedUrl || item.error) continue;
      signed.set(item.path, item.signedUrl);
      if (reuse) reusable.set(item.path, { url: item.signedUrl, signedAt: now });
    }
    const failed = missing.filter((path) => !signed.has(path));
    if (failed.length > 0) console.error('Ficheiros dos membros por assinar:', failed);
  } catch (error) {
    console.error('Não foi possível assinar os ficheiros dos membros:', error);
  }
  return signed;
}

/**
 * Copies of the rows with the files of the members' bucket behind signed links. Addresses hosted
 * elsewhere, and files that could not be signed, keep the address they had.
 *
 * `reuse` hands out the same link for an hour. A new token is a new address to the browser and
 * the app, which would download every cover again on each visit.
 */
export async function withSignedFiles<T extends FileRow>(
  supabase: SupabaseClient,
  rows: T[],
  { reuse = false } = {},
): Promise<T[]> {
  const addresses = rows.flatMap((row) => [
    ...FILE_FIELDS.map((field) => row[field]),
    ...(row.member_gallery_images ?? []).map((image) => image.image_url),
  ]);
  const paths = addresses.map(memberFilePath).filter((path): path is string => path !== null);
  if (paths.length === 0) return rows;

  const signed = await signPaths(supabase, [...new Set(paths)], reuse);
  const sign = (address?: string | null) => signed.get(memberFilePath(address) ?? '') ?? address;

  return rows.map((row) => {
    const copy = { ...row };
    for (const field of FILE_FIELDS) {
      if (row[field]) copy[field] = sign(row[field]);
    }
    if (row.member_gallery_images) {
      copy.member_gallery_images = row.member_gallery_images.map((image) =>
        image.image_url ? { ...image, image_url: sign(image.image_url) } : image);
    }
    return copy;
  });
}
