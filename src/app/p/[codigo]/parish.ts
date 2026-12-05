import { cache } from 'react';
import { supabaseServer } from '../../../lib/supabase';

export type ParishPreview = {
  name: string;
  place: string;
  photoUrl: string | null;
  priestName: string | null;
  memberCount: number;
};

const CODE = /^[A-Z2-9]{6}$/;
export const PARISH_ART = '/images/rezar/parish-panini.jpg';

export function parseParishCode(raw: string): string | null {
  try {
    const value = decodeURIComponent(raw).toUpperCase().replace(/[^A-Z0-9]/g, '');
    return CODE.test(value) ? value : null;
  } catch {
    return null;
  }
}

/** A paróquia deste código (`null` se não existe ou está escondida). Uma consulta por pedido. */
export const loadParish = cache(async (code: string): Promise<ParishPreview | null | 'unknown'> => {
  if (!supabaseServer) return 'unknown';
  const { data, error } = await supabaseServer.rpc('parish_detail', { p_code: code, p_id: null });
  if (error) return 'unknown';
  const row = (data ?? null) as Record<string, unknown> | null;
  if (!row || typeof row.name !== 'string') return null;
  const clergy = Array.isArray(row.clergy) ? row.clergy as Record<string, unknown>[] : [];
  const priest = clergy.find((person) => person.role === 'parish_priest') ?? clergy[0];
  const photo = typeof row.photo_path === 'string' && row.photo_path
    ? supabaseServer.storage.from('parish-photos').getPublicUrl(row.photo_path).data.publicUrl
    : null;
  return {
    name: row.name,
    place: [row.city, row.region].filter((part) => typeof part === 'string' && part).join(' · '),
    photoUrl: photo,
    priestName: typeof priest?.name === 'string' ? priest.name : null,
    memberCount: Number(row.member_count) || 0,
  };
});
