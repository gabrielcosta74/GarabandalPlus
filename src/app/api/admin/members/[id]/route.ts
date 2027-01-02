import { NextResponse } from 'next/server';
import { verifyAdmin } from '../../../../../lib/admin-auth';
import { logAdminAction } from '../../../../../lib/admin-logger';
import { isDonationNote, realEmail } from '../../../../../lib/admin-members/model';
import {
  addNote, deleteProfile, endMembership, loadDetail, MemberError, registerQuota, removeNote, restoreMembership, updateMember, type QuotaResult,
} from '../../../../../lib/admin-members/server';
import { sendMemberDiplomaEmail, sendMemberReceiptEmail } from '../../../../../lib/email';
import { generateMemberDiplomaPdf } from '../../../../../lib/member-diploma';
import { supabaseServer } from '../../../../../lib/supabase';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Context = { params: Promise<{ id: string }> };
type Db = NonNullable<typeof supabaseServer>;

async function asAdmin(req: Request, context: Context, run: (db: Db, id: string, admin: string) => Promise<object>) {
  const { authorized, user, error } = await verifyAdmin(req);
  if (!authorized || !user) return NextResponse.json({ error: error || 'Unauthorized' }, { status: 401 });
  if (!supabaseServer) return NextResponse.json({ error: 'Serviço indisponível.' }, { status: 503 });
  const { id } = await context.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: 'Este membro não existe.' }, { status: 404 });
  try {
    return NextResponse.json(await run(supabaseServer, id, user.email), { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (problem) {
    if (problem instanceof MemberError) return NextResponse.json({ error: problem.message }, { status: problem.status });
    console.error('[admin/members]', req.method, id, problem);
    return NextResponse.json({ error: 'Não foi possível concluir. Tenta outra vez.' }, { status: 500 });
  }
}

async function diploma(name: string, number: number, locale: 'pt' | 'en' = 'pt') {
  const pdf = await generateMemberDiplomaPdf({ memberName: name, memberNumber: number, issuedAt: new Date().toISOString(), locale });
  return [{ filename: `diploma-membro-${number}.pdf`, content: Buffer.from(pdf), contentType: 'application/pdf' }];
}

const readForEmail = async (db: Db, id: string) => {
  const { data, error } = await db.from('membros').select('nome, email, numero_socio, proxima_quota').eq('id', id).single();
  if (error) throw error;
  return { ...data, email: realEmail(data.email), nome: data.nome || 'Membro', number: Number(data.numero_socio) || null };
};

/** O recibo sai depois de a quota estar registada: se falhar, diz-se, mas nada se perde. */
async function sendReceipt(db: Db, id: string, quota: QuotaResult): Promise<boolean> {
  try {
    const member = await readForEmail(db, id);
    if (!member.email) return false;
    const withDiploma = quota.isNew && !!member.number;
    const sent = await sendMemberReceiptEmail({
      toEmail: member.email, memberName: member.nome, memberNumber: member.number, amount: quota.amount, currency: 'EUR',
      paymentMethod: quota.method, paymentReference: quota.paymentId, nextQuotaDate: quota.paidUntil, paidAt: quota.paidOn,
      kind: quota.isNew ? 'new' : 'renewal', hasDiploma: withDiploma,
      ...(withDiploma ? { attachments: await diploma(member.nome, member.number!) } : {}),
    });
    if (sent && withDiploma) await db.from('membros').update({ diploma_enviado_at: new Date().toISOString() }).eq('id', id);
    return Boolean(sent);
  } catch (problem) {
    console.error('[admin/members] receipt', id, problem);
    return false;
  }
}

export const GET = (req: Request, context: Context) => asAdmin(req, context, (db, id) => loadDetail(db, id));

export const PATCH = (req: Request, context: Context) => asAdmin(req, context, async (db, id, admin) => {
  const updates = await updateMember(db, id, await req.json());
  if (Object.keys(updates).length) await logAdminAction(admin, 'UPDATE_MEMBER', { member_id: id, updates }, id);
  return { ok: true };
});

export const POST = (req: Request, context: Context) => asAdmin(req, context, async (db, id, admin) => {
  const body = await req.json();
  switch (body.action) {
    case 'register_quota': {
      const quota = await registerQuota(db, id, body);
      await logAdminAction(admin, 'REGISTER_QUOTA', { member_id: id, ...quota }, id);
      const receipt = body.sendReceipt === false ? null : await sendReceipt(db, id, quota);
      return { ok: true, year: quota.year, number: quota.number, receipt };
    }
    case 'add_note':
      await addNote(db, id, body.text, admin);
      return { ok: true };
    case 'remove_note':
      await removeNote(db, id, body.noteId);
      return { ok: true };
    case 'end': {
      const reason = String(body.reason ?? '').trim().slice(0, 200);
      await endMembership(db, id);
      await logAdminAction(admin, 'END_MEMBERSHIP', { member_id: id, reason }, id);
      return { ok: true };
    }
    case 'restore':
      await restoreMembership(db, id);
      await logAdminAction(admin, 'RESTORE_MEMBERSHIP', { member_id: id }, id);
      return { ok: true };
    case 'resend_receipt': {
      const member = await readForEmail(db, id);
      if (!member.email) throw new MemberError('Este membro não tem email.');
      const { data, error } = await db.from('pagamentos_quotas')
        .select('id, valor, metodo_pagamento, data_pagamento, external_reference, notes').eq('user_id', id).eq('estado', 'pago')
        .order('data_pagamento', { ascending: false }).limit(20);
      if (error) throw error;
      const last = (data || []).find((row) => !isDonationNote(row.notes));
      if (!last) throw new MemberError('Ainda não há nenhuma quota paga.');
      const sent = await sendMemberReceiptEmail({
        toEmail: member.email, memberName: member.nome, memberNumber: member.number, amount: Number(last.valor || 0), currency: 'EUR',
        paymentMethod: last.metodo_pagamento || 'manual', paymentReference: last.external_reference || last.id,
        nextQuotaDate: member.proxima_quota, paidAt: last.data_pagamento, kind: 'renewal', hasDiploma: false,
      });
      if (!sent) throw new MemberError('O email não saiu. Tenta outra vez.', 502);
      await logAdminAction(admin, 'RESEND_MEMBER_RECEIPT', { member_id: id, paymentId: last.id }, id);
      return { ok: true };
    }
    case 'resend_diploma': {
      const member = await readForEmail(db, id);
      if (!member.email) throw new MemberError('Este membro não tem email.');
      if (!member.number) throw new MemberError('O diploma precisa do número de membro.');
      const { data } = await db.from('pagamentos_quotas').select('notes').eq('user_id', id)
        .order('data_pagamento', { ascending: false }).limit(1).maybeSingle();
      const locale = String(data?.notes || '').includes('[locale:en]') ? 'en' : 'pt';
      const sent = await sendMemberDiplomaEmail({
        toEmail: member.email, memberName: member.nome, memberNumber: member.number, issuedAt: new Date().toISOString(), locale,
        attachments: await diploma(member.nome, member.number, locale),
      });
      if (!sent) throw new MemberError('O email não saiu. Tenta outra vez.', 502);
      await db.from('membros').update({ diploma_enviado_at: new Date().toISOString() }).eq('id', id);
      await logAdminAction(admin, 'RESEND_MEMBER_DIPLOMA', { member_id: id, memberNumber: member.number }, id);
      return { ok: true };
    }
    default:
      throw new MemberError('Ação desconhecida.');
  }
});

export const DELETE = (req: Request, context: Context) => asAdmin(req, context, async (db, id, admin) => {
  await deleteProfile(db, id);
  await logAdminAction(admin, 'DELETE_MEMBER', { member_id: id }, id);
  return { ok: true };
});
