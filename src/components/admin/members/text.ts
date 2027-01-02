import type { MemberRow } from '../../../lib/admin-members/model';
import { resolveCountryCode, resolveCountryMeta } from '../../../lib/country-utils';
import { dayLabel } from '../dashboard/format';

export type Line = { main: string; sub: string; tone?: 'bad' | 'good' };

/** Quem precisa de uma pessoa: o lembrete automático não chega lá ou o pagamento não passou. */
export const needsYou = (row: MemberRow) => row.kind === 'due' && !row.autopay && (!!row.failed || !row.email);
export const firstRenewal = (row: MemberRow) => row.paidYears.length <= 1;
export const joinedInDecember = (row: MemberRow, year: number) => !!row.joinedOn?.startsWith(`${year - 1}-12`);

/** A situação em duas linhas curtas. Na lista «Por pagar» já se sabe que a quota falta, e diz-se o resto. */
export function situation(row: MemberRow, year: number, dueList = false): Line {
  if (row.failed) return { main: `Pagamento falhou a ${dayLabel(row.failed.on)}`, sub: row.failed.method, tone: 'bad' };
  if (row.kind === 'due') {
    if (row.autopay) return { main: 'Renova sozinho', sub: 'Tem o cartão guardado' };
    if (!row.email) return { main: 'Não tem email', sub: 'Não recebe os lembretes', tone: 'bad' };
    if (row.lapsed) return { main: 'Perdeu o acesso', sub: `Falta a quota de ${year}` };
    if (!dueList) return { main: `Falta a quota de ${year}`, sub: firstRenewal(row) ? 'Primeira renovação' : `Já pagou ${row.paidYears.length} anos` };
    if (firstRenewal(row)) {
      return { main: 'Primeira renovação', sub: joinedInDecember(row, year) ? 'Entrou em dezembro' : row.joinedOn ? `Entrou em ${row.joinedOn.slice(0, 4)}` : `Falta a quota de ${year}` };
    }
    return { main: 'Renova a quota', sub: `Já pagou ${row.paidYears.length} anos` };
  }
  if (row.kind === 'ok') {
    const last = row.lastPaid;
    return { main: `Quota de ${year} paga`, sub: last ? [last.method, last.on && `a ${dayLabel(last.on)}`].filter(Boolean).join(', ') : '' };
  }
  if (row.kind === 'exempt') return { main: row.type === 'honorifico' ? 'Membro honorífico' : 'Membro fundador', sub: 'Não paga quota' };
  if (row.kind === 'left') return { main: 'Deixou de ser membro', sub: row.paidYears.length ? `Última quota de ${row.paidYears.at(-1)}` : 'Sem quotas registadas' };
  return { main: 'Nunca pagou', sub: row.joinedOn ? `Ficha de ${dayLabel(row.joinedOn)} ${row.joinedOn.slice(0, 4)}` : 'Só tem conta' };
}

export const initials = (name: string) => {
  const words = name.split(/\s+/).filter(Boolean);
  return ((words[0]?.[0] || '') + (words.length > 1 ? words.at(-1)![0] : '')).toUpperCase();
};
export const longDay = (iso: string) => new Intl.DateTimeFormat('pt-PT', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${iso.slice(0, 10)}T12:00:00Z`));
export const fullDay = (iso: string) => `${longDay(iso)} de ${iso.slice(0, 4)}`;

/**
 * O número como o WhatsApp o quer, com indicativo. Muitos foram escritos sem «+»:
 * o país da ficha diz qual é. Sem certeza não há botão, para não abrir a conversa de outra pessoa.
 */
export const whatsappLink = (phone: string | null, country: string | null) => {
  const text = phone?.trim().replace(/^00/, '+') || '';
  const digits = text.replace(/\D/g, '');
  if (text.startsWith('+')) return digits.length >= 9 ? `https://wa.me/${digits}` : null;
  const prefix = resolveCountryMeta(resolveCountryCode(country))?.phonePrefix?.replace(/\D/g, '');
  if (!prefix) return null;
  // No Brasil 55 também é um indicativo de zona: só com 12 algarismos é de certeza o do país.
  if (digits.startsWith(prefix) && digits.length >= (prefix === '55' ? 12 : prefix.length + 9)) return `https://wa.me/${digits}`;
  const local = digits.replace(/^0+/, '');
  return local.length >= 9 && local.length <= 11 ? `https://wa.me/${prefix}${local}` : null;
};
