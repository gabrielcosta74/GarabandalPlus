import 'server-only';

import { loadRepeatedInvoices } from './factpt-mirror';
import { invoiceRefFor, isAppDocument, type RepeatedInvoice } from './factpt-mirror-rules';
import { addDays } from './invoice-safety';
import { checkPaymentsAgainstBank, type AvailableMovement, type CheckedPayment } from './reverse-check';
import { db, isMissingTableError } from './server';

const PAID = ['verified', 'manual', 'succeeded', 'paid'];

export type MissingPayment = {
  id: string;
  kind: 'pilgrimage' | 'donation';
  amount: number;
  paidOn: string;
  label: string;
  href: string;
};

export type ReverseCheck = {
  bankReadUntil: string | null;
  checked: number;
  linked: number;
  candidates: number;
  waiting: number;
  missing: MissingPayment[];
  repeated: RepeatedInvoice[];
};

type PaymentRow = {
  id: string; amount: number; verified_at: string | null; created_at: string; billing_name: string | null;
  bookings: { pilgrimage_id: string; pilgrimages: { title: string | null } | null; pilgrims: { full_name: string }[] | null } | null;
};

const EMPTY: ReverseCheck = { bankReadUntil: null, checked: 0, linked: 0, candidates: 0, waiting: 0, missing: [], repeated: [] };

/** Read only. Which bank-transfer payments marked as paid have no money behind them? */
export async function loadReverseCheck(): Promise<ReverseCheck> {
  const [{ data: first, error: firstError }, { data: last, error: lastError }] = await Promise.all([
    db().from('bank_transactions').select('booking_date').order('booking_date', { ascending: true }).limit(1).maybeSingle(),
    db().from('bank_transactions').select('booking_date').order('booking_date', { ascending: false }).limit(1).maybeSingle(),
  ]);
  if (firstError || lastError) throw firstError || lastError;
  if (!first || !last) return EMPTY;
  // Before the first bank line we cannot know, so those payments are not judged.
  const coveredFrom = addDays(first.booking_date, 2);

  const [{ data: payments, error: paymentError }, { data: donations, error: donationError }, { data: links, error: linkError }, { data: incoming, error: incomingError }, { data: documents, error: documentError }, { data: remote, error: remoteError }, { data: cards, error: cardError }] = await Promise.all([
    db().from('pilgrimage_payments')
      .select('id, amount, verified_at, created_at, billing_name, bookings(pilgrimage_id, pilgrimages(title), pilgrims(full_name))')
      .eq('method', 'bank_transfer').eq('deleted', false).in('status', PAID)
      .or(`verified_at.gte.${coveredFrom},and(verified_at.is.null,created_at.gte.${coveredFrom})`),
    db().from('donations').select('id, amount_cents, donor_name, reviewed_at, created_at')
      .eq('method', 'bank_transfer').eq('status', 'succeeded').gte('created_at', coveredFrom),
    db().from('bank_transaction_links').select('bank_transaction_id, target_type, target_id'),
    db().from('bank_transactions').select('id, amount, booking_date, counterparty_name')
      .eq('parsed_kind', 'incoming_transfer').neq('status', 'ignored'),
    db().from('factpt_documents').select('source_id, source_table, factpt_number')
      .eq('environment', 'production').in('source_table', ['pilgrimage_payments', 'donations']).not('factpt_number', 'is', null),
    db().from('factpt_remote_documents').select('number, doc_type, client_name, identifier_id').eq('doc_type', 'invoicereceipt'),
    db().from('pilgrimage_payments').select('id, transaction_id')
      .like('method', 'reduniq%').eq('deleted', false).in('status', PAID).not('transaction_id', 'is', null),
  ]);
  const failure = paymentError || donationError || linkError || incomingError || documentError || cardError
    || (remoteError && !isMissingTableError(remoteError) ? remoteError : null);
  if (failure) throw failure;

  const linkedTargets = new Set((links || []).map(link => `${link.target_type}:${link.target_id}`));
  // A movement may keep only the number of the FR: that FR's payment is linked too.
  const movementByRef = new Map((links || []).filter(link => link.target_type === 'factpt_document')
    .map(link => [String(link.target_id), String(link.bank_transaction_id)]));
  for (const document of documents || []) {
    if (!movementByRef.has(String(document.factpt_number))) continue;
    linkedTargets.add(`${document.source_table === 'donations' ? 'donation' : 'pilgrimage_payment'}:${document.source_id}`);
  }
  // A movement already tied to something else cannot also justify this payment.
  const usedMovements = new Set((links || []).map(link => link.bank_transaction_id as string));

  const details = new Map<string, MissingPayment>();
  const checked: CheckedPayment[] = [];
  for (const payment of (payments || []) as unknown as PaymentRow[]) {
    const paidOn = String(payment.verified_at || payment.created_at).slice(0, 10);
    const booking = payment.bookings;
    checked.push({ id: payment.id, amount: Number(payment.amount), paidOn, linked: linkedTargets.has(`pilgrimage_payment:${payment.id}`),
      people: [payment.billing_name, ...(booking?.pilgrims || []).map(pilgrim => pilgrim.full_name)].filter((name): name is string => !!name) });
    details.set(payment.id, {
      id: payment.id, kind: 'pilgrimage', amount: Number(payment.amount), paidOn,
      label: [booking?.pilgrimages?.title, booking?.pilgrims?.[0]?.full_name].filter(Boolean).join(' · ') || 'Pagamento de peregrinação',
      href: booking?.pilgrimage_id ? `/admin/peregrinacoes/${booking.pilgrimage_id}` : '/admin/peregrinacoes',
    });
  }
  for (const donation of donations || []) {
    const paidOn = String(donation.reviewed_at || donation.created_at).slice(0, 10);
    const amount = Number(donation.amount_cents) / 100;
    checked.push({ id: donation.id, amount, paidOn, linked: linkedTargets.has(`donation:${donation.id}`), people: donation.donor_name ? [donation.donor_name] : [] });
    details.set(donation.id, { id: donation.id, kind: 'donation', amount, paidOn, label: donation.donor_name || 'Doação', href: '/admin/doacoes' });
  }

  // Closed with an FR made by hand in FACT.pt: the app never knew which payment
  // it was for, so the client's name on that FR has to say so.
  const appRefs = new Set((documents || []).map(document => String(document.factpt_number)));
  const handClient = new Map<string, string>();
  for (const document of remote || []) {
    const ref = invoiceRefFor(document.doc_type, document.number);
    const movementId = ref ? movementByRef.get(ref) : undefined;
    if (!ref || !movementId || !document.client_name || appRefs.has(ref) || isAppDocument(document.identifier_id)) continue;
    handClient.set(movementId, document.client_name);
  }
  const tiedToRecord = new Set((links || []).filter(link => link.target_type !== 'factpt_document').map(link => String(link.bank_transaction_id)));

  const available: AvailableMovement[] = [];
  for (const movement of incoming || []) {
    const client = tiedToRecord.has(movement.id) ? undefined : handClient.get(movement.id);
    if (usedMovements.has(movement.id) && !client) continue;
    available.push({
      id: movement.id, amount: Number(movement.amount), bookingDate: movement.booking_date as string,
      names: [movement.counterparty_name, client].filter((name): name is string => !!name),
      nameRequired: usedMovements.has(movement.id),
    });
  }
  const states = checkPaymentsAgainstBank(checked, available, last.booking_date);

  const count = (state: string) => [...states.values()].filter(value => value === state).length;
  // Each FR's own money: its bank movement, or the card payment Reduniq confirmed.
  const proofs = new Map([...movementByRef].map(([ref, id]) => [ref, `bank:${id}`]));
  const cardById = new Map((cards || []).map(card => [String(card.id), String(card.transaction_id)]));
  for (const document of documents || []) {
    const transaction = cardById.get(String(document.source_id));
    if (transaction) proofs.set(String(document.factpt_number), `card:${transaction}`);
  }
  const repeated = await loadRepeatedInvoices(proofs);
  return {
    bankReadUntil: last.booking_date,
    checked: checked.length,
    linked: count('linked'),
    candidates: count('candidate'),
    waiting: count('waiting'),
    missing: [...states.entries()]
      .filter(([, state]) => state === 'missing')
      .map(([id]) => details.get(id) as MissingPayment)
      .sort((a, b) => a.paidOn.localeCompare(b.paidOn)),
    repeated,
  };
}
