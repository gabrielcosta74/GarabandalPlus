import 'server-only';

import { loadManualInvoices } from './factpt-mirror';
import { addDays, normalizeInvoiceRef, samePerson } from './invoice-safety';
import { db } from './server';
import { matchClose, readClose, type ClosePaymentKind, type SitePayment, type TerminalClose } from './terminal-close';

type CloseRow = { id: string; amount: number | string; value_date: string | null; booking_date: string; description_raw: string };

type DocumentRow = {
  id: string; source_type: string; source_id: string; amount: number | string; status: string;
  factpt_number: string | null; payment_confirmed_at: string; fiscal_snapshot: unknown;
};

const KIND: Record<string, ClosePaymentKind> = { donation: 'doacao', pilgrimage: 'peregrinacao', quota: 'quota', store: 'loja' };
const COLUMNS = 'id, source_type, source_id, amount, status, factpt_number, payment_confirmed_at, fiscal_snapshot';

const lisbonDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Lisbon', year: 'numeric', month: '2-digit', day: '2-digit' });

const customerName = (snapshot: unknown): string | null => {
  const name = (snapshot as { customer?: { name?: unknown } } | null)?.customer?.name;
  return typeof name === 'string' && name.trim() ? name.trim() : null;
};

const issuedRef = (row: DocumentRow) =>
  row.factpt_number && ['issued', 'email_failed'].includes(row.status) ? normalizeInvoiceRef(row.factpt_number) : null;

/** How each payment was made, from the payment itself: the FACT.pt record does not keep it. */
async function paymentMethods(documents: DocumentRow[]): Promise<Map<string, { method: string | null; transactionId: string | null }>> {
  const ids = (type: string) => documents.filter(row => row.source_type === type).map(row => row.source_id);
  const none = Promise.resolve({ data: [], error: null });
  const [donations, pilgrimages, quotas] = await Promise.all([
    ids('donation').length ? db().from('donations').select('id, metadata').in('id', ids('donation')) : none,
    ids('pilgrimage').length ? db().from('pilgrimage_payments').select('id, method, transaction_id').in('id', ids('pilgrimage')) : none,
    ids('quota').length ? db().from('pagamentos_quotas').select('id, metodo_pagamento').in('id', ids('quota')) : none,
  ]);
  for (const result of [donations, pilgrimages, quotas]) if (result.error) throw result.error;
  const methods = new Map<string, { method: string | null; transactionId: string | null }>();
  for (const row of (donations.data || []) as { id: string; metadata: Record<string, unknown> | null }[]) {
    methods.set(row.id, {
      method: typeof row.metadata?.reduniq_method === 'string' ? row.metadata.reduniq_method : null,
      transactionId: typeof row.metadata?.reduniqTransactionId === 'string' ? row.metadata.reduniqTransactionId : null,
    });
  }
  for (const row of (pilgrimages.data || []) as { id: string; method: string | null; transaction_id: string | null }[]) {
    methods.set(row.id, { method: row.method, transactionId: row.transaction_id });
  }
  for (const row of (quotas.data || []) as { id: string; metodo_pagamento: string | null }[]) {
    methods.set(row.id, { method: row.metodo_pagamento, transactionId: null });
  }
  return methods;
}

/** Read only. What each daily MB WAY / Multibanco sum is made of, by movement id. */
export async function loadTerminalCloses(rows: CloseRow[]): Promise<Map<string, TerminalClose>> {
  const result = new Map<string, TerminalClose>();
  const closes = rows.flatMap(row => {
    const close = readClose(row.description_raw, row.value_date || row.booking_date);
    return close ? [{ row, close }] : [];
  });
  if (!closes.length) return result;

  const { data: links, error: linkError } = await db().from('bank_transaction_links')
    .select('bank_transaction_id, target_id, amount').eq('target_type', 'factpt_document');
  if (linkError) throw linkError;
  const refsOf = new Map<string, { ref: string; amount: number }[]>();
  for (const link of links || []) {
    const own = refsOf.get(link.bank_transaction_id) || [];
    own.push({ ref: String(link.target_id), amount: Number(link.amount) });
    refsOf.set(link.bank_transaction_id, own);
  }
  const taken = new Set((links || []).map(link => String(link.target_id)));

  // Already linked: only the names behind each FR are missing.
  const linkedRefs = closes.flatMap(({ row }) => (refsOf.get(row.id) || []).map(link => link.ref));
  if (linkedRefs.length) {
    const [app, mirror] = await Promise.all([
      db().from('factpt_documents').select(COLUMNS).eq('environment', 'production').in('factpt_number', linkedRefs),
      db().from('factpt_remote_documents').select('number, client_name')
        .eq('doc_type', 'invoicereceipt').in('number', linkedRefs.map(ref => ref.replace(/^FR /, ''))),
    ]);
    if (app.error || mirror.error) throw app.error || mirror.error;
    const documents = new Map(((app.data || []) as DocumentRow[]).map(row => [row.factpt_number, row]));
    const clients = new Map((mirror.data || []).map(row => [`FR ${row.number}`, row.client_name as string | null]));
    const bySeries = (ref: string): ClosePaymentKind => (/Q\//.test(ref) ? 'quota' : /L\//.test(ref) ? 'loja' : 'doacao');
    for (const { row, close } of closes) {
      const own = refsOf.get(row.id);
      if (!own?.length) continue;
      result.set(row.id, {
        ...close,
        state: 'linked',
        payments: own.map(link => {
          const document = documents.get(link.ref);
          return {
            id: document?.id || link.ref,
            kind: document ? KIND[document.source_type] || 'doacao' : bySeries(link.ref),
            name: customerName(document?.fiscal_snapshot) || clients.get(link.ref) || null,
            amount: link.amount,
            paidOn: close.paidOn,
            invoiceRef: link.ref,
          };
        }),
      });
    }
  }

  const open = closes.filter(({ row }) => !result.has(row.id));
  if (!open.length) return result;
  const days = open.map(({ close }) => close.paidOn).sort();
  // One day of slack on each side: the times are UTC and the day is Lisbon's.
  const { data, error } = await db().from('factpt_documents').select(COLUMNS)
    .eq('environment', 'production').like('payment_method', 'reduniq%')
    .gte('payment_confirmed_at', addDays(days[0], -1))
    .lt('payment_confirmed_at', addDays(days[days.length - 1], 2));
  if (error) throw error;
  const wanted = new Set(days);
  const documents = ((data || []) as DocumentRow[]).filter(row => {
    const ref = issuedRef(row);
    return KIND[row.source_type] && wanted.has(lisbonDay.format(new Date(row.payment_confirmed_at))) && !(ref && taken.has(ref));
  });
  const [methods, manual] = await Promise.all([
    paymentMethods(documents),
    documents.some(row => !issuedRef(row)) ? loadManualInvoices(addDays(days[0], -2), taken) : Promise.resolve([]),
  ]);

  const payments: SitePayment[] = documents.map(row => {
    const paidOn = lisbonDay.format(new Date(row.payment_confirmed_at));
    const name = customerName(row.fiscal_snapshot);
    const amount = Number(row.amount);
    // The app could not issue some FRs (a shop product without its FACT.pt item): the admin did it by hand.
    const byHand = issuedRef(row) ? null : manual
      .filter(invoice => Math.round(invoice.amount * 100) === Math.round(amount * 100)
        && samePerson(name, invoice.customer)
        && invoice.date >= addDays(paidOn, -2) && invoice.date <= addDays(paidOn, 30))
      .sort((a, b) => a.date.localeCompare(b.date))[0];
    return {
      id: row.id, kind: KIND[row.source_type], name, amount, paidOn,
      declaredMethod: methods.get(row.source_id)?.method ?? null,
      transactionId: methods.get(row.source_id)?.transactionId ?? null,
      invoiceRef: issuedRef(row) || byHand?.number || null,
    };
  });
  for (const { row, close } of open) result.set(row.id, matchClose(Number(row.amount), close, payments));
  return result;
}
