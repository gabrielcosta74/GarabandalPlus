import { cache } from 'react';
import { supabaseServer } from '../../../lib/supabase';

export type InvitePreview = {
  creatorName: string | null;
  days: number | null;
  goingCount: number;
  kind: 'challenge' | 'session';
  practice: 'rosary' | 'gospel' | 'novena' | 'custom';
  startsAt: string;
  title: string;
};

const CODE = /^[A-Z0-9]{6,12}$/;
const PRACTICES = ['rosary', 'gospel', 'novena', 'custom'] as const;

/** A pintura do convite, a mesma da app para cada oração. */
export const INVITE_ART: Record<InvitePreview['practice'], string> = {
  rosary: '/images/rezar/rosary-murillo.jpg',
  gospel: '/images/rezar/bible-van-gogh.jpg',
  novena: '/images/rezar/novenas-restout.jpg',
  custom: '/images/rezar/community-dagnan-bouveret.jpg',
};

export function parseCode(raw: string): string | null {
  try {
    const value = decodeURIComponent(raw).trim().toUpperCase();
    return CODE.test(value) ? value : null;
  } catch {
    return null;
  }
}

function parsePreview(data: unknown): InvitePreview | null {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  const row = data as Record<string, unknown>;
  const title = typeof row.title === 'string' ? row.title : null;
  const startsAt = typeof row.starts_at === 'string' ? row.starts_at : null;
  const kind = row.kind === 'challenge' || row.kind === 'session' ? row.kind : null;
  if (!title || !startsAt || !kind) return null;
  const creator = (row.creator && typeof row.creator === 'object' ? row.creator : {}) as Record<string, unknown>;
  const practice = PRACTICES.find((value) => value === row.practice) ?? 'custom';
  return {
    creatorName: typeof creator.name === 'string' && creator.name.trim() ? creator.name.trim() : null,
    days: typeof row.days === 'number' ? row.days : null,
    goingCount: typeof row.going_count === 'number' ? row.going_count : Number(row.going_count) || 0,
    kind,
    practice,
    startsAt,
    title,
  };
}

/**
 * O convite deste código: `null` se terminou ou não existe, `'unknown'` se não
 * foi possível confirmar (mostra-se o convite sem detalhes em vez de o dar como
 * terminado). Uma só consulta por pedido, para a página e para a imagem.
 */
export const loadInvite = cache(async (code: string): Promise<InvitePreview | null | 'unknown'> => {
  if (!supabaseServer) return 'unknown';
  const { data, error } = await supabaseServer.rpc('gathering_preview', { p_code: code });
  return error ? 'unknown' : parsePreview(data);
});

/**
 * O que a imagem de pré-visualização diz por baixo do título. A hora fica de
 * fora: o servidor não sabe o fuso de quem recebe o link (a página mostra-a).
 */
export function inviteMetaLine(preview: InvitePreview, english: boolean): string {
  const going = preview.goingCount === 1
    ? (english ? '1 person is praying' : '1 pessoa vai rezar')
    : (english ? `${preview.goingCount} people are praying` : `${preview.goingCount} pessoas vão rezar`);
  const days = preview.kind === 'challenge' && preview.days ? (english ? `${preview.days} days` : `${preview.days} dias`) : null;
  return [days, preview.goingCount > 0 ? going : null].filter(Boolean).join(' · ');
}
