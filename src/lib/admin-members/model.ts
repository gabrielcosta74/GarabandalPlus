import { resolveCountryCode } from '../country-utils';
import { feeYears } from '../ledger/split';
import { isFeeExempt, isHonoraryType, normalizeQuotaStatus } from '../membership-status';
import { resolvePaymentMethod } from '../payment-method';
import { paidQuotas, type QuotaPayment } from '../quota-view';

export const INTERNAL_EMAIL_SUFFIX = '@sem-email.local';
export const realEmail = (email?: string | null) => {
  const clean = email?.trim() || '';
  return clean && !clean.endsWith(INTERNAL_EMAIL_SUFFIX) ? clean : null;
};

/** O que o admin pode escolher quando a pessoa pagou fora do site. */
export const MANUAL_METHODS = [
  ['bank_transfer', 'Transferência'],
  ['mbway', 'MB WAY'],
  ['cash', 'Dinheiro'],
  ['pix', 'PIX'],
  ['multibanco', 'Multibanco'],
] as const;
export type ManualMethod = (typeof MANUAL_METHODS)[number][0];
export const isManualMethod = (value: unknown): value is ManualMethod =>
  MANUAL_METHODS.some(([key]) => key === value);

export const methodLabel = (method?: string | null) =>
  /^(cash|dinheiro|numer[aá]rio)$/i.test((method || '').trim()) ? 'Dinheiro' : resolvePaymentMethod({ method }).label;

export const isDonationNote = (notes?: string | null) => /\[(TYPE:DONATION|DOAÇÃO|DOACAO)\]/i.test(notes || '');

/**
 * due: falta a quota do ano · ok: paga · exempt: não paga quota
 * left: já não é membro · account: tem ficha mas nunca foi membro
 */
export type MemberKind = 'due' | 'ok' | 'exempt' | 'left' | 'account';
export type MemberType = 'regular' | 'fundador' | 'honorifico';

export type MemberSource = {
  id: string;
  nome: string | null;
  email: string | null;
  telefone: string | null;
  country: string | null;
  city: string | null;
  address: string | null;
  postal_code: string | null;
  numero_socio: string | number | null;
  estado_quota: string | null;
  proxima_quota: string | null;
  tipo_subscricao: string | null;
  is_membro: boolean | null;
  data_adesao: string | null;
};
export type PaymentSource = QuotaPayment & { user_id: string | null; created_at?: string | null };
export type NoteSource = { member_id: string; body: string; created_at: string };
export type ReminderSource = { user_id: string | null; type: string; sent_at: string | null; reference: string | null };

export type MemberRow = {
  id: string;
  name: string;
  number: number | null;
  email: string | null;
  phone: string | null;
  country: string | null;
  kind: MemberKind;
  type: MemberType;
  joinedOn: string | null;
  /** Último dia coberto pela quota. */
  paidUntil: string | null;
  paidYears: number[];
  lastPaid: { year: number | null; on: string | null; method: string } | null;
  /** Tentou pagar a quota deste ano no site e não conseguiu. */
  failed: { on: string; method: string } | null;
  lastReminder: string | null;
  lastNote: { on: string; text: string } | null;
  autopay: boolean;
  /** Já perdeu o acesso por não ter pago a quota deste ano. */
  lapsed: boolean;
  needsBilling: boolean;
};

export type CampaignStep = { on: string; kind: 'first' | 'second' | 'last' | 'end'; sent: number | null };
export type MembersOverview = {
  /** O ano da quota que se está a receber. */
  year: number;
  deadline: string;
  steps: CampaignStep[];
  /** De dezembro a meados de fevereiro, enquanto os avisos saem. */
  inSeason: boolean;
  /** Onde se paga a quota: vai nas mensagens de WhatsApp. */
  payUrl: { pt: string; en: string };
  rows: MemberRow[];
};

const day = (value?: string | null) => value?.slice(0, 10) || null;
const shift = (iso: string, days: number) => new Date(Date.parse(iso) + days * 86_400_000).toISOString().slice(0, 10);
const paidStates = (payment: QuotaPayment) => normalizeQuotaStatus(payment.estado) === 'pago';

/** A quota que se recebe hoje: em dezembro já se paga a do ano seguinte. */
export const feeYearOn = (today: string) => Number(today.slice(0, 4)) + (today.slice(5, 7) === '12' ? 1 : 0);

/** As quotas que um pagamento desse dia ainda pode cobrir. Só em dezembro há escolha. */
export function payableYears(paidOn: string, paidUntil: string | null): number[] {
  const { years } = feeYears(paidOn, day(paidUntil));
  return paidOn.slice(5, 7) === '12' ? years : years.filter((year) => year === Number(paidOn.slice(0, 4)));
}
export const coverageEnd = (year: number) => `${year + 1}-01-31`;

export const memberType = (type?: string | null): MemberType =>
  isHonoraryType(type) ? 'honorifico' : isFeeExempt(type) ? 'fundador' : 'regular';

/** «BR», «Brasil» e «Brazil» são o mesmo país. */
export function countryName(country?: string | null): string | null {
  const text = country?.trim();
  if (!text) return null;
  const code = resolveCountryCode(text);
  if (!code) return text;
  try {
    return new Intl.DisplayNames('pt-PT', { type: 'region' }).of(code) || text;
  } catch {
    return text;
  }
}

export function memberKind(member: MemberSource, year: number): MemberKind {
  const status = normalizeQuotaStatus(member.estado_quota);
  const until = day(member.proxima_quota);
  if (status === 'revogado') return 'left';
  if (isFeeExempt(member.tipo_subscricao) && member.is_membro) return 'exempt';
  if (status === 'pago' && member.is_membro) return until && until >= coverageEnd(year) ? 'ok' : 'due';
  if (status === 'expirado') return until && until >= coverageEnd(year - 1) ? 'due' : 'left';
  return member.is_membro || member.numero_socio ? 'left' : 'account';
}

export function buildOverview({ members, payments, reminders, notes = [], autopay, today, payUrl = { pt: '', en: '' } }: {
  members: MemberSource[];
  payments: PaymentSource[];
  reminders: ReminderSource[];
  notes?: NoteSource[];
  autopay: Set<string>;
  today: string;
  payUrl?: MembersOverview['payUrl'];
}): MembersOverview {
  const year = feeYearOn(today);
  const deadline = `${year}-01-31`;
  const opens = `${year - 1}-12-01`;
  const paymentsOf = new Map<string, PaymentSource[]>();
  for (const payment of payments) {
    if (!payment.user_id || isDonationNote(payment.notes)) continue;
    paymentsOf.set(payment.user_id, [...(paymentsOf.get(payment.user_id) || []), payment]);
  }
  const lastReminder = new Map<string, string>();
  const sentByType = new Map<string, number>();
  for (const item of reminders) {
    // A referência começa sempre pelo membro: quem não tem conta no site não tem `user_id`.
    const [id, , due] = item.reference?.split(':') ?? [];
    if (!item.sent_at || due !== deadline) continue;
    sentByType.set(item.type, (sentByType.get(item.type) || 0) + 1);
    if (item.sent_at > (lastReminder.get(id) || '')) lastReminder.set(id, item.sent_at);
  }
  const lastNote = new Map<string, MemberRow['lastNote']>();
  for (const note of notes) {
    if (note.created_at > (lastNote.get(note.member_id)?.on || '')) lastNote.set(note.member_id, { on: note.created_at, text: note.body });
  }

  const rows = members.map((member): MemberRow => {
    const own = paymentsOf.get(member.id) || [];
    const paid = paidQuotas(own);
    const kind = memberKind(member, year);
    const attempt = kind === 'due' || kind === 'account'
      ? own.filter((payment) => payment.estado === 'failed' && (payment.data_pagamento || '') >= opens)
        .sort((a, b) => String(b.created_at || b.data_pagamento).localeCompare(String(a.created_at || a.data_pagamento)))[0]
      : undefined;
    const paidSince = attempt && own.some((payment) => paidStates(payment)
      && String(payment.created_at || payment.data_pagamento) > String(attempt.created_at || attempt.data_pagamento));
    const number = Number(member.numero_socio);
    return {
      id: member.id,
      name: member.nome?.trim() || 'Sem nome',
      number: member.numero_socio && Number.isFinite(number) ? number : null,
      email: realEmail(member.email),
      phone: member.telefone?.trim() || null,
      country: countryName(member.country),
      kind,
      type: memberType(member.tipo_subscricao),
      joinedOn: day(member.data_adesao),
      paidUntil: day(member.proxima_quota),
      paidYears: [...new Set(paid.flatMap((fee) => fee.year ?? []))].sort(),
      lastPaid: paid[0]
        ? { year: paid[0].year, on: paid[0].paidOn?.toISOString().slice(0, 10) ?? null, method: methodLabel(paid[0].method) }
        : null,
      failed: attempt && !paidSince ? { on: day(attempt.data_pagamento)!, method: methodLabel(attempt.metodo_pagamento) } : null,
      lastReminder: lastReminder.get(member.id) ?? null,
      lastNote: lastNote.get(member.id) ?? null,
      autopay: autopay.has(member.id),
      lapsed: kind === 'due' && !member.is_membro,
      needsBilling: !member.address?.trim() || !member.postal_code?.trim() || !member.city?.trim() || !countryName(member.country),
    };
  });
  rows.sort((a, b) => (a.number ?? Infinity) - (b.number ?? Infinity) || a.name.localeCompare(b.name, 'pt'));

  // As mesmas datas da tarefa diária `membership-rules`.
  const step = (kind: CampaignStep['kind'], on: string, type: string): CampaignStep =>
    ({ kind, on, sent: on <= today ? sentByType.get(type) || 0 : null });
  return {
    year,
    deadline,
    steps: [
      step('first', shift(deadline, -30), 'quota_reminder_30d'),
      step('second', shift(deadline, -7), 'quota_reminder_7d'),
      step('last', shift(deadline, -1), 'quota_reminder_1d'),
      step('end', shift(deadline, 1), 'membership_revoked'),
    ],
    inSeason: today >= opens && today <= shift(deadline, 15),
    payUrl,
    rows,
  };
}

/** Quantos dias têm de passar para se voltar a escrever a alguém sem avisar primeiro. */
export const REMINDER_GAP_DAYS = 3;
export const REMINDER_BATCH = 20;
/** Quem pode receber um lembrete agora, e porque é que os outros não. */
export function reminderTargets(rows: MemberRow[], now = Date.now()) {
  const out = { ready: [] as MemberRow[], recent: [] as MemberRow[], noEmail: [] as MemberRow[], autopay: [] as MemberRow[], notDue: [] as MemberRow[] };
  for (const row of rows) {
    const list = row.kind !== 'due' ? out.notDue : row.autopay ? out.autopay : !row.email ? out.noEmail
      : row.lastReminder && now - Date.parse(row.lastReminder) < REMINDER_GAP_DAYS * 86_400_000 ? out.recent : out.ready;
    list.push(row);
  }
  return out;
}

const fold = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
const digits = (text?: string | null) => (text || '').replace(/\D/g, '');

/** Procura por nome, email, telefone ou número, sem ligar a acentos nem à ordem das palavras. */
export function searchMembers(rows: MemberRow[], query: string): MemberRow[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return rows;
  const number = /^#?\d{1,4}$/.test(words[0]) && words.length === 1 ? Number(words[0].replace('#', '')) : null;
  if (number !== null) return rows.filter((row) => row.number === number);
  const phone = /^[+\d\s().-]{5,}$/.test(query.trim()) ? digits(query) : '';
  return rows.filter((row) => {
    if (phone) return digits(row.phone).includes(phone);
    const text = fold(`${row.name} ${row.email || ''}`);
    return words.every((word) => text.includes(word));
  });
}

/** Fichas que parecem ser da mesma pessoa, para não criar duas. */
export function likelySame(rows: MemberRow[], person: { name: string; email: string; phone: string }): MemberRow[] {
  const name = fold(person.name).replace(/\s+/g, ' ');
  const email = fold(person.email);
  const phone = digits(person.phone).slice(-9);
  return rows.filter((row) =>
    (!!email && fold(row.email || '') === email)
    || (phone.length === 9 && digits(row.phone).endsWith(phone))
    || (name.includes(' ') && fold(row.name).replace(/\s+/g, ' ') === name));
}

export type MemberPayment = {
  id: string;
  year: number | null;
  amount: number;
  on: string | null;
  method: string;
  donation: boolean;
  invoice: { number: string | null; url: string | null; state: 'issued' | 'waiting' | 'problem' } | null;
};
export type MemberDetail = {
  member: {
    id: string; nome: string; email: string | null; telefone: string; address: string; postal_code: string;
    city: string; country: string; nif: string; numero_socio: string; tipo: MemberType;
    data_adesao: string; proxima_quota: string;
  };
  /** Tem conta no site: o email muda-se na conta, não aqui. */
  hasAccount: boolean;
  diplomaSentAt: string | null;
  payments: MemberPayment[];
  history: { on: string; text: string }[];
  /** Nulo enquanto a tabela das notas não existir. */
  notes: { id: string; on: string; text: string; author: string }[] | null;
  pilgrimages: string[];
  donations: { count: number; total: number };
  lastSeen: string | null;
  autopay: { status: 'active' | 'stopping' | 'stopped'; chargeOn: string | null; card: string | null } | null;
  /** Pode voltar sem pagar: a última quota ainda cobre o dia de hoje. */
  canRestore: boolean;
  canDelete: boolean;
};
