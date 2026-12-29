import { logAdminAudit } from '../../../../../../lib/admin-audit';
import { db, isMissingTableError, requireAdmin } from '../../../../../../lib/ledger/server';
import type { BankOut, LinkedPayment, TripDates } from '../../../../../../lib/logistics/bank-match';
import { numberOf } from '../../../../../../lib/logistics/route-guard';

/**
 * Os pagamentos do banco vistos a partir de uma viagem: os que já pagam custos
 * dela e os que ainda não estão ligados a nada. Ligar nunca muda o movimento do
 * banco nem passa faturas; só diz que custo é que ele pagou.
 */
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const UUID = /^[0-9a-f-]{36}$/i;
/** Saídas que nunca são de um fornecedor da viagem. */
const NEVER = new Set([
    'comissao_reduniq', 'comissao_bancaria', 'imposto_selo', 'impostos', 'software', 'comunicacoes',
    'contabilidade', 'remuneracao', 'recibos_verdes', 'devolucao', 'transferencia_interna',
]);
const KINDS = new Set(['transport', 'restaurant', 'museum', 'other']);
const shift = (iso: string, days: number) => new Date(Date.parse(`${iso.slice(0, 10)}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
/** A coluna ou a função ainda não existe: a ligação fica por ativar. */
const isMissing = (error: { code?: string; message?: string }) =>
    isMissingTableError(error) || ['42703', '42883', 'PGRST202', 'PGRST204'].includes(error.code || '');
const NOT_YET = 'A ligação ao banco ainda não está ativa. Falta aplicar a migração 20261229100000.';

type Params = { params: Promise<{ pilgrimageId: string }> };
const failed = (error: { code?: string; message: string }) =>
    Response.json({ error: isMissing(error) ? NOT_YET : error.message }, { status: error.code === 'P0001' ? 409 : isMissing(error) ? 503 : 500 });

export async function GET(req: Request, { params }: Params) {
    const admin = await requireAdmin(req);
    if (!admin.ok) return admin.response;
    const { pilgrimageId } = await params;
    if (!UUID.test(pilgrimageId)) return Response.json({ error: 'Peregrinação inválida.' }, { status: 400 });
    try {
        const agreements = await db().from('supplier_agreements')
            .select('id, hotel_stay_id, cost_id, total_estimated').eq('pilgrimage_id', pilgrimageId).eq('status', 'open');
        if (agreements.error) {
            if (isMissing(agreements.error)) return Response.json({ ready: false, open: [], linked: [], trips: [] });
            throw agreements.error;
        }
        const trips = await db().from('pilgrimages').select('id, title, start_date, end_date, status');
        if (trips.error) throw trips.error;
        const trip = (trips.data || []).find(row => row.id === pilgrimageId);
        if (!trip) return Response.json({ error: 'Peregrinação não encontrada.' }, { status: 404 });

        let query = db().from('bank_transactions')
            .select('id, booking_date, amount, description_raw, counterparty_name, notes, category_code, period')
            .lt('amount', 0).neq('status', 'ignored').order('booking_date', { ascending: false }).limit(1000);
        // Um ano antes da partida até três meses depois do regresso.
        if (trip.start_date) query = query.gte('booking_date', shift(trip.start_date, -365));
        if (trip.end_date) query = query.lte('booking_date', shift(trip.end_date, 90));
        const [movements, links, closed] = await Promise.all([
            query,
            db().from('bank_transaction_links').select('bank_transaction_id, target_id').eq('target_type', 'agreement').limit(50000),
            db().from('ledger_periods').select('period').eq('status', 'closed'),
        ]);
        for (const result of [movements, links]) if (result.error) throw result.error;

        const byAgreement = new Map((agreements.data || []).map(row => [String(row.id), row]));
        const agreementOf = new Map((links.data || []).map(link => [String(link.bank_transaction_id), String(link.target_id)]));
        const months = new Set((closed.error ? [] : closed.data || []).map(row => String(row.period)));
        const free = (movements.data || []).filter(row =>
            !agreementOf.has(String(row.id)) && !NEVER.has(String(row.category_code)) && !months.has(String(row.period)));

        // Os já ligados leem-se à parte: podem ter saído fora do intervalo.
        const paidIds = [...agreementOf].filter(([, agreement]) => byAgreement.has(agreement)).map(([movement]) => movement);
        const freeIds = free.map(row => String(row.id));
        const parts = Array.from({ length: Math.ceil(freeIds.length / 100) }, (_, i) => freeIds.slice(i * 100, i * 100 + 100));
        const [paid, ...files] = await Promise.all([
            paidIds.length ? db().from('bank_transactions').select('id, booking_date, amount').in('id', paidIds) : Promise.resolve({ data: [], error: null }),
            ...parts.map(part => db().from('expense_documents').select('id, bank_transaction_id, file_name').in('bank_transaction_id', part)),
        ]);
        for (const result of [paid, ...files]) if (result.error) throw result.error;
        const names = new Map<string, { id: string; name: string }[]>();
        for (const file of files.flatMap(result => (result.data || []) as { id: string; bank_transaction_id: string; file_name: string | null }[])) {
            const key = String(file.bank_transaction_id);
            names.set(key, [...(names.get(key) || []), { id: file.id, name: file.file_name || 'Ficheiro' }]);
        }

        const open: BankOut[] = free.map(row => ({
            id: String(row.id), date: String(row.booking_date), amount: Math.abs(Number(row.amount)),
            who: row.counterparty_name || null, note: row.notes || null, files: (names.get(String(row.id)) || []).map(file => file.name),
            fileIds: (names.get(String(row.id)) || []).map(file => file.id),
            raw: String(row.description_raw || ''),
        }));
        const linked: LinkedPayment[] = ((paid.data || []) as { id: string; booking_date: string; amount: number }[]).map(row => {
            const agreement = byAgreement.get(agreementOf.get(String(row.id))!);
            return {
                id: String(row.id), date: String(row.booking_date), amount: Math.abs(Number(row.amount)),
                stayId: agreement?.hotel_stay_id || null, costId: agreement?.cost_id || null,
            };
        });
        const others: TripDates[] = (trips.data || [])
            .filter(row => row.id !== pilgrimageId && row.status !== 'draft')
            .map(row => ({ title: row.title || '', start: row.start_date ? String(row.start_date).slice(0, 10) : null }));
        return Response.json({ ready: true, open, linked, trips: others }, { headers: { 'Cache-Control': 'no-store' } });
    } catch (error) {
        return Response.json({ error: error instanceof Error ? error.message : 'Não foi possível ler o banco.' }, { status: 500 });
    }
}

/** Liga um pagamento a um custo desta viagem, ou a um custo novo. Tudo ou nada. */
export async function POST(req: Request, { params }: Params) {
    const admin = await requireAdmin(req);
    if (!admin.ok) return admin.response;
    const { pilgrimageId } = await params;
    const body = await req.json().catch(() => null) as Record<string, unknown> | null;
    const id = (value: unknown) => (typeof value === 'string' && UUID.test(value) ? value : null);
    const text = (value: unknown, max: number) => (typeof value === 'string' ? value.trim().slice(0, max) || null : null);
    const paymentId = id(body?.paymentId);
    const stayId = id(body?.stayId);
    const costId = id(body?.costId);
    const name = text(body?.name, 200);
    const kind = String(body?.kind || 'other');
    if (!UUID.test(pilgrimageId) || !body || !paymentId) return Response.json({ error: 'Pedido inválido.' }, { status: 400 });
    if ([stayId, costId, name].filter(Boolean).length !== 1) return Response.json({ error: 'Escolha um custo da viagem.' }, { status: 400 });
    if (!KINDS.has(kind)) return Response.json({ error: 'Tipo de custo inválido.' }, { status: 400 });
    const proforma = numberOf(body.proforma);
    const outside = numberOf(body.outside) ?? 0;
    const estimate = numberOf(body.estimate) ?? 0;
    if (proforma !== null && proforma <= 0) return Response.json({ error: 'O total da proforma não é válido.' }, { status: 400 });
    if (outside < 0 || estimate < 0) return Response.json({ error: 'O valor não é válido.' }, { status: 400 });

    const { data, error } = await db().rpc('logistics_link_payment', {
        p_pilgrimage_id: pilgrimageId, p_transaction_id: paymentId, p_hotel_stay_id: stayId, p_cost_id: costId,
        p_new_name: name, p_new_kind: name ? kind : null, p_new_supplier: text(body.supplier, 120),
        p_estimate: estimate, p_proforma: proforma, p_outside: outside, p_actor: admin.email,
    });
    if (error) return failed(error);
    await logAdminAudit({
        adminEmail: admin.email, action: 'logistics.link_payment',
        details: { pilgrimage_id: pilgrimageId, bank_transaction_id: paymentId, agreement_id: data, hotel_stay_id: stayId, cost_id: costId, new_cost: name, proforma, outside },
    });
    return Response.json({ ok: true, id: data });
}

/** O que foi pago fora do banco num custo que já tem pagamentos do banco. */
export async function PATCH(req: Request, { params }: Params) {
    const admin = await requireAdmin(req);
    if (!admin.ok) return admin.response;
    const { pilgrimageId } = await params;
    const body = await req.json().catch(() => null) as { agreementId?: string; outside?: unknown } | null;
    const outside = numberOf(body?.outside);
    if (!UUID.test(pilgrimageId) || !body?.agreementId || !UUID.test(body.agreementId) || outside === null || outside < 0)
        return Response.json({ error: 'Pedido inválido.' }, { status: 400 });
    const { data: owner, error: ownerError } = await db().from('supplier_agreements')
        .select('id').eq('id', body.agreementId).eq('pilgrimage_id', pilgrimageId).maybeSingle();
    if (ownerError) return failed(ownerError);
    if (!owner) return Response.json({ error: 'Esse custo não é desta peregrinação.' }, { status: 404 });
    const { error } = await db().rpc('logistics_set_paid_outside', { p_agreement_id: body.agreementId, p_amount: outside });
    if (error) return failed(error);
    await logAdminAudit({ adminEmail: admin.email, action: 'logistics.set_paid_outside', details: { agreement_id: body.agreementId, outside } });
    return Response.json({ ok: true });
}
