import 'server-only';

import { normalizeForMatch } from './classify';
import { payerNameMatch } from './invoice-safety';
import { db } from './server';
import type { SplitMember } from './split';

type MemberRow = {
  id: string; nome: string | null; numero_socio: string | number | null; email: string | null; nif: string | null;
  address: string | null; postal_code: string | null; city: string | null; country: string | null;
  proxima_quota: string | null; estado_quota: string | null;
};

const COLUMNS = 'id, nome, numero_socio, email, nif, address, postal_code, city, country, proxima_quota, estado_quota';
const PAGE = 1000;
const text = (value: unknown) => String(value ?? '').trim();

function toMember(row: MemberRow, match: SplitMember['match']): SplitMember {
  return {
    id: row.id, name: text(row.nome), number: text(row.numero_socio), email: text(row.email),
    nif: text(row.nif).replace(/\D/g, '') || null, address: text(row.address), zip: text(row.postal_code),
    city: text(row.city), country: (text(row.country) || 'PT').toUpperCase(),
    nextFee: row.proxima_quota ? row.proxima_quota.slice(0, 10) : null, match,
  };
}

/** Only people with a member number, and never a revoked one: their fee cannot be registered here. */
async function loadMembers(): Promise<MemberRow[]> {
  const rows: MemberRow[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await db().from('membros').select(COLUMNS)
      .not('numero_socio', 'is', null).order('id', { ascending: true }).range(from, from + PAGE - 1);
    if (error) throw error;
    rows.push(...(data || []) as MemberRow[]);
    if ((data || []).length < PAGE) break;
  }
  return rows.filter(row => text(row.estado_quota).toLowerCase() !== 'revogado');
}

/** Members the bank name may belong to. Pre-chosen only when exactly one has the whole name. */
export async function membersForPayer(payer: string | null): Promise<{ members: SplitMember[]; suggestedId: string | null }> {
  if (!payer) return { members: [], suggestedId: null };
  const members = (await loadMembers())
    .flatMap(row => {
      const match = payerNameMatch(payer, row.nome);
      return match ? [toMember(row, match)] : [];
    })
    .sort((a, b) => (a.match === b.match ? a.name.localeCompare(b.name) : a.match === 'exact' ? -1 : 1))
    .slice(0, 8);
  const exact = members.filter(member => member.match === 'exact');
  return { members, suggestedId: exact.length === 1 ? exact[0].id : null };
}

/** Accents never matter: "joao" finds "João". */
export async function searchMembers(term: string): Promise<SplitMember[]> {
  const query = term.trim().slice(0, 80);
  if (!query) return [];
  const digits = query.replace(/[\s.-]/g, '');
  const numeric = /^\d+$/.test(digits);
  if (!numeric && query.length < 3) return [];
  const words = normalizeForMatch(query).split(' ').filter(Boolean);
  return (await loadMembers())
    .filter(row => numeric
      ? text(row.numero_socio) === digits || digits.length >= 5 && text(row.nif).replace(/\D/g, '') === digits
      : text(row.email).toLowerCase() === query.toLowerCase()
        || words.length > 0 && words.every(word => normalizeForMatch(text(row.nome)).includes(word)))
    .slice(0, 10)
    .map(row => toMember(row, 'search'));
}

export async function findMember(id: string): Promise<SplitMember | null> {
  const { data, error } = await db().from('membros').select(COLUMNS).eq('id', id).not('numero_socio', 'is', null).maybeSingle();
  if (error) throw error;
  return data ? toMember(data as MemberRow, 'search') : null;
}
