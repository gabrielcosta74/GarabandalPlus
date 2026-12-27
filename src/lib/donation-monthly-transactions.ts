import type { SupabaseClient } from '@supabase/supabase-js';
import { monthlyCardName, type MonthlyCardInfo } from './donation-monthly';

/** O que as Transações mostram de um pagamento que pertence a um donativo mensal. */
export type MonthlyTransactionInfo = {
  subscriptionId: string;
  /** Valor atual por mês; pode ter mudado depois deste pagamento. */
  amountCents: number;
  state: string;
  /** Cartão deste pagamento. `null` quando a pessoa já trocou de cartão. */
  card: string | null;
  cardBrand: string | null;
  cardLast4: string | null;
  cardExpires: string | null;
  /** Meses já pagos até hoje, por ordem: «2026-12». */
  paidMonths: string[];
  /** Que mês pago é este: 1 no primeiro. */
  monthNumber: number;
  how: string;
  nextChargeOn: string | null;
  transactionId: string | null;
  gatewayDescription: string;
};

type Sub = {
  id: string; status: string; amount_cents: number; locale: string; card: MonthlyCardInfo;
  cancel_requested_at: string | null; cancelled_by: string | null; next_charge_on: string | null; last_error: string | null;
};

export type MonthlyChargeRow = {
  subscription_id: string; donation_id: string | null; kind: string; transaction_id: string | null; paid_at: string | null;
  donation_subscriptions: Sub;
};

const CANCELLED_BY: Record<string, string> = { donor: 'pelo doador', admin: 'pela equipa', unpaid: 'por falta de pagamento' };

function stateOf(sub: Sub) {
  if (sub.status === 'cancelled') return sub.cancelled_by && CANCELLED_BY[sub.cancelled_by] ? `Cancelado ${CANCELLED_BY[sub.cancelled_by]}` : 'Cancelado';
  if (sub.cancel_requested_at) return 'A cancelar';
  if (sub.last_error === 'no_card') return 'Cartão não guardado';
  if (sub.status === 'past_due') return 'Cartão recusado';
  return sub.status === 'active' ? 'Ativo' : 'Não concluído';
}

const lisbonMonth = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Lisbon', year: 'numeric', month: '2-digit' });
const monthOf = (date: string) => lisbonMonth.format(new Date(date)).slice(0, 7);

/** Por id de donativo. Recebe só cobranças pagas. */
export function monthlyTransactions(charges: MonthlyChargeRow[]) {
  const groups = new Map<string, MonthlyChargeRow[]>();
  for (const charge of charges) groups.set(charge.subscription_id, [...(groups.get(charge.subscription_id) ?? []), charge]);

  const byDonation = new Map<string, MonthlyTransactionInfo>();
  for (const group of groups.values()) {
    const ordered = group.sort((a, b) => Date.parse(a.paid_at ?? '') - Date.parse(b.paid_at ?? ''));
    // Só guardamos o último cartão: vale desde o último pagamento feito pela própria pessoa.
    const cardSince = ordered.map((charge) => charge.kind).lastIndexOf('checkout');
    const paidMonths = [...new Set(ordered.flatMap((charge) => charge.paid_at ? [monthOf(charge.paid_at)] : []))];
    ordered.forEach((charge, index) => {
      if (!charge.donation_id) return;
      const sub = charge.donation_subscriptions;
      const sameCard = index >= cardSince;
      byDonation.set(charge.donation_id, {
        subscriptionId: sub.id,
        amountCents: sub.amount_cents,
        state: stateOf(sub),
        card: sameCard ? monthlyCardName(sub.card) : null,
        cardBrand: sameCard ? sub.card?.brand ?? null : null,
        cardLast4: sameCard ? sub.card?.suffix ?? null : null,
        cardExpires: sameCard ? sub.card?.expires ?? null : null,
        paidMonths,
        monthNumber: charge.paid_at ? paidMonths.indexOf(monthOf(charge.paid_at)) + 1 : index + 1,
        how: charge.kind === 'renewal' ? 'Cobrança automática' : index === 0 ? 'Primeiro pagamento' : 'Pago pelo doador',
        nextChargeOn: sub.status === 'active' && !sub.cancel_requested_at ? sub.next_charge_on : null,
        transactionId: charge.transaction_id,
        // O mesmo texto que `monthly-donations.ts` envia à Reduniq.
        gatewayDescription: charge.kind === 'checkout' && sub.locale === 'en' ? 'Monthly donation' : 'Donativo mensal',
      });
    });
  }
  return byDonation;
}

/** Um erro aqui nunca pode esconder as Transações: ficam só sem os dados do mensal. */
export async function loadMonthlyTransactions(db: SupabaseClient) {
  const { data, error } = await db.from('donation_subscription_charges')
    .select('subscription_id, donation_id, kind, transaction_id, paid_at, donation_subscriptions(id, status, amount_cents, locale, card, cancel_requested_at, cancelled_by, next_charge_on, last_error)')
    .eq('state', 'paid').order('paid_at', { ascending: false });
  if (error) {
    console.warn('[transactions] monthly donations unavailable:', error.message);
    return new Map<string, MonthlyTransactionInfo>();
  }
  return monthlyTransactions(data as unknown as MonthlyChargeRow[]);
}
