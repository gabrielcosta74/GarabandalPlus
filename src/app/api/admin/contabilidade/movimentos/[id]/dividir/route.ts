import { logAdminAudit } from '../../../../../../../lib/admin-audit';
import { clientConflict, splitGate } from '../../../../../../../lib/ledger/donation-issue';
import { syncFactptMirror } from '../../../../../../../lib/ledger/factpt-mirror';
import { missingDonorFields, type DonorIdentity } from '../../../../../../../lib/ledger/factpt-mirror-rules';
import { db, requireAdmin } from '../../../../../../../lib/ledger/server';
import { donationShare, feeYears } from '../../../../../../../lib/ledger/split';
import { findMember, membersForPayer, searchMembers } from '../../../../../../../lib/ledger/split-members';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PAYER_FIELDS = ['name', 'email', 'nif', 'address', 'zip', 'city', 'country'] as const;

/** Only short text reaches the database, whatever the request carried. */
function cleanPayer(value: unknown): Partial<DonorIdentity> {
  const input = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
  const payer: Record<string, string> = {};
  for (const field of PAYER_FIELDS) {
    const text = input[field];
    if (typeof text === 'string') payer[field] = text.trim().slice(0, 200);
  }
  return payer;
}

async function loadMovement(id: string) {
  const { data, error } = await db().from('bank_transactions')
    .select('id, amount, booking_date, counterparty_name, status, account_id, parsed_kind').eq('id', id).maybeSingle();
  if (error) throw error;
  return data ? { ...data, amount: Number(data.amount) } : null;
}

/** Read only: may this movement be split, and whose fee may it be? */
export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  const admin = await requireAdmin(req);
  if (!admin.ok) return admin.response;
  const { id } = await context.params;
  if (!UUID.test(id)) return Response.json({ error: 'Movimento inválido.' }, { status: 400 });
  try {
    const search = new URL(req.url).searchParams.get('procurar');
    if (search !== null) {
      return Response.json({ results: await searchMembers(search) }, { headers: { 'Cache-Control': 'no-store' } });
    }
    const movement = await loadMovement(id);
    if (!movement || movement.amount <= 0) return Response.json({ error: 'Movimento indisponível.' }, { status: 404 });
    const gate = await splitGate(movement);
    const choices = gate.available ? await membersForPayer(movement.counterparty_name) : { members: [], suggestedId: null };
    return Response.json({ ...gate, ...choices, payerName: movement.counterparty_name }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : 'Falha ao verificar o movimento.' }, { status: 500 });
  }
}

/** Registers the donation and the fee together; the paid-payment trigger then issues and emails both FRs. */
export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  const admin = await requireAdmin(req);
  if (!admin.ok) return admin.response;
  const { id } = await context.params;
  const body = await req.json().catch(() => null) as {
    memberId?: unknown; quotaAmount?: unknown; quotaYear?: unknown; payer?: unknown; acknowledgeManual?: unknown;
  } | null;
  if (!UUID.test(id) || typeof body?.memberId !== 'string' || !UUID.test(body.memberId)
      || typeof body.quotaAmount !== 'number' || !Number.isInteger(body.quotaYear)) {
    return Response.json({ error: 'Pedido inválido.' }, { status: 400 });
  }
  const quotaAmount = body.quotaAmount;
  const quotaYear = body.quotaYear as number;
  const payer = cleanPayer(body.payer);
  const missing = missingDonorFields(payer);
  if (missing.length) return Response.json({ error: `Falta: ${missing.join(', ')}.` }, { status: 400 });

  try {
    const movement = await loadMovement(id);
    if (!movement || movement.amount <= 0 || !['unreviewed', 'suggested'].includes(movement.status)) {
      return Response.json({ error: 'Movimento indisponível para dividir.' }, { status: 409 });
    }
    // The donation is always the rest, so the parts cannot fail to add up.
    const donationAmount = donationShare(movement.amount, quotaAmount);
    if (donationAmount === null) {
      return Response.json({ error: 'A quota tem de ser maior que zero e menor que o valor do movimento.' }, { status: 400 });
    }
    const member = await findMember(body.memberId);
    if (!member) return Response.json({ error: 'Membro não encontrado.' }, { status: 404 });
    if (!feeYears(movement.booking_date, member.nextFee).years.includes(quotaYear)) {
      return Response.json({ error: `A quota de ${quotaYear} deste membro já está paga ou não pode ser paga com esta transferência.` }, { status: 409 });
    }

    // An FR issued by hand this morning must count. If FACT.pt cannot be read, nothing is issued.
    try {
      await syncFactptMirror({ maxPages: 2, maxClients: 5 });
    } catch (readError) {
      console.error('Contabilidade: leitura da FACT.pt antes de dividir falhou', readError);
      return Response.json({ error: 'Não foi possível confirmar na FACT.pt que estas FRs não existem. Nada foi emitido; tente daqui a pouco.' }, { status: 503 });
    }
    const gate = await splitGate(movement, { donationAmount, quotaAmount, memberName: member.name });
    if (!gate.available) return Response.json({ error: gate.blockedReason || 'A emissão pela app não está ativa.' }, { status: 409 });
    if (gate.nearbyManual.length && body.acknowledgeManual !== true) {
      return Response.json({
        error: 'Há FRs manuais com um destes valores e data próxima. Confirme que não pertencem a esta transferência.',
        nearbyManual: gate.nearbyManual,
      }, { status: 409 });
    }
    const conflict = await clientConflict(payer);
    if (conflict) {
      return Response.json({ error: 'Já existe um cliente com este nome na FACT.pt, com outros dados. Use os dados dele para as FRs não falharem.', conflict }, { status: 409 });
    }

    const { data, error } = await db().rpc('ledger_register_split_transfer', {
      p_transaction_id: id,
      p_donation_amount: donationAmount,
      p_quota_amount: quotaAmount,
      p_member_id: member.id,
      p_quota_year: quotaYear,
      p_name: payer.name,
      p_email: payer.email,
      p_nif: payer.nif || null,
      p_address: payer.address,
      p_zip: payer.zip,
      p_city: payer.city,
      p_country: payer.country,
      p_admin_user_id: admin.userId,
      p_actor: admin.email,
    });
    if (error) {
      const known = error.code === 'P0001' || error.code === '23505';
      return Response.json({ error: error.code === '23505' ? 'Este movimento já foi registado.' : error.message }, { status: known ? 409 : 500 });
    }
    try {
      await logAdminAudit({
        adminEmail: admin.email, action: 'ledger.split_transfer',
        details: { bank_transaction_id: id, member_id: member.id, donationAmount, quotaAmount, quotaYear, ...(data as object) },
      });
    } catch (auditError) {
      console.error('Movimento dividido, mas falhou o log administrativo da contabilidade:', auditError);
    }
    return Response.json({ ok: true });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : 'Não foi possível dividir o movimento.' }, { status: 500 });
  }
}
