import type { SupabaseClient } from '@supabase/supabase-js';
import { reduniqClient } from './client';
import { billingQuote } from './rezar-plus';

/**
 * O que é igual em tudo o que cobra sozinho um cartão guardado na Reduniq:
 * donativos mensais, prestações das peregrinações e quota anual.
 */

/** Só para a pessoa reconhecer o cartão. */
export type Card = { brand: string | null; suffix: string; expires: string | null };

type Answer = Awaited<ReturnType<typeof reduniqClient.getRecurringPayment>>;

export const accepted = (result: Answer) => Boolean(result.ok && result.data?.result?.code === '00000000');

export const cardLabel = (card?: Record<string, unknown>): Card | null => {
  const suffix = String(card?.suffix ?? '');
  if (!card || !/^\d{4}$/.test(suffix)) return null;
  const month = String(card.expMonth ?? '').padStart(2, '0');
  const year = String(card.expYear ?? '').slice(-2);
  return {
    brand: String(card.brand ?? '').slice(0, 20) || null,
    suffix,
    expires: /^(0[1-9]|1[0-2])$/.test(month) && /^\d{2}$/.test(year) ? `${month}/${year}` : null,
  };
};

/** O cartão deixa de servir antes desta data? `expires` vem como MM/AA. */
export const cardExpiresBefore = (card: Card | null, date: string | undefined) => {
  const [, month, year] = card?.expires?.match(/^(\d{2})\/(\d{2})$/) ?? [];
  return Boolean(month && date && `20${year}-${month}` < date.slice(0, 7));
};

/** A Reduniq marcou outra data, outro valor ou mais do que uma cobrança? */
export const wrongSchedule = (details: Answer, wanted: { id: string; dueOn: string; amountCents: number }) => {
  const recurring = details.data?.recurring;
  const amount = details.data?.payment?.amount;
  return accepted(details) && String(recurring?.id) === wanted.id && Boolean(
    (recurring.startDate && recurring.startDate !== wanted.dueOn) || (recurring.endDate && recurring.endDate !== wanted.dueOn)
    || (recurring.intervalCount != null && Number(recurring.intervalCount) !== 1) || (amount != null && Number(amount) !== wanted.amountCents),
  );
};

/** Pede à Reduniq para não cobrar. Só devolve `true` com a certeza de que não cobra. */
export async function stopAtGateway(charge: { gateway_id: string | null; due_on: string }) {
  if (!charge.gateway_id) return false;
  const result = await reduniqClient.disableRecurringPayment(charge.gateway_id);
  const status = String(result.data?.recurring?.status ?? '');
  if (accepted(result) && (status === '2' || status === '')) return true;
  // Já não existe na Reduniq e ainda não chegou o dia: não pode ter sido cobrada.
  return result.ok && result.data?.result?.code === '00300048' && charge.due_on > billingQuote().today;
}

/** Antes de a migração ser aplicada, a tabela comporta-se como se estivesse vazia. */
export const missingTable = (error: { code?: string } | null) => ['42P01', 'PGRST205'].includes(String(error?.code));

const USES = { donation_subscriptions: ['pending', 'active', 'past_due'], booking_autopay: ['pending', 'active', 'past_due'], quota_autopay: ['pending', 'active'] };

/** A mesma pessoa pode ter o mesmo cartão noutro pagamento automático: esse não se apaga. */
export async function cardUsedElsewhere(db: SupabaseClient, token: string, ownId: string) {
  const found = await Promise.all(Object.entries(USES).map(([table, live]) =>
    db.from(table).select('id').eq('payment_token_id', token).neq('id', ownId).in('status', live).limit(1)));
  const problem = found.find(({ error }) => error && !missingTable(error))?.error;
  if (problem) throw problem;
  return found.some(({ data }) => data?.length);
}
