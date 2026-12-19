import { NextResponse } from 'next/server';
import { z } from 'zod';
import { verifyAdmin } from '../../../../../lib/admin-auth';
import { cancelMonthly, type Subscription } from '../../../../../lib/reduniq/monthly-donations';
import { supabaseServer } from '../../../../../lib/supabase';

export const dynamic = 'force-dynamic';

type Row = Subscription & { donation_subscription_charges: { state: string; amount_cents: number; due_on: string; paid_at: string | null }[] };

async function list() {
  const { data, error } = await supabaseServer!.from('donation_subscriptions')
    .select('*, donation_subscription_charges(state, amount_cents, due_on, paid_at)')
    .order('created_at', { ascending: false }).limit(500);
  if (error) throw error;
  return (data as Row[]).map(({ donation_subscription_charges: charges, ...sub }) => {
    const paid = charges.filter((charge) => charge.state === 'paid');
    const open = charges.find((charge) => ['scheduled', 'review', 'creating'].includes(charge.state));
    return {
      id: sub.id, name: sub.donor_name, email: sub.donor_email, amountCents: sub.amount_cents, status: sub.status,
      cancelling: Boolean(sub.cancel_requested_at) && sub.status !== 'cancelled', cancelledBy: sub.cancelled_by,
      nextChargeOn: sub.status === 'active' && !sub.cancel_requested_at ? open?.due_on ?? sub.next_charge_on : null,
      scheduled: open?.state === 'scheduled', problem: sub.last_error, card: sub.card, startedOn: sub.created_at, test: sub.test_interval_days !== null,
      payments: paid.length, totalCents: paid.reduce((total, charge) => total + charge.amount_cents, 0),
    };
  });
}

async function guard(request: Request) {
  const { authorized, error } = await verifyAdmin(request);
  if (!authorized) return NextResponse.json({ error: error || 'Unauthorized' }, { status: error === 'Forbidden: Not an Admin' ? 403 : 401 });
  return supabaseServer ? null : NextResponse.json({ error: 'Base de dados indisponível.' }, { status: 503 });
}

/** Um donativo mensal com tudo: quem é, o cartão e cada cobrança com a fatura. */
async function detail(id: string) {
  const { data: sub, error } = await supabaseServer!.from('donation_subscriptions').select('*').eq('id', id).maybeSingle<Subscription>();
  if (error) throw error;
  if (!sub) return null;
  const { data: charges, error: chargesError } = await supabaseServer!.from('donation_subscription_charges')
    .select('id, kind, state, amount_cents, due_on, paid_at, created_at, donation_id').eq('subscription_id', id)
    .order('created_at', { ascending: false }).limit(120);
  if (chargesError) throw chargesError;
  const donationIds = charges.flatMap((charge) => charge.donation_id ?? []);
  const { data: documents, error: documentsError } = donationIds.length
    ? await supabaseServer!.from('factpt_documents').select('source_id, status, factpt_number, permanent_url')
      .eq('source_table', 'donations').eq('environment', 'production').in('source_id', donationIds)
    : { data: [], error: null };
  if (documentsError) throw documentsError;
  const firstPaid = charges.filter((charge) => charge.state === 'paid').at(-1)?.id;
  return {
    id: sub.id,
    donor: {
      name: sub.donor_name, email: sub.donor_email, nif: sub.donor_nif,
      address: [sub.donor_address, `${sub.donor_zip} ${sub.donor_city}`.trim(), sub.donor_country].filter(Boolean).join(', '),
    },
    charges: charges.map((charge) => {
      const invoice = documents.find((document) => document.source_id === charge.donation_id);
      return {
        id: charge.id, reference: `dm-${charge.id}`, state: charge.state as string, amountCents: charge.amount_cents,
        on: (charge.paid_at ?? (charge.kind === 'renewal' ? charge.due_on : charge.created_at)) as string,
        how: charge.kind === 'renewal' ? 'Cobrança automática' : !firstPaid || charge.id === firstPaid ? 'Primeiro pagamento' : 'Pago pelo doador',
        recorded: Boolean(charge.donation_id),
        invoice: invoice ? { issued: invoice.status === 'issued', failed: ['failed', 'needs_data'].includes(invoice.status), number: invoice.factpt_number as string | null, url: invoice.permanent_url as string | null } : null,
      };
    }),
  };
}

export type MonthlyAdminDetail = NonNullable<Awaited<ReturnType<typeof detail>>>;
export type MonthlyAdminRow = Awaited<ReturnType<typeof list>>[number];

export async function GET(request: Request) {
  const denied = await guard(request);
  if (denied) return denied;
  const id = new URL(request.url).searchParams.get('id');
  if (id && !z.string().uuid().safeParse(id).success) return NextResponse.json({ error: 'Pedido inválido.' }, { status: 400 });
  try {
    if (!id) return NextResponse.json(await list());
    const found = await detail(id);
    return found ? NextResponse.json(found) : NextResponse.json({ error: 'Donativo mensal não encontrado.' }, { status: 404 });
  } catch (error) {
    console.error('[admin/donations/monthly]', error);
    return NextResponse.json({ error: 'Não foi possível carregar os donativos mensais.' }, { status: 500 });
  }
}

/** Cancelar a pedido do doador (telefone, email). A pessoa recebe a confirmação. */
export async function POST(request: Request) {
  const denied = await guard(request);
  if (denied) return denied;
  const body = z.object({ action: z.literal('cancel'), id: z.string().uuid() }).safeParse(await request.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: 'Pedido inválido.' }, { status: 400 });
  try {
    await cancelMonthly(supabaseServer!, body.data.id, 'admin');
    return NextResponse.json(await list());
  } catch (error) {
    console.error('[admin/donations/monthly] cancel', error);
    return NextResponse.json({ error: 'Não foi possível cancelar. Tente outra vez.' }, { status: 502 });
  }
}
