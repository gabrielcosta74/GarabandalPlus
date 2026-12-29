const OBJECT_PATH = /^\/storage\/v1\/object\/(?:public|sign|authenticated)\/([^/]+)\/(.+)$/;

/** Path of a file inside one of our buckets, or null when the address is anything else. */
export function storageObjectPath(
  address: string | null | undefined,
  bucket: string,
  supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL,
): string | null {
  if (!address || !supabaseUrl) return null;
  try {
    const url = new URL(address);
    if (url.host !== new URL(supabaseUrl).host) return null;
    const match = OBJECT_PATH.exec(url.pathname);
    return match && match[1] === bucket ? decodeURIComponent(match[2]) : null;
  } catch {
    return null;
  }
}

/**
 * The file to delete after `uploadedPath` took the place of `previousAddress`. Null when there
 * is none, including when the upload wrote over the same path: deleting it would lose the new file.
 */
export function replacedObjectPath(previousAddress: string | null | undefined, bucket: string, uploadedPath: string): string | null {
  const previous = storageObjectPath(previousAddress, bucket);
  return previous === uploadedPath ? null : previous;
}
