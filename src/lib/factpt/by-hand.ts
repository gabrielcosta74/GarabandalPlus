import type { SupabaseClient } from '@supabase/supabase-js';

import { COPIED_INVOICE_COLUMNS, matchCopiedInvoice } from './processor';
import { PREVIOUS_YEAR_PAYMENT, isFromPreviousYear, lisbonDate, lisbonYear } from './series';
import { SeriesActionError, type SeriesOverview } from './series-store';
import { loadFactPtSourceSnapshot } from './source-snapshots';
import type { FactPtSourceType } from './types';

/*
 * Payments from an earlier year with no FR. The app never issues them: the
 * admin does it on FACT.pt and writes the number here.
 */

export type ByHandPayment = {
  id: string;
  sourceType: FactPtSourceType;
  name: string;
  amount: number;
  paidOn: string;
  /** What the admin needs to fill in the FR. */
  nif: string | null;
  email: string | null;
  address: string | null;
  /** An FR already on FACT.pt for the same amount and person. */
  suggestion: string | null;
};

export type SeriesPanelData = SeriesOverview & { byHand: ByHandPayment[] };

type Row = {
  id: string; source_type: FactPtSourceType; source_table: string; source_id: string; source_reference: string | null;
  series_code: string; amount: number | string | null; payment_confirmed_at: string; last_error_code: string | null;
  fiscal_snapshot: { paidAt?: string; customer?: Record<string, string | null> } | null;
};

const COLUMNS = 'id, source_type, source_table, source_id, source_reference, series_code, amount, payment_confirmed_at, last_error_code, fiscal_snapshot';
const OPEN = ['pending', 'awaiting_approval', 'needs_data', 'failed'];

const paidAtOf = (row: Row) => row.fiscal_snapshot?.paidAt || row.payment_confirmed_at;
const isByHand = (row: Row, now: Date) =>
  row.last_error_code === PREVIOUS_YEAR_PAYMENT || isFromPreviousYear(row.payment_confirmed_at, now);

export async function loadByHandPayments(db: SupabaseClient, now: Date = new Date()): Promise<ByHandPayment[]> {
  const { data, error } = await db.from('factpt_documents').select(COLUMNS)
    .eq('environment', 'production').is('factpt_document_id', null).in('status', OPEN)
    .order('payment_confirmed_at', { ascending: true });
  if (error) throw error;
  const rows = ((data || []) as unknown as Row[]).filter((row) => isByHand(row, now));
  if (!rows.length) return [];

  const { data: copied } = await db.from('factpt_remote_documents').select(COPIED_INVOICE_COLUMNS)
    .in('gross', [...new Set(rows.map((row) => Number(row.amount)))]);

  return Promise.all(rows.map(async (row) => {
    const customer = row.fiscal_snapshot?.customer || await sourceCustomer(db, row);
    const amount = Number(row.amount || 0);
    const since = new Date(Date.parse(paidAtOf(row)) - 7 * 86_400_000).toISOString().slice(0, 10);
    const name = customer?.name || row.source_reference || 'Sem nome';
    return {
      id: row.id,
      sourceType: row.source_type,
      name,
      amount,
      paidOn: lisbonDate(new Date(paidAtOf(row))),
      nif: customer?.nif || null,
      email: customer?.email || null,
      address: [customer?.address, [customer?.postalCode || customer?.zip, customer?.city].filter(Boolean).join(' '), customer?.country?.toUpperCase()]
        .filter(Boolean).join(', ') || null,
      suggestion: customer?.name ? matchCopiedInvoice(
        (copied || []).filter((invoice) => String(invoice.doc_date) >= since),
        row.series_code.slice(-1),
        { total: amount, customer: { name, email: customer.email || '' } },
      ) : null,
    };
  }));
}

/** Payments held before the worker looked at them have no fiscal data yet. */
async function sourceCustomer(db: SupabaseClient, row: Row): Promise<Record<string, string | null> | null> {
  try {
    const source = await loadFactPtSourceSnapshot(db as never, row.source_type, row.source_id, row.source_table as never);
    return source.customer as unknown as Record<string, string | null>;
  } catch (error) {
    console.error('FACT.pt: dados do pagamento por ler:', row.id, error);
    return null;
  }
}

/** The FR exists on FACT.pt: the payment leaves the list and nothing is issued or emailed. */
export async function registerByHand(db: SupabaseClient, id: string, input: string, now: Date = new Date()): Promise<void> {
  const { data, error } = await db.from('factpt_documents').select(COLUMNS)
    .eq('id', id).eq('environment', 'production').is('factpt_document_id', null).in('status', OPEN).maybeSingle();
  if (error) throw error;
  const row = data as unknown as Row | null;
  if (!row || !isByHand(row, now)) throw new SeriesActionError('Este pagamento já não está por fazer à mão. Atualize a página.');

  const match = input.trim().toUpperCase().match(/^(?:FR\s*)?(\d{4})([DQL])\/([1-9]\d*)$/);
  const letter = row.series_code.slice(-1);
  const paidYear = lisbonYear(new Date(paidAtOf(row)));
  if (!match) throw new SeriesActionError(`Escreva o número como aparece na FACT.pt, por exemplo ${paidYear}${letter}/123.`);
  const [, year, issuedLetter, sequence] = match;
  if (issuedLetter !== letter || Number(year) < paidYear || Number(year) > lisbonYear(now)) {
    throw new SeriesActionError(`Este pagamento é da série ${letter}, de ${paidYear} ou depois.`);
  }

  const series = `${year}${letter}`;
  const number = `${series}/${sequence}`;
  const [used, remote] = await Promise.all([
    db.from('factpt_documents').select('id').eq('environment', 'production').eq('factpt_number', `FR ${number}`).limit(1),
    db.from('factpt_remote_documents').select('gross').eq('number', number).limit(1),
  ]);
  if (used.error) throw used.error;
  if (used.data?.length) throw new SeriesActionError(`A FR ${number} já está noutro pagamento.`);
  // The copy of FACT.pt is daily, so an FR made today is not there yet.
  const gross = remote.data?.[0]?.gross;
  if (gross != null && Math.abs(Number(gross) - Number(row.amount)) >= 0.005) {
    throw new SeriesActionError(`A FR ${number} tem outro valor na FACT.pt. Confirme o número.`);
  }

  const { data: saved, error: saveError } = await db.from('factpt_documents')
    .update({
      status: 'issued', factpt_number: `FR ${number}`, series_code: series, credential_alias: series,
      issued_at: now.toISOString(), last_error_code: 'manually_issued_outside_platform', last_error: null,
      review_prepared_at: null, approved_at: null, approved_by: null, approved_snapshot_hash: null, processing_started_at: null,
    })
    .eq('id', id).is('factpt_document_id', null).in('status', OPEN).select('id');
  if (saveError) throw saveError;
  if (!saved?.length) throw new SeriesActionError('O pagamento foi alterado entretanto. Atualize a página.');
}
