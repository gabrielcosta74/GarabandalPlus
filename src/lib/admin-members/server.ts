import type { SupabaseClient } from '@supabase/supabase-js';
import { allRows } from '../admin-dashboard/query';
import { civilDay } from '../admin-dashboard/model';
import { resolveCountryCode } from '../country-utils';
import { sendQuotaReminderEmail } from '../email';
import { renderQuotaReminderEmail } from '../email-renderer';
import { inferLanguage } from '../marketing-core';
import { membershipUrl } from '../quota-reminder';
import { getNextMemberNumber } from '../membership-db';
import { isFeeExempt, normalizeQuotaStatus } from '../membership-status';
import { paidQuotas } from '../quota-view';
import { membersOnAutopay, quotaAutopayForAdmin, syncQuotaAutopay } from '../reduniq/quota-autopay';
import { missingTable } from '../reduniq/saved-card';
import {
  buildOverview, coverageEnd, isDonationNote, isManualMethod, memberKind, memberType, methodLabel, payableYears, realEmail,
  feeYearOn, type NoteSource, type ManualMethod, type MemberDetail, type MemberPayment, type MembersOverview, type MemberSource,
  type PaymentSource, type ReminderSource,
} from './model';

/** Um erro que a pessoa no admin percebe e pode resolver. */
export class MemberError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}

const LIST_COLUMNS = 'id, nome, email, telefone, country, city, address, postal_code, numero_socio, estado_quota, proxima_quota, tipo_subscricao, is_membro, data_adesao';
const QUOTA_EMAILS: Record<string, string> = {
  quota_reminder_30d: 'Lembrete da quota enviado',
  quota_reminder_7d: 'Segundo lembrete da quota enviado',
  quota_reminder_1d: 'Último aviso da quota enviado',
  quota_reminder_manual: 'Lembrete enviado por ti',
  membership_revoked: 'Aviso de que a adesão terminou',
  membership_paid: 'Email de boas-vindas enviado',
  membership_renewal: 'Recibo da renovação enviado',
};
const ACTIONS: Record<string, string> = {
  REGISTER_QUOTA: 'Quota registada no admin',
  UPDATE_MEMBER: 'Dados alterados no admin',
  END_MEMBERSHIP: 'Adesão terminada',
  RESTORE_MEMBERSHIP: 'Adesão reposta',
  RESEND_MEMBER_RECEIPT: 'Recibo reenviado',
  RESEND_MEMBER_DIPLOMA: 'Diploma enviado',
};

/** A tabela das notas pode ainda não existir: sem ela o resto da página funciona na mesma. */
async function readNotes(db: SupabaseClient, since: string): Promise<NoteSource[]> {
  const { data, error } = await db.from('member_notes').select('member_id, body, created_at')
    .gte('created_at', since).order('created_at', { ascending: false }).limit(1000);
  if (error && !missingTable(error)) throw error;
  return data || [];
}

export async function loadOverview(db: SupabaseClient): Promise<MembersOverview> {
  const today = civilDay(new Date());
  const year = feeYearOn(today);
  const [members, payments, reminders, autopay, notes] = await Promise.all([
    allRows<MemberSource>((from, to) => db.from('membros').select(LIST_COLUMNS).order('id').range(from, to)),
    allRows<PaymentSource>((from, to) => db.from('pagamentos_quotas')
      .select('id, user_id, valor, metodo_pagamento, estado, data_pagamento, notes, quota_year, created_at').order('id').range(from, to)),
    allRows<ReminderSource>((from, to) => db.from('email_notifications').select('user_id, type, sent_at, reference')
      .in('type', ['quota_reminder_30d', 'quota_reminder_7d', 'quota_reminder_1d', 'quota_reminder_manual', 'membership_revoked'])
      .gte('created_at', `${year - 1}-12-01`).order('id').range(from, to)),
    membersOnAutopay(db),
    readNotes(db, `${year - 1}-12-01`),
  ]);
  return buildOverview({ members, payments, reminders, notes, autopay, today, payUrl: { pt: membershipUrl('pt'), en: membershipUrl('en') } });
}

async function readMember(db: SupabaseClient, id: string) {
  const { data, error } = await db.from('membros').select('*').eq('id', id).maybeSingle();
  if (error) throw error;
  if (!data) throw new MemberError('Este membro já não existe.', 404);
  return data as MemberSource & { nif: string | null; diploma_enviado_at: string | null };
}

async function hasAccount(db: SupabaseClient, id: string) {
  const { data, error } = await db.auth.admin.getUserById(id);
  if (error && error.status !== 404) throw error;
  return Boolean(data?.user);
}

export async function loadDetail(db: SupabaseClient, id: string): Promise<MemberDetail> {
  const member = await readMember(db, id);
  const today = civilDay(new Date());
  const [fees, emails, logs, trips, gifts, seen, account, autopay, notes] = await Promise.all([
    db.from('pagamentos_quotas').select('id, valor, metodo_pagamento, estado, data_pagamento, notes, quota_year, created_at').eq('user_id', id),
    db.from('email_notifications').select('type, sent_at').eq('user_id', id).in('type', Object.keys(QUOTA_EMAILS))
      .not('sent_at', 'is', null).order('sent_at', { ascending: false }).limit(20),
    db.from('admin_audit_logs').select('action, details, created_at').eq('details->>member_id', id)
      .in('action', Object.keys(ACTIONS)).order('created_at', { ascending: false }).limit(20),
    db.from('bookings').select('status, pilgrimage:pilgrimages(title)').eq('user_id', id),
    db.from('donations').select('amount_cents').eq('user_id', id).eq('status', 'succeeded'),
    db.from('admin_member_engagement').select('last_sign_in_at, last_activity_at').eq('user_id', id).maybeSingle(),
    hasAccount(db, id),
    quotaAutopayForAdmin(db, id),
    db.from('member_notes').select('id, body, author_email, created_at').eq('member_id', id).order('created_at', { ascending: false }).limit(50),
  ]);
  const problem = [fees, emails, logs, trips, gifts, seen].find((result) => result.error)?.error;
  if (problem) throw problem;
  if (notes.error && !missingTable(notes.error)) throw notes.error;

  const rows = (fees.data || []) as PaymentSource[];
  const paidRows = rows.filter((row) => normalizeQuotaStatus(row.estado) === 'pago');
  const years = new Map(paidQuotas(rows.filter((row) => !isDonationNote(row.notes))).map((fee) => [fee.id, fee]));
  const documents = paidRows.length
    ? await db.from('factpt_documents').select('source_id, status, factpt_number, permanent_url, pdf_url')
      .eq('environment', 'production').eq('source_table', 'pagamentos_quotas').in('source_id', paidRows.map((row) => row.id))
    : { data: [], error: null };
  if (documents.error) throw documents.error;
  const invoices = new Map((documents.data || []).map((row) => [row.source_id as string, row]));
  const payments = paidRows.map((row): MemberPayment => {
    const fee = years.get(row.id);
    const invoice = invoices.get(row.id);
    return {
      id: row.id,
      year: fee?.year ?? null,
      amount: Number(row.valor) || 0,
      on: fee ? fee.paidOn?.toISOString().slice(0, 10) ?? null : row.data_pagamento,
      method: methodLabel(row.metodo_pagamento),
      donation: isDonationNote(row.notes),
      invoice: invoice ? {
        number: invoice.factpt_number,
        url: invoice.permanent_url || invoice.pdf_url || null,
        state: invoice.factpt_number ? 'issued' : ['failed', 'needs_data', 'awaiting_approval'].includes(invoice.status) ? 'problem' : 'waiting',
      } : null,
    };
  }).sort((a, b) => (b.year ?? 0) - (a.year ?? 0) || String(b.on || '').localeCompare(String(a.on || '')));

  const kind = memberKind(member, feeYearOn(today));
  return {
    member: {
      id, nome: member.nome || '', email: realEmail(member.email), telefone: member.telefone || '', address: member.address || '',
      postal_code: member.postal_code || '', city: member.city || '', country: resolveCountryCode(member.country) || '',
      nif: member.nif || '', numero_socio: member.numero_socio ? String(member.numero_socio) : '', tipo: memberType(member.tipo_subscricao),
      data_adesao: member.data_adesao?.slice(0, 10) || '', proxima_quota: member.proxima_quota?.slice(0, 10) || '',
    },
    hasAccount: account,
    diplomaSentAt: member.diploma_enviado_at,
    payments,
    history: [
      ...(emails.data || []).map((row) => ({ on: row.sent_at as string, text: QUOTA_EMAILS[row.type] })),
      ...(logs.data || []).map((row) => {
        const reason = (row.details as { reason?: string } | null)?.reason;
        return { on: row.created_at as string, text: `${ACTIONS[row.action]}${reason ? `: ${reason}` : ''}` };
      }),
    ].sort((a, b) => b.on.localeCompare(a.on)),
    notes: notes.error ? null : (notes.data || []).map((row) => ({ id: row.id, on: row.created_at, text: row.body, author: row.author_email })),
    pilgrimages: (trips.data || []).filter((row) => !/cancel/i.test(row.status || ''))
      .map((row) => (row.pilgrimage as unknown as { title?: string } | null)?.title || 'Peregrinação'),
    donations: {
      count: (gifts.data || []).length + payments.filter((row) => row.donation).length,
      total: (gifts.data || []).reduce((sum, row) => sum + Number(row.amount_cents) / 100, 0)
        + payments.filter((row) => row.donation).reduce((sum, row) => sum + row.amount, 0),
    },
    lastSeen: [seen.data?.last_sign_in_at, seen.data?.last_activity_at].filter(Boolean).sort().at(-1) ?? null,
    autopay: autopay && {
      status: autopay.status, chargeOn: autopay.chargeOn,
      card: autopay.card ? [autopay.card.brand, autopay.card.suffix && `final ${autopay.card.suffix}`].filter(Boolean).join(' ') : null,
    },
    canRestore: kind === 'left' && stillCovered(member, today),
    canDelete: kind === 'account' && !paidRows.length,
  };
}

const stillCovered = (member: MemberSource, today: string) =>
  isFeeExempt(member.tipo_subscricao) || (!!member.proxima_quota && member.proxima_quota.slice(0, 10) >= today);

const isDay = (value: unknown): value is string =>
  typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value))
  && new Date(value).toISOString().slice(0, 10) === value;

export type QuotaInput = { year: unknown; paidOn: unknown; amount: unknown; method: unknown; note?: unknown };
export type QuotaResult = {
  paymentId: string; year: number; paidUntil: string; isNew: boolean; number: number | null;
  amount: number; method: ManualMethod; paidOn: string;
};

/**
 * Regista uma quota paga fora do site.
 * A data de validade do membro muda só se ainda for a que se leu: dois cliques, ou um
 * pagamento do site a chegar ao mesmo tempo, nunca ficam os dois a contar.
 */
export async function registerQuota(db: SupabaseClient, id: string, input: QuotaInput): Promise<QuotaResult> {
  const today = civilDay(new Date());
  const amount = Math.round(Number(input.amount) * 100) / 100;
  if (!Number.isFinite(amount) || amount <= 0 || amount > 1000) throw new MemberError('Escreve um valor válido.');
  if (!isDay(input.paidOn) || input.paidOn > today) throw new MemberError('Escolhe o dia em que o dinheiro chegou.');
  if (!isManualMethod(input.method)) throw new MemberError('Escolhe como a pessoa pagou.');
  const paidOn = input.paidOn;
  const year = Number(input.year);

  const member = await readMember(db, id);
  if (isFeeExempt(member.tipo_subscricao)) throw new MemberError('Este membro não paga quota.', 409);
  const until = member.proxima_quota?.slice(0, 10) || null;
  if (!payableYears(paidOn, until).includes(year)) {
    throw new MemberError(until && until >= coverageEnd(year)
      ? `A quota de ${year} já está paga.`
      : `Um pagamento desse dia não pode ser da quota de ${year}.`, 409);
  }

  const paidUntil = coverageEnd(year);
  const isNew = !member.numero_socio;
  let number = member.numero_socio ? Number(member.numero_socio) : null;
  for (let attempt = 0; ; attempt += 1) {
    if (isNew) number = await getNextMemberNumber(db);
    let claim = db.from('membros').update({
      estado_quota: 'pago', is_membro: true, proxima_quota: paidUntil,
      ...(isNew ? { numero_socio: number, data_adesao: paidOn } : {}),
    }).eq('id', id);
    claim = member.proxima_quota ? claim.eq('proxima_quota', member.proxima_quota) : claim.is('proxima_quota', null);
    const { data, error } = await claim.select('id');
    // Outra pessoa ficou com este número no mesmo instante: pedir o seguinte.
    if (error?.code === '23505' && isNew && attempt < 3) continue;
    if (error) throw error;
    if (!data?.length) throw new MemberError('A quota deste membro acabou de mudar. Vê a ficha antes de registar outra vez.', 409);
    break;
  }

  const note = String(input.note ?? '').trim().slice(0, 300);
  const { data: payment, error } = await db.from('pagamentos_quotas').insert({
    user_id: id, valor: amount, metodo_pagamento: input.method, estado: 'pago', data_pagamento: paidOn, quota_year: year,
    external_reference: `manual-${Date.now()}`, notes: `[TYPE:QUOTA]${note ? ` ${note}` : ''}`,
  }).select('id').single();
  if (error || !payment) {
    // Sem pagamento registado, o membro volta a ficar como estava.
    const { error: undo } = await db.from('membros').update({
      estado_quota: member.estado_quota, is_membro: member.is_membro, proxima_quota: member.proxima_quota,
      numero_socio: member.numero_socio, data_adesao: member.data_adesao,
    }).eq('id', id).eq('proxima_quota', paidUntil);
    if (undo) console.error('[admin/members] quota undo failed', id, undo.message);
    throw error ?? new Error('Pagamento não registado.');
  }
  // Já pagou: o cartão guardado não pode ser cobrado pela mesma quota.
  await syncQuotaAutopay(db, id);
  return { paymentId: payment.id, year, paidUntil, isNew, number, amount, method: input.method, paidOn };
}

const TEXT_FIELDS = ['nome', 'telefone', 'address', 'postal_code', 'city', 'nif'] as const;

/** Guarda só o que mudou. O estado da quota muda com pagamentos, nunca escrito à mão. */
export async function updateMember(db: SupabaseClient, id: string, body: Record<string, unknown>) {
  const member = await readMember(db, id);
  const today = civilDay(new Date());
  const updates: Record<string, unknown> = {};
  for (const field of TEXT_FIELDS) {
    const value = body[field];
    if (typeof value === 'string') updates[field] = value.trim().slice(0, 300) || (field === 'nif' ? null : '');
  }
  if ('nome' in updates && !updates.nome) throw new MemberError('O nome não pode ficar vazio.');
  if (typeof body.country === 'string' && body.country) {
    const code = resolveCountryCode(body.country);
    if (!code) throw new MemberError('Escolhe um país da lista.');
    updates.country = code;
  }
  if (typeof body.email === 'string' && body.email.trim().toLowerCase() !== (realEmail(member.email) || '').toLowerCase()) {
    const email = body.email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new MemberError('Escreve um email válido.');
    if (await hasAccount(db, id)) throw new MemberError('Esta pessoa entra no site com este email. Só ela o pode mudar, no perfil.', 409);
    updates.email = email;
  }
  if (body.tipo !== undefined && body.tipo !== memberType(member.tipo_subscricao)) {
    if (!['regular', 'fundador', 'honorifico'].includes(String(body.tipo))) throw new MemberError('Tipo de membro inválido.');
    updates.tipo_subscricao = body.tipo;
  }
  if (typeof body.numero_socio === 'string' && body.numero_socio !== String(member.numero_socio ?? '')) {
    if (!/^[1-9]\d{0,5}$/.test(body.numero_socio)) throw new MemberError('O número de membro tem de ser um número.');
    updates.numero_socio = body.numero_socio;
  }
  for (const field of ['data_adesao', 'proxima_quota'] as const) {
    const value = body[field];
    if (typeof value !== 'string' || value === (member[field]?.slice(0, 10) || '')) continue;
    if (!isDay(value)) throw new MemberError('Há uma data por preencher.');
    updates[field] = value;
  }
  // Corrigir a data de quem venceu por engano devolve-lhe o acesso.
  if (updates.proxima_quota && String(updates.proxima_quota) >= today && normalizeQuotaStatus(member.estado_quota) === 'expirado') {
    updates.estado_quota = 'pago';
    updates.is_membro = true;
  }
  if (!Object.keys(updates).length) return updates;
  const { error } = await db.from('membros').update(updates).eq('id', id);
  if (error?.code === '23505') {
    const text = `${error.message} ${error.details || ''}`;
    throw new MemberError(text.includes('email') ? 'Já existe outra ficha com este email.'
      : text.includes('nif') ? 'Já existe outra ficha com este NIF.' : 'Já existe outro membro com este número.', 409);
  }
  if (error) throw error;
  if (updates.proxima_quota || updates.tipo_subscricao) await syncQuotaAutopay(db, id);
  return updates;
}

export async function endMembership(db: SupabaseClient, id: string) {
  await readMember(db, id);
  const { error } = await db.from('membros').update({ is_membro: false, estado_quota: 'revogado' }).eq('id', id);
  if (error) throw error;
  await syncQuotaAutopay(db, id);
}

/** Desfaz uma saída. Se a quota já não cobre hoje, só volta com um pagamento. */
export async function restoreMembership(db: SupabaseClient, id: string) {
  const member = await readMember(db, id);
  if (normalizeQuotaStatus(member.estado_quota) !== 'revogado') throw new MemberError('Esta adesão não está terminada.', 409);
  if (!member.numero_socio || !stillCovered(member, civilDay(new Date()))) {
    throw new MemberError('A última quota já não está válida. Regista o pagamento para a pessoa voltar.', 409);
  }
  const { error } = await db.from('membros').update({ is_membro: true, estado_quota: 'pago' }).eq('id', id);
  if (error) throw error;
}

/** Só fichas que nunca foram membros nem pagaram: o resto é histórico e fica sempre. */
export async function deleteProfile(db: SupabaseClient, id: string) {
  const member = await readMember(db, id);
  const { count, error } = await db.from('pagamentos_quotas').select('id', { count: 'exact', head: true }).eq('user_id', id).eq('estado', 'pago');
  if (error) throw error;
  if (count || member.numero_socio || member.is_membro) {
    throw new MemberError('Esta pessoa já foi membro. Termina a adesão: o histórico fica guardado.', 409);
  }
  const { error: failed } = await db.from('membros').delete().eq('id', id);
  if (failed) throw failed;
}

export async function addNote(db: SupabaseClient, id: string, text: unknown, author: string) {
  const body = String(text ?? '').trim().slice(0, 1000);
  if (!body) throw new MemberError('Escreve a nota primeiro.');
  await readMember(db, id);
  const { error } = await db.from('member_notes').insert({ member_id: id, body, author_email: author });
  if (error) throw error;
}

export async function removeNote(db: SupabaseClient, id: string, noteId: unknown) {
  const { error } = await db.from('member_notes').delete().eq('id', String(noteId ?? '')).eq('member_id', id);
  if (error) throw error;
}

/** O mesmo email dos lembretes automáticos, na língua da pessoa. */
function reminderEmail(member: MemberSource, email: string, today: string) {
  const until = member.proxima_quota?.slice(0, 10) || null;
  const days = until ? Math.round((Date.parse(until) - Date.parse(today)) / 86_400_000) : null;
  const locale = inferLanguage(member.country) === 'en' ? 'en' as const : 'pt' as const;
  return {
    toEmail: email, memberName: member.nome, memberNumber: Number(member.numero_socio) || null, nextQuotaDate: until,
    membershipUrl: membershipUrl(locale), locale,
    ...(days === null ? {} : days < 0 ? { daysOverdue: -days } : { daysUntilDue: days }),
  };
}

export async function previewReminder(db: SupabaseClient, id: string) {
  const member = await readMember(db, id);
  return renderQuotaReminderEmail(reminderEmail(member, realEmail(member.email) || '', civilDay(new Date())));
}

export type ReminderResult = { id: string; result: 'sent' | 'already' | 'not_due' | 'failed' };

/**
 * Envia o lembrete a quem ainda falta pagar, um de cada vez.
 * O registo é criado antes de enviar: no mesmo dia, ninguém recebe duas vezes.
 */
export async function sendReminders(db: SupabaseClient, ids: string[]): Promise<ReminderResult[]> {
  const today = civilDay(new Date());
  const year = feeYearOn(today);
  const [{ data, error }, autopay] = await Promise.all([db.from('membros').select(LIST_COLUMNS).in('id', ids), membersOnAutopay(db)]);
  if (error) throw error;
  const found = new Map(((data || []) as MemberSource[]).map((member) => [member.id, member]));
  const results: ReminderResult[] = [];
  for (const id of new Set(ids)) {
    const member = found.get(id);
    const email = realEmail(member?.email);
    if (!member || !email || autopay.has(id) || memberKind(member, year) !== 'due') {
      results.push({ id, result: 'not_due' });
      continue;
    }
    const record = { type: 'quota_reminder_manual', reference: `${id}:quota_reminder_manual:${year}-01-31:${today}`, email, sent_at: null };
    const claim = (user_id: string | null) => db.from('email_notifications').insert({ ...record, user_id }).select('id').single();
    let claimed = await claim(id);
    // Membros antigos não têm conta no site, e o registo só aceita contas.
    if (claimed.error?.code === '23503') claimed = await claim(null);
    if (claimed.error) {
      if (claimed.error.code !== '23505') console.error('[admin/members] reminder claim', id, claimed.error.message);
      results.push({ id, result: claimed.error.code === '23505' ? 'already' : 'failed' });
      continue;
    }
    const sent = await sendQuotaReminderEmail(reminderEmail(member, email, today)).catch(() => false);
    const saved = sent
      ? await db.from('email_notifications').update({ sent_at: new Date().toISOString() }).eq('id', claimed.data!.id)
      : await db.from('email_notifications').delete().eq('id', claimed.data!.id);
    if (saved.error) console.error('[admin/members] reminder record', id, saved.error.message);
    results.push({ id, result: sent ? 'sent' : 'failed' });
  }
  return results;
}
