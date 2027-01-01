import { createHash, randomUUID } from 'node:crypto';

import type { SupabaseClient } from '@supabase/supabase-js';

import { sendFactPtFiscalDocumentEmail } from '../email';
import { createAdminNotification } from '../admin-notifications';
import { supabaseServer } from '../supabase';
import {
  buildFactPtClientInput,
  calculateFactPtSnapshotTotal,
  decideFactPtDocument,
  factPtBillingIdentityMissingFields,
  normalizeFactPtTin,
  parseFactPtPaymentMethod,
  resolveFactPtTaxId,
} from './rules';
import { buildFactPtDocument } from './builders';
import { clientNamesAreCompatible, FactPtClient, FactPtError } from './client';
import {
  associatesKnownTaxNumber,
  getFactPtConfig,
  getFactPtSourceConfig,
  getFactPtUnitId,
  isFactPtProductionEnabled,
} from './config';
import type {
  FactPtCreatedResource,
  FactPtDocumentDecision,
  FactPtDocumentType,
  FactPtEnvironment,
  FactPtFiscalLine,
  FactPtFiscalSnapshot,
  FactPtRemoteClient,
  FactPtRemoteDocument,
  FactPtSeriesCode,
  FactPtSourceType,
  FactPtTax,
} from './types';
import { PREVIOUS_YEAR_MESSAGE, PREVIOUS_YEAR_PAYMENT, checkIssuedNumber, isFromPreviousYear, lisbonDate } from './series';
import { recordIssuedNumber } from './series-store';
import {
  loadFactPtSourceSnapshot,
  type FactPtSourceSnapshot,
} from './source-snapshots';

type FactPtJob = {
  id: string;
  environment: FactPtEnvironment;
  source_type: FactPtSourceType;
  source_table: string;
  source_id: string;
  source_reference: string | null;
  series_code: FactPtSeriesCode;
  document_type: FactPtDocumentType | null;
  status: string;
  attempt_count: number;
  source_snapshot: Record<string, unknown> | null;
  fiscal_snapshot: Record<string, unknown> | null;
  factpt_document_id: string | null;
  factpt_number: string | null;
  permanent_url: string | null;
  issued_at: string | null;
  approved_at: string | null;
  approved_snapshot_hash: string | null;
  email_attempt_count: number;
};

export type FactPtQueueResult = {
  claimed: number;
  issued: number;
  emailed: number;
  needsData: number;
  failed: number;
  deferred: number;
};

export type FactPtReviewPreview = {
  id: string;
  environment: FactPtEnvironment;
  status: 'awaiting_approval' | 'needs_data';
  seriesCode: FactPtSeriesCode;
  documentType: 'invoice_receipt' | 'simplified_invoice' | null;
  decision: FactPtDocumentDecision;
  customer: FactPtFiscalSnapshot['customer'] & {
    taxpayerLabel: string;
  };
  total: number;
  currency: 'EUR';
  paymentMethod: FactPtFiscalSnapshot['paymentMethod'];
  reference?: string;
  comments?: string;
  lines: FactPtFiscalLine[];
  preparedAt: string | null;
  clientResolution: {
    action: 'reused' | 'created' | 'final_consumer';
    factptClientId: string | null;
    matchReason:
      | 'exact_tin'
      | 'exact_email_and_compatible_name'
      | 'admin_selected'
      | 'new_client'
      | 'simplified_final_consumer';
  } | null;
};

const VALID_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function round(value: number, decimals = 8) {
  const multiplier = 10 ** decimals;
  return Math.round((value + Number.EPSILON) * multiplier) / multiplier;
}

export function refreshAutomaticFactPtDocumentDate(
  snapshot: FactPtFiscalSnapshot,
  now: Date = new Date(),
): FactPtFiscalSnapshot {
  const documentDate = lisbonDate(now);
  return snapshot.documentDate === documentDate
    ? snapshot
    : { ...snapshot, documentDate };
}

function fiscalReference(value: string, index: number) {
  const normalized = value
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9._-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return (normalized || `ITEM-${index + 1}`).slice(0, 20);
}

const COUNTRY_CODES: Record<string, string> = {
  portugal: 'pt', portugues: 'pt',
  brasil: 'br', brazil: 'br',
  espanha: 'es', spain: 'es', espana: 'es',
  franca: 'fr', france: 'fr', francia: 'fr',
  italia: 'it', italy: 'it',
  'estados unidos': 'us', 'estados unidos da america': 'us', eua: 'us', usa: 'us',
  'united states': 'us', 'united states of america': 'us',
  'reino unido': 'gb', 'united kingdom': 'gb', uk: 'gb', inglaterra: 'gb', england: 'gb',
  escocia: 'gb', scotland: 'gb',
  irlanda: 'ie', ireland: 'ie',
  alemanha: 'de', germany: 'de', alemania: 'de',
  suica: 'ch', switzerland: 'ch', suiza: 'ch',
  belgica: 'be', belgium: 'be',
  holanda: 'nl', 'paises baixos': 'nl', netherlands: 'nl',
  luxemburgo: 'lu', luxembourg: 'lu',
  austria: 'at', polonia: 'pl', poland: 'pl',
  canada: 'ca', mexico: 'mx', colombia: 'co', argentina: 'ar', chile: 'cl',
  peru: 'pe', uruguai: 'uy', uruguay: 'uy', paraguai: 'py', paraguay: 'py',
  venezuela: 've', equador: 'ec', ecuador: 'ec', bolivia: 'bo',
  'costa rica': 'cr', panama: 'pa', guatemala: 'gt', 'el salvador': 'sv',
  honduras: 'hn', nicaragua: 'ni', 'porto rico': 'pr', 'puerto rico': 'pr',
  'republica dominicana': 'do', 'dominican republic': 'do', cuba: 'cu',
  gibraltar: 'gi', malta: 'mt', andorra: 'ad', monaco: 'mc',
  angola: 'ao', mocambique: 'mz', mozambique: 'mz', 'cabo verde': 'cv',
  'guine-bissau': 'gw', 'sao tome e principe': 'st', 'timor-leste': 'tl',
  australia: 'au', 'nova zelandia': 'nz', 'new zealand': 'nz',
  'africa do sul': 'za', 'south africa': 'za', filipinas: 'ph', philippines: 'ph',
  india: 'in', japao: 'jp', japan: 'jp',
};

function countryCode(value: string | null) {
  const normalized = (value || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/\s+/g, ' ');
  return /^[a-z]{2}$/.test(normalized)
    ? normalized
    : COUNTRY_CODES[normalized] || null;
}

export function hydrateFactPtFiscalSnapshotFromClient(
  fiscal: FactPtFiscalSnapshot,
  remoteClient: FactPtRemoteClient,
): FactPtFiscalSnapshot {
  const tin = String(remoteClient.tin || '').replace(/\D/g, '');
  const country = countryCode(remoteClient.country || null);
  if (
    !remoteClient.id
    || !remoteClient.name?.trim()
    || !remoteClient.email?.trim()
    || !/^\d{5,15}$/.test(tin)
    || !remoteClient.address?.trim()
    || !remoteClient.zip?.trim()
    || !remoteClient.city?.trim()
    || !country
  ) {
    return fiscal;
  }

  return {
    ...fiscal,
    existingClientId: String(remoteClient.id),
    existingClientMatchReason: 'exact_email_and_compatible_name',
    customer: {
      name: remoteClient.name.trim(),
      email: remoteClient.email.trim().toLowerCase(),
      nif: tin,
      address: remoteClient.address.trim(),
      postalCode: remoteClient.zip.trim(),
      city: remoteClient.city.trim(),
      country,
      phone: remoteClient.phone?.trim() || fiscal.customer.phone || null,
    },
  };
}

export function factPtEmailSourceLabel(fiscal: FactPtFiscalSnapshot): string {
  const explicitLabel = fiscal.emailSourceLabel?.trim();
  if (explicitLabel) return explicitLabel;

  const labels: Record<Exclude<FactPtSourceType, 'pilgrimage'>, string> = {
    quota: 'Pagamento da quota',
    store: 'Compra na loja online',
    donation: 'Donativo',
  };
  if (fiscal.sourceType !== 'pilgrimage') {
    return labels[fiscal.sourceType];
  }

  const description = fiscal.lines[0]?.description?.trim() || 'Peregrinação';
  const parts = description
    .split(/\s+—\s+/)
    .map((part) => part.trim())
    .filter(Boolean);
  if (parts[0]?.toLowerCase() === 'donativo' && parts.length >= 2) {
    return parts.slice(1).join(' — ');
  }
  return description;
}

function serializeError(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

export function factPtReconciliationErrorCode(
  error: unknown,
  emissionAttempted: boolean,
  documentIssued: boolean,
) {
  if (documentIssued) return 'issued_persistence_reconciliation_required';
  if (!emissionAttempted || !(error instanceof FactPtError)) return null;
  if (!['timeout', 'network', 'invalid_response'].includes(error.kind)) {
    return null;
  }
  return `${error.kind}_reconciliation_required`;
}

function hasStoredFiscalSnapshot(
  value: unknown,
): value is FactPtFiscalSnapshot {
  return Boolean(
    value
      && Array.isArray((value as { lines?: unknown }).lines)
      && (value as { customer?: unknown }).customer,
  );
}

function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalJson(item)).join(',')}]`;
  }
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([key, entryValue]) =>
        `${JSON.stringify(key)}:${canonicalJson(entryValue)}`,
      );
    return `{${entries.join(',')}}`;
  }
  return JSON.stringify(value);
}

function fiscalSnapshotHash(snapshot: FactPtFiscalSnapshot): string {
  return createHash('sha256').update(canonicalJson(snapshot)).digest('hex');
}

function factPtClientLookupKey(
  customer: FactPtFiscalSnapshot['customer'],
): string {
  const tin = normalizeFactPtTin(customer.nif);
  if (tin) return `tin:${tin}`;

  const identity = [
    customer.email,
    customer.name,
    customer.address,
    customer.postalCode,
    customer.city,
    customer.country,
  ]
    .map((value) => String(value || '').trim().toLowerCase())
    .join('\u001f');
  return `final:${createHash('sha256').update(identity).digest('hex')}`;
}

export function buildInitialFactPtFiscalSnapshot(
  source: FactPtSourceSnapshot,
  unitId: string | number,
): FactPtFiscalSnapshot {
  const lines: FactPtFiscalLine[] = source.items.map((item, index) => {
    const taxMultiplier = 1 + item.taxRate / 100;
    return {
      reference: fiscalReference(item.reference, index),
      description: item.description.trim().slice(0, 150),
      type: item.type,
      quantity: Number(item.quantity),
      unitPriceNet: round(Number(item.price) / taxMultiplier),
      taxRate: Number(item.taxRate),
      taxId: '',
      unitId,
      ...(item.discount === undefined ? {} : { discount: Number(item.discount) }),
    };
  });

  return {
    sourceType: source.sourceType,
    sourceId: source.sourceId,
    paidAt: source.paymentDate,
    documentDate: lisbonDate(),
    total: Math.round(source.amount * 100) / 100,
    currency: 'EUR',
    paymentMethod: parseFactPtPaymentMethod(source.paymentMethod),
    customer: {
      name: source.customer.name.trim(),
      email: source.customer.email.trim().toLowerCase(),
      nif: normalizeFactPtTin(source.customer.nif),
      address: source.customer.address,
      postalCode: source.customer.zip,
      city: source.customer.city,
      country: countryCode(source.customer.country),
      phone: source.customer.phone,
    },
    lines,
    language: 'pt',
    emailLanguage: source.language,
    reference: source.sourceReference,
    emailSourceLabel: source.emailSourceLabel,
    ...(source.genericConsumer ? { genericConsumer: true } : {}),
    ...(
      (source.sourceType === 'quota' || source.sourceType === 'store')
      && source.comments
        ? { comments: source.comments }
        : {}
    ),
    ...(source.blockingReason
      ? {
          blockingReason: source.blockingReason,
          blockingFields: source.blockingFields,
        }
      : {}),
  };
}

function reconcileCent(snapshot: FactPtFiscalSnapshot): FactPtFiscalSnapshot {
  const difference = round(snapshot.total - calculateFactPtSnapshotTotal(snapshot), 2);
  if (Math.abs(difference) < 0.009) return snapshot;
  if (Math.abs(difference) > 0.02 || snapshot.lines.length === 0) return snapshot;

  const lines = snapshot.lines.map((line) => ({ ...line }));
  const line = lines[lines.length - 1];
  const discountedQuantity =
    line.quantity * (1 - (line.discount ?? 0) / 100);
  const grossMultiplier = discountedQuantity * (1 + line.taxRate / 100);
  if (grossMultiplier <= 0) return snapshot;
  line.unitPriceNet = round(line.unitPriceNet + difference / grossMultiplier);
  return { ...snapshot, lines };
}

async function resolveFiscalSnapshot(
  db: SupabaseClient,
  job: FactPtJob,
  client: FactPtClient,
): Promise<FactPtFiscalSnapshot> {
  const storedFiscal = hasStoredFiscalSnapshot(job.fiscal_snapshot)
    ? job.fiscal_snapshot
    : null;
  const storedSnapshot = storedFiscal !== null;
  if (storedFiscal && job.approved_at) {
    if (
      !job.approved_snapshot_hash
      || fiscalSnapshotHash(storedFiscal) !== job.approved_snapshot_hash
    ) {
      throw new Error(
        'O snapshot fiscal foi alterado depois da aprovação; é necessária nova validação.',
      );
    }
    return storedFiscal;
  }

  let fiscal: FactPtFiscalSnapshot =
    storedFiscal ??
    buildInitialFactPtFiscalSnapshot(
      await loadFactPtSourceSnapshot(
        db as never,
        job.source_type,
        job.source_id,
        job.source_table,
      ),
      getFactPtUnitId(job.environment),
    );

  // Automatic retries can happen after newer documents were issued in the
  // same series. Keep the original payment date for audit, but issue with the
  // current fiscal date so FACT.pt chronological numbering remains valid.
  if (storedSnapshot && !job.approved_at) {
    const refreshedFiscal = refreshAutomaticFactPtDocumentDate(fiscal);
    if (refreshedFiscal !== fiscal) {
      fiscal = refreshedFiscal;
      const { error } = await db
        .from('factpt_documents')
        .update({ fiscal_snapshot: fiscal })
        .eq('id', job.id);
      if (error) throw error;
    }
  }

  if (!storedSnapshot) {
    const { error } = await db
      .from('factpt_documents')
      .update({
        fiscal_snapshot: fiscal,
        email_to: fiscal.customer.email,
        payment_method: fiscal.paymentMethod,
      })
      .eq('id', job.id);
    if (error) throw error;
  }

  // A block found while reading the payment is final until someone acts:
  // nothing about this document is sent to or read from FACT.pt.
  if (fiscal.blockingReason) return fiscal;

  if (!job.approved_at) {
    fiscal = await completeIdentityFromFactPtClient(fiscal, client);
    fiscal = await associateKnownTaxNumber(fiscal, client);
  }

  const taxes = await client.listTaxes();
  // Several FACT.pt taxes are 0 % (each with its own exemption reason), so the
  // zero-rate series name theirs explicitly: D for donations, Q for «Isento
  // Artigo 9.º do CIVA». Like the keys, the variables keep the year 2026.
  const letter = getFactPtSourceConfig(job.source_type).credentialSlot;
  const zeroTaxVariable = letter === 'L'
    ? null
    : `FACTPT_${job.environment === 'production' ? 'PRODUCTION_' : ''}ZERO_TAX_ID_2026${letter}`;
  const zeroTaxId = (zeroTaxVariable
    ? process.env[zeroTaxVariable]?.trim()
    : undefined)
    || (letter === 'Q' ? quotaExemptTaxId(taxes) : undefined);
  const lines: FactPtFiscalLine[] = [];
  for (const line of fiscal.lines) {
    const matchingProducts = await client.findProductsByReference(
      line.reference,
    );
    if (matchingProducts.length > 1) {
      throw new Error(
        `A referência FACT.pt ${line.reference} corresponde a vários artigos; selecione o artigo manualmente.`,
      );
    }
    lines.push({
      ...line,
      ...(matchingProducts[0]?.id === undefined
        ? {}
        : { productId: matchingProducts[0].id }),
      taxId: resolveFactPtTaxId(
        taxes,
        line.taxRate,
        line.taxRate === 0 ? zeroTaxId : undefined,
      ),
    });
  }

  fiscal = reconcileCent({ ...fiscal, lines });
  await db
    .from('factpt_documents')
    .update({
      fiscal_snapshot: fiscal,
      email_to: fiscal.customer.email,
      payment_method: fiscal.paymentMethod,
    })
    .eq('id', job.id);
  return fiscal;
}

function sameText(left: unknown, right: unknown) {
  const a = String(left || '').trim().toLowerCase();
  return Boolean(a) && a === String(right || '').trim().toLowerCase();
}

function samePayer(
  customer: Pick<FactPtFiscalSnapshot['customer'], 'name' | 'email'>,
  remote: { name?: string | null; email?: string | null },
) {
  return sameText(customer.email, remote.email)
    || clientNamesAreCompatible(customer.name, remote.name || '')
    || clientNamesAreCompatible(remote.name || '', customer.name);
}

/** Same email, compatible name and a single tax number; anything less changes nothing. */
export async function associateKnownTaxNumber(
  fiscal: FactPtFiscalSnapshot,
  client: Pick<FactPtClient, 'findExistingBillingClient'>,
): Promise<FactPtFiscalSnapshot> {
  if (!associatesKnownTaxNumber() || fiscal.sourceType !== 'donation') return fiscal;
  if (fiscal.genericConsumer || fiscal.existingClientId) return fiscal;
  if (normalizeFactPtTin(fiscal.customer.nif)) return fiscal;
  const known = await client.findExistingBillingClient(fiscal.customer);
  return known ? hydrateFactPtFiscalSnapshotFromClient(fiscal, known) : fiscal;
}

/**
 * Quota and store payers often have an incomplete member profile, while the
 * FR issued by hand last time already created a full FACT.pt client for them.
 * Reuse that client only when exactly one complete identity matches both the
 * email and the name. Read only.
 */
async function completeIdentityFromFactPtClient(
  fiscal: FactPtFiscalSnapshot,
  client: FactPtClient,
): Promise<FactPtFiscalSnapshot> {
  if (fiscal.sourceType !== 'quota' && fiscal.sourceType !== 'store') return fiscal;
  if (fiscal.genericConsumer || fiscal.existingClientId) return fiscal;
  if (factPtBillingIdentityMissingFields(fiscal.customer).length === 0) return fiscal;
  if (!VALID_EMAIL.test(fiscal.customer.email)) return fiscal;

  const candidates = (await client.findClients(fiscal.customer.email)).filter(
    (candidate) =>
      sameText(candidate.email, fiscal.customer.email)
      && (
        clientNamesAreCompatible(fiscal.customer.name, candidate.name || '')
        || clientNamesAreCompatible(candidate.name || '', fiscal.customer.name)
      )
      && candidate.address?.trim()
      && candidate.zip?.trim()
      && candidate.city?.trim()
      && countryCode(candidate.country || null),
  );
  const identities = new Set(
    candidates.map((candidate) =>
      [candidate.address, candidate.zip, candidate.city, candidate.country, candidate.tin]
        .map((value) => String(value || '').trim().toLowerCase())
        .join('\u001f')),
  );
  if (identities.size !== 1) return fiscal;

  // Same identity on several records: FACT.pt ids are sequential, use the newest.
  const chosen = candidates.reduce((newest, candidate) =>
    (Number(candidate.id) > Number(newest.id) ? candidate : newest));
  return {
    ...fiscal,
    existingClientId: String(chosen.id),
    existingClientMatchReason: 'exact_email_and_compatible_name',
    customer: {
      ...fiscal.customer,
      name: chosen.name!.trim(),
      nif: normalizeFactPtTin(chosen.tin),
      address: chosen.address!.trim(),
      postalCode: chosen.zip!.trim(),
      city: chosen.city!.trim(),
      country: countryCode(chosen.country || null),
    },
  };
}

/**
 * Quotas are exempt under art. 9.º CIVA (code M07), as on every quota FR
 * issued by hand. Found by name when no variable names the tax; anything but
 * exactly one match leaves the choice to the explicit variable.
 */
export function quotaExemptTaxId(taxes: FactPtTax[]): FactPtTax['id'] | undefined {
  const matches = taxes.filter((tax) =>
    Math.abs(Number.parseFloat(tax.value)) < 0.001
    && /\bM07\b|artigo\s*9/i.test(String(tax.name || '')));
  return matches.length === 1 ? matches[0].id : undefined;
}

/** What the admin reads in Faturação when a document cannot go out yet. */
export function factPtNeedsDataMessage(decision: FactPtDocumentDecision): string {
  if (decision.type !== 'needs_data') return '';
  switch (decision.reason) {
    case 'unmapped_store_product': {
      const products = (decision.missingFields || [])
        .map((field) => field.replace(/^store_products\./, ''))
        .join(', ');
      return `Produto da loja sem artigo FACT.pt definido (${products}). `
        + 'Emita esta FR à mão na FACT.pt e peça para acrescentar o produto à tabela de artigos.';
    }
    case 'store_credits_policy_unconfirmed':
      return 'Encomenda paga em parte com créditos da loja. Emita esta FR à mão na FACT.pt.';
    case 'ambiguous_shipping_tax':
      return 'Encomenda com portes e artigos de taxas de IVA diferentes. Emita esta FR à mão na FACT.pt.';
    default:
      return decision.missingFields?.join(', ') || decision.reason;
  }
}

const MANUAL_DUPLICATE_LOOKBACK_DAYS = 7;
const CREDIT_DOCUMENT_TYPES = new Set(['credit', 'clientrefund', 'creditnote']);

const CANCELLED_STATUS = /cancel|anul|void|refund/i;

function isAppIdentifier(value: unknown) {
  return String(value || '').startsWith('gp:');
}

function countsAsManualInvoice(document: {
  identifier: unknown;
  type: unknown;
  paymentStatus: unknown;
}) {
  return !isAppIdentifier(document.identifier)
    && !CREDIT_DOCUMENT_TYPES.has(String(document.type || '').toLowerCase())
    && !CANCELLED_STATUS.test(String(document.paymentStatus || ''));
}

export const COPIED_INVOICE_COLUMNS =
  'number, doc_type, doc_date, gross, payment_status, client_name, client_snapshot, identifier_id';

/** A hand-issued FR in the daily copy of FACT.pt with this letter, amount and person. */
export function matchCopiedInvoice(
  rows: Array<Record<string, unknown>>,
  letter: string,
  payment: { total: number; customer: { name: string; email: string } },
): string | null {
  const series = new RegExp(`(?:^|\\s)\\d{4}${letter}/`);
  const match = rows.find((row) => {
    const snapshot = (row.client_snapshot || {}) as { name?: string; email?: string };
    return countsAsManualInvoice({ identifier: row.identifier_id, type: row.doc_type, paymentStatus: row.payment_status })
      && series.test(String(row.number))
      && Math.abs(Number(row.gross) - payment.total) < 0.005
      && samePayer(payment.customer, { name: (row.client_name as string | null) || snapshot.name, email: snapshot.email });
  });
  return match ? String(match.number) : null;
}

/**
 * Quotas and store orders were invoiced by hand until their go-live. Before
 * issuing one, look for an FR already issued by hand in the same series (this
 * year's or last year's: a December payment may have been invoiced either way) for
 * the same amount and person, both in the daily copy of FACT.pt and live in
 * its newest documents. Returns that FR's number, or null. Read only.
 */
export async function findManualDuplicate(
  db: SupabaseClient,
  job: Pick<FactPtJob, 'source_type' | 'series_code'>,
  fiscal: FactPtFiscalSnapshot,
  client: Pick<FactPtClient, 'listDocuments' | 'getClient'>,
): Promise<string | null> {
  if (job.source_type !== 'quota' && job.source_type !== 'store') return null;

  const since = new Date(`${fiscal.paidAt.slice(0, 10)}T00:00:00.000Z`);
  since.setUTCDate(since.getUTCDate() - MANUAL_DUPLICATE_LOOKBACK_DAYS);
  const sinceDate = since.toISOString().slice(0, 10);
  const letter = job.series_code.slice(-1);
  const sameSeries = new RegExp(`(?:^|\\s)\\d{4}${letter}/`);
  const sameAmount = (gross: unknown) =>
    Math.abs(Number(gross) - fiscal.total) < 0.005;

  const { data: copied, error: copyError } = await db
    .from('factpt_remote_documents')
    .select(COPIED_INVOICE_COLUMNS)
    .like('number', `%${letter}/%`)
    .gte('doc_date', sinceDate);
  if (copyError && copyError.code !== '42P01' && copyError.code !== 'PGRST205') {
    throw copyError;
  }
  const known = matchCopiedInvoice(copied || [], letter, fiscal);
  if (known) return known;

  // The copy can be up to a day old: read the newest documents live too.
  // Which end of the listing holds the newest documents is read from the
  // data: take the two newest pages (about 40 documents across all series).
  const first = await client.listDocuments(1);
  const totalPages = Math.max(1, Number(first.totalPages || 1));
  const last = totalPages > 1 ? await client.listDocuments(totalPages) : first;
  const firstDate = String(first.data?.[0]?.date || '');
  const lastDate = String(last.data?.[last.data.length - 1]?.date || '');
  const newestFirst = firstDate > lastDate;
  const recent: FactPtRemoteDocument[] = [...(newestFirst ? first : last).data || []];
  const nextPage = newestFirst ? 2 : totalPages - 1;
  if (nextPage >= 1 && nextPage <= totalPages && totalPages > 1) {
    const listing = nextPage === 1 ? first : nextPage === totalPages ? last : await client.listDocuments(nextPage);
    recent.push(...(listing.data || []));
  }
  for (const document of recent) {
    if (!sameSeries.test(String(document.number || ''))) continue;
    if (!countsAsManualInvoice({
      identifier: document.identifierId,
      type: document.type,
      paymentStatus: document.paymentStatus,
    })) continue;
    if (!sameAmount(document.gross)) continue;
    if (String(document.date || '').slice(0, 10) < sinceDate) continue;
    if (document.clientId === undefined || document.clientId === null) continue;
    const remote = await client.getClient(String(document.clientId));
    if (samePayer(fiscal.customer, remote)) return String(document.number);
  }
  return null;
}

async function resolveRemoteClient(
  db: SupabaseClient,
  job: FactPtJob,
  fiscal: FactPtFiscalSnapshot,
  client: FactPtClient,
) {
  if (fiscal.genericConsumer) {
    const generic = await client.findGenericFinalConsumer();
    if (!generic) throw new Error('O cliente genérico «Consumidor final» não foi encontrado na FACT.pt.');
    return { remoteId: String(generic.id), cacheId: null, action: 'reused' as const };
  }

  const tin = normalizeFactPtTin(fiscal.customer.nif);
  const input = buildFactPtClientInput(fiscal.customer);
  const lookupKey = factPtClientLookupKey(fiscal.customer);

  const { data: cached, error: cacheError } = await db
    .from('factpt_clients')
    .select('id, factpt_client_id')
    .eq('environment', job.environment)
    // FACT.pt clients belong to the company, not to the series: last year's are good.
    .like('credential_alias', `%${job.series_code.slice(-1)}`)
    .eq('lookup_key', lookupKey)
    .order('credential_alias', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (cacheError) throw cacheError;
  if (cached?.factpt_client_id) {
    return {
      remoteId: String(cached.factpt_client_id),
      cacheId: String(cached.id),
      action: 'reused' as const,
    };
  }

  const resolved = fiscal.existingClientId
    ? {
        client: {
          id: fiscal.existingClientId,
          name: fiscal.customer.name,
          tin: fiscal.customer.nif || undefined,
          email: fiscal.customer.email,
          address: fiscal.customer.address || undefined,
          zip: fiscal.customer.postalCode || undefined,
          city: fiscal.customer.city || undefined,
          country: fiscal.customer.country || undefined,
        },
        created: false,
        updated: false,
      }
    : await client.findOrCreateClient(input);
  const { data: cachedRemote, error: cachedRemoteError } = await db
    .from('factpt_clients')
    .select('id')
    .eq('environment', job.environment)
    .eq('credential_alias', job.series_code)
    .eq('factpt_client_id', String(resolved.client.id))
    .maybeSingle();
  if (cachedRemoteError) throw cachedRemoteError;

  const cacheValues = {
    environment: job.environment,
    credential_alias: job.series_code,
    lookup_key: lookupKey,
    tin,
    factpt_client_id: String(resolved.client.id),
    name: fiscal.customer.name,
    email: fiscal.customer.email,
    last_confirmed_at: new Date().toISOString(),
  };
  const cacheWrite = cachedRemote?.id
    ? db
      .from('factpt_clients')
      .update(cacheValues)
      .eq('id', cachedRemote.id)
      .select('id')
      .single()
    : db
      .from('factpt_clients')
      .upsert(
      {
        ...cacheValues,
      },
      { onConflict: 'environment,credential_alias,lookup_key' },
    )
    .select('id')
    .single();
  const { data: stored, error: storeError } = await cacheWrite;
  if (storeError) throw storeError;

  return {
    remoteId: String(resolved.client.id),
    cacheId: String(stored.id),
    action: resolved.created
      ? 'created' as const
      : resolved.updated
        ? 'updated' as const
        : 'reused' as const,
  };
}

function createdDocumentData(response: FactPtCreatedResource) {
  const data = response.data as {
    id?: string | number;
    number?: string | number;
    documentNumber?: string | number;
  };
  if (data?.id === undefined || data.id === null || data.id === '') {
    throw new Error('A FACT.pt não devolveu o ID do documento emitido.');
  }
  const number = data.number ?? data.documentNumber ?? data.id;
  return {
    id: String(data.id),
    number: String(number),
    permanentUrl: response.permanentUrl || response.link || null,
  };
}

export function factPtDocumentNumberFromFilename(
  filename: string | null | undefined,
): string | null {
  if (!filename) return null;
  const normalized = filename.trim().replace(/\.pdf$/i, '');
  const match = normalized.match(
    /_(FR|FS)_\d{8}_([A-Z0-9-]+)_(\d+)$/i,
  );
  if (!match) return null;
  return `${match[1].toUpperCase()} ${match[2].toUpperCase()}/${match[3]}`;
}

function reviewPreview(
  job: FactPtJob,
  fiscal: FactPtFiscalSnapshot,
  decision: FactPtDocumentDecision,
  preparedAt: string | null,
  clientResolution: FactPtReviewPreview['clientResolution'],
): FactPtReviewPreview {
  return {
    id: job.id,
    environment: job.environment,
    status:
      decision.type === 'needs_data' ? 'needs_data' : 'awaiting_approval',
    seriesCode: job.series_code,
    documentType:
      decision.type === 'needs_data' ? null : decision.type,
    decision,
    customer: {
      ...fiscal.customer,
      taxpayerLabel:
        normalizeFactPtTin(fiscal.customer.nif) || 'Consumidor final',
    },
    total: fiscal.total,
    currency: fiscal.currency,
    paymentMethod: fiscal.paymentMethod,
    reference: fiscal.reference,
    comments:
      fiscal.sourceType === 'donation' || fiscal.sourceType === 'pilgrimage'
        ? 'Doação sem contrapartidas'
        : fiscal.comments,
    lines: fiscal.lines,
    preparedAt,
    clientResolution,
  };
}

async function resolveReviewClient(
  db: SupabaseClient,
  job: FactPtJob,
  fiscal: FactPtFiscalSnapshot,
  decision: FactPtDocumentDecision,
  client: FactPtClient,
): Promise<{
  fiscal: FactPtFiscalSnapshot;
  resolution: NonNullable<FactPtReviewPreview['clientResolution']>;
}> {
  if (decision.type === 'simplified_invoice') {
    return {
      fiscal,
      resolution: {
        action: 'final_consumer',
        factptClientId: null,
        matchReason: 'simplified_final_consumer',
      },
    };
  }
  if (decision.type !== 'invoice_receipt') {
    throw new Error('Não é possível resolver o cliente sem um documento válido.');
  }

  if (fiscal.existingClientId) {
    return {
      fiscal,
      resolution: {
        action: 'reused',
        factptClientId: fiscal.existingClientId,
        matchReason:
          fiscal.existingClientMatchReason
          || 'exact_email_and_compatible_name',
      },
    };
  }

  const tin = normalizeFactPtTin(fiscal.customer.nif);
  let remoteClient: FactPtRemoteClient | null = null;
  let matchReason:
    | 'exact_tin'
    | 'exact_email_and_compatible_name' = 'exact_tin';
  if (tin) {
    remoteClient = await client.findUniqueClientByTin(tin);
  } else {
    matchReason = 'exact_email_and_compatible_name';
    remoteClient = await client.findExistingFinalConsumerClient(
      buildFactPtClientInput(fiscal.customer),
    );
  }

  if (!remoteClient) {
    return {
      fiscal,
      resolution: {
        action: 'created',
        factptClientId: null,
        matchReason: 'new_client',
      },
    };
  }

  const resolvedFiscal = {
    ...fiscal,
    existingClientId: String(remoteClient.id),
    existingClientMatchReason: matchReason,
  };
  const { error } = await db
    .from('factpt_documents')
    .update({ fiscal_snapshot: resolvedFiscal })
    .eq('id', job.id)
    .in('status', ['awaiting_approval', 'needs_data'])
    .is('approved_at', null);
  if (error) throw error;

  return {
    fiscal: resolvedFiscal,
    resolution: {
      action: 'reused',
      factptClientId: String(remoteClient.id),
      matchReason,
    },
  };
}

async function sandboxEmailTarget(db: SupabaseClient) {
  const environmentOverride =
    process.env.FACTPT_SANDBOX_EMAIL_OVERRIDE?.trim().toLowerCase();
  if (environmentOverride && VALID_EMAIL.test(environmentOverride)) {
    return environmentOverride;
  }

  const { data } = await db
    .from('factpt_settings')
    .select('test_email')
    .eq('environment', 'sandbox')
    .maybeSingle();
  const settingEmail = String(data?.test_email || '').trim().toLowerCase();
  if (VALID_EMAIL.test(settingEmail)) return settingEmail;
  throw new Error(
    'Email de teste FACT.pt não configurado. Defina FACTPT_SANDBOX_EMAIL_OVERRIDE ou factpt_settings.test_email.',
  );
}

async function sendIssuedDocumentEmail(
  db: SupabaseClient,
  job: FactPtJob,
  fiscal: FactPtFiscalSnapshot,
  client: FactPtClient,
  document: {
    id: string;
    number: string;
    permanentUrl: string | null;
    type: FactPtDocumentType;
  },
  downloadedPdf?: Uint8Array,
  emailIdempotencyKey = `factpt-${job.id}`,
) {
  if (fiscal.genericConsumer) {
    // Nobody to send it to: the FR stays available in Faturação.
    const { error } = await db
      .from('factpt_documents')
      .update({
        status: 'issued',
        email_last_error: null,
        last_error: null,
        last_error_code: null,
        processing_started_at: null,
        factpt_response: {
          documentId: document.id,
          documentNumber: document.number,
          emailSkipped: true,
          environment: job.environment,
        },
      })
      .eq('id', job.id);
    if (error) throw error;
    return false;
  }

  const recipient =
    job.environment === 'sandbox'
      ? await sandboxEmailTarget(db)
      : fiscal.customer.email.trim().toLowerCase();
  if (!VALID_EMAIL.test(recipient)) {
    throw new Error('O email fiscal do titular é inválido.');
  }
  const pdf = downloadedPdf || await client.downloadDocumentPdf(document.id);
  const result = await sendFactPtFiscalDocumentEmail({
    toEmail: recipient,
    sandbox: job.environment === 'sandbox',
    recipientName: fiscal.customer.name,
    documentNumber: document.number,
    documentLabel:
      document.type === 'invoice_receipt'
        ? 'Fatura-Recibo'
        : 'Fatura Simplificada',
    sourceLabel: factPtEmailSourceLabel(fiscal),
    locale:
      fiscal.emailLanguage === 'en'
        ? 'en'
        : fiscal.emailLanguage === 'pt'
          ? 'pt'
          : fiscal.language === 'en'
            ? 'en'
            : 'pt',
    attachment: {
      filename: `${document.number.replace(/[^a-z0-9_-]+/gi, '-')}.pdf`,
      content: Buffer.from(pdf),
      contentType: 'application/pdf',
    },
    idempotencyKey: emailIdempotencyKey,
  });

  const { error } = await db
    .from('factpt_documents')
    .update({
      status: 'issued',
      email_sent_at: new Date().toISOString(),
      email_last_error: null,
      last_error: null,
      last_error_code: null,
      processing_started_at: null,
      factpt_response: {
        documentId: document.id,
        documentNumber: document.number,
        emailMessageId: result.messageId,
        recipient,
        environment: job.environment,
      },
    })
    .eq('id', job.id);
  if (error) throw error;
  return result.sent;
}

/** The payment is in but the FR is not: someone has to act. Once per document. */
async function notifyFailure(job: FactPtJob) {
  if (job.environment !== 'production') return;
  const customer = hasStoredFiscalSnapshot(job.fiscal_snapshot)
    ? job.fiscal_snapshot.customer.name
    : null;
  await createAdminNotification(
    job.source_type === 'donation' ? 'donation' : 'order',
    'Fatura com erro',
    `O pagamento está registado, mas a fatura${customer ? ` de ${customer}` : ''} não foi emitida. Veja em Faturação.`,
    '/admin/faturacao',
    `factpt-failed-${job.id}`,
  );
}

async function updateFailure(
  db: SupabaseClient,
  job: FactPtJob,
  error: unknown,
  state: {
    emissionAttempted: boolean;
    documentIssued: boolean;
    documentPersisted: boolean;
  },
) {
  const message = serializeError(error);
  const factError = error instanceof FactPtError ? error : null;

  if (
    !state.emissionAttempted
    && /(?:vários clientes|clientes?.*revisão administrativa|cliente.*ambígu)/i.test(message)
  ) {
    const { error: updateError } = await db
      .from('factpt_documents')
      .update({
        status: 'awaiting_approval',
        last_error_code: 'ambiguous_client_match',
        last_error: message,
        processing_started_at: null,
      })
      .eq('id', job.id);
    if (updateError) throw updateError;
    return 'failed';
  }

  if (state.documentPersisted) {
    const emailAttemptCount = Number(job.email_attempt_count || 0) + 1;
    const delayMinutes = Math.min(60, 2 ** Math.max(0, emailAttemptCount - 1));
    const { error: updateError } = await db
      .from('factpt_documents')
      .update({
        status: 'email_failed',
        email_attempt_count: emailAttemptCount,
        email_last_error: message,
        next_attempt_at: new Date(
          Date.now() + delayMinutes * 60_000,
        ).toISOString(),
        processing_started_at: null,
      })
      .eq('id', job.id);
    if (updateError) throw updateError;
    return 'failed';
  }

  const reconciliationCode = factPtReconciliationErrorCode(
    error,
    state.emissionAttempted,
    state.documentIssued,
  );
  if (reconciliationCode) {
    const { error: updateError } = await db
      .from('factpt_documents')
      .update({
        status: 'failed',
        last_error_code: reconciliationCode,
        last_error:
          `${message} A emissão pode ter sido aceite; reconciliar na FACT.pt antes de repetir.`,
        processing_started_at: null,
      })
      .eq('id', job.id);
    if (updateError) throw updateError;
    await notifyFailure(job);
    return 'failed';
  }

  const shouldRetry = Boolean(factError?.retryable) && job.attempt_count < 5;
  const delayMinutes = Math.min(60, 2 ** Math.max(0, job.attempt_count - 1));
  const { error: updateError } = await db
    .from('factpt_documents')
    .update({
      status: shouldRetry ? 'pending' : 'failed',
      next_attempt_at: new Date(Date.now() + delayMinutes * 60_000).toISOString(),
      last_error_code: factError?.kind || 'processing_error',
      last_error: message,
      processing_started_at: null,
    })
    .eq('id', job.id);
  if (updateError) throw updateError;
  if (!shouldRetry) await notifyFailure(job);
  return shouldRetry ? 'deferred' : 'failed';
}

/** FACT.pt answers with an id; the FR number is only in the PDF's file name. */
async function readOfficialNumber(
  db: SupabaseClient,
  job: FactPtJob,
  client: FactPtClient,
  document: { id: string; number: string },
): Promise<Uint8Array> {
  const pdf = await client.downloadDocumentPdfResource(document.id);
  const officialNumber = factPtDocumentNumberFromFilename(pdf.filename);
  if (officialNumber && officialNumber !== document.number) {
    document.number = officialNumber;
    const { error } = await db
      .from('factpt_documents')
      .update({ factpt_number: officialNumber })
      .eq('id', job.id);
    if (error) throw error;
  }
  return pdf.bytes;
}

/**
 * Last look before an FR that cannot be undone: its date must be in the year of
 * its series. It fails when the clock passes midnight on 31 December; back in
 * the queue, the payment is then held for the admin.
 */
async function returnWhenYearChanged(
  db: SupabaseClient,
  job: FactPtJob,
  fiscal: FactPtFiscalSnapshot,
): Promise<boolean> {
  if (job.environment !== 'production') return false;
  const date = fiscal.documentDate || fiscal.paidAt;
  if (date.slice(0, 4) === job.series_code.slice(0, 4)) return false;
  const { error } = await db
    .from('factpt_documents')
    .update({ status: 'pending', processing_started_at: null })
    .eq('id', job.id);
  if (error) throw error;
  return true;
}

/**
 * The queue already holds what was confirmed in an earlier year. This catches
 * money received then and only confirmed now, such as a late bank transfer.
 */
async function holdPreviousYearPayment(
  db: SupabaseClient,
  job: FactPtJob,
  fiscal: FactPtFiscalSnapshot,
): Promise<boolean> {
  if (job.environment !== 'production' || !isFromPreviousYear(fiscal.paidAt)) return false;
  const { error } = await db
    .from('factpt_documents')
    .update({
      status: 'awaiting_approval',
      review_prepared_at: null,
      approved_at: null,
      approved_by: null,
      approved_snapshot_hash: null,
      last_error_code: PREVIOUS_YEAR_PAYMENT,
      last_error: PREVIOUS_YEAR_MESSAGE,
      processing_started_at: null,
    })
    .eq('id', job.id);
  if (error) throw error;
  return true;
}

async function processJob(db: SupabaseClient, job: FactPtJob) {
  let emissionAttempted = false;
  let documentIssued = false;
  let documentPersisted = false;

  try {
    if (job.factpt_document_id && job.factpt_number && job.issued_at) {
      documentPersisted = true;
      if (!hasStoredFiscalSnapshot(job.fiscal_snapshot)) {
        throw new Error('Snapshot fiscal indisponível para reenviar o documento.');
      }
      const client = new FactPtClient(
        getFactPtConfig(job.source_type, job.environment),
      );
      const document = {
        id: job.factpt_document_id,
        number: job.factpt_number,
        permanentUrl: job.permanent_url,
        type: job.document_type || 'invoice_receipt',
      };
      // The first attempt may have stopped before the official number was read.
      const pdf = checkIssuedNumber(job.series_code, document.number) === 'unknown'
        ? await readOfficialNumber(db, job, client, document)
        : undefined;
      if (!await recordIssuedNumber(db, job, document.number)) return 'failed' as const;
      await sendIssuedDocumentEmail(db, job, job.fiscal_snapshot, client, document, pdf);
      return 'resent' as const;
    }

    const config = getFactPtConfig(job.source_type, job.environment);
    if (config.credentialSlot !== job.series_code.slice(-1)) {
      throw new Error('A série da fila não coincide com a origem do pagamento.');
    }
    const client = new FactPtClient(config);
    const fiscal = await resolveFiscalSnapshot(db, job, client);
    if (await holdPreviousYearPayment(db, job, fiscal)) return 'needs_data' as const;
    const decision = decideFactPtDocument(fiscal);
    if (decision.type === 'needs_data') {
      const { error: needsDataError } = await db
        .from('factpt_documents')
        .update({
          status: 'needs_data',
          last_error_code: decision.reason,
          last_error: factPtNeedsDataMessage(decision),
          processing_started_at: null,
        })
        .eq('id', job.id);
      if (needsDataError) throw needsDataError;
      return 'needs_data' as const;
    }

    if (!job.approved_at) {
      const manual = await findManualDuplicate(db, job, fiscal, client);
      if (manual) {
        const { error: holdError } = await db
          .from('factpt_documents')
          .update({
            status: 'awaiting_approval',
            last_error_code: 'possible_manual_duplicate',
            last_error:
              `A ${manual} já foi emitida à mão na FACT.pt para esta pessoa com o mesmo valor. `
              + 'Se for a fatura deste pagamento, não aprove; se for outro pagamento, prepare e aprove.',
            processing_started_at: null,
          })
          .eq('id', job.id);
        if (holdError) throw holdError;
        return 'needs_data' as const;
      }
    }

    const remoteClient = decision.type === 'invoice_receipt'
      ? await resolveRemoteClient(db, job, fiscal, client)
      : null;
    const built = buildFactPtDocument(fiscal, remoteClient?.remoteId);
    const { error: payloadError } = await db
      .from('factpt_documents')
      .update({
        document_type: built.type,
        document_payload: built.payload,
        client_cache_id: remoteClient?.cacheId || null,
        client_action: remoteClient?.action || 'final_consumer',
      })
      .eq('id', job.id);
    if (payloadError) throw payloadError;

    if (await returnWhenYearChanged(db, job, fiscal)) return 'deferred' as const;

    emissionAttempted = true;
    const response = built.type === 'invoice_receipt'
      ? await client.createInvoiceReceipt(built.payload)
      : await client.createSimplifiedInvoice(built.payload);
    const document = createdDocumentData(response);
    documentIssued = true;

    const { error: issuedError } = await db
      .from('factpt_documents')
      .update({
        status: 'issued',
        factpt_document_id: document.id,
        factpt_number: document.number,
        permanent_url: document.permanentUrl,
        factpt_response: response,
        issued_at: new Date().toISOString(),
        last_error: null,
        last_error_code: null,
        processing_started_at: null,
      })
      .eq('id', job.id);
    if (issuedError) throw issuedError;
    documentPersisted = true;

    const pdf = await readOfficialNumber(db, job, client, document);
    if (!await recordIssuedNumber(db, job, document.number)) return 'failed' as const;

    await sendIssuedDocumentEmail(
      db,
      job,
      fiscal,
      client,
      { ...document, type: built.type },
      pdf,
    );
    return 'emailed' as const;
  } catch (error) {
    return updateFailure(db, job, error, {
      emissionAttempted,
      documentIssued,
      documentPersisted,
    });
  }
}

export async function prepareFactPtDocumentForReview(
  documentId: string,
  db: SupabaseClient | null = supabaseServer,
): Promise<FactPtReviewPreview> {
  if (!db) throw new Error('Supabase service role não configurado.');

  const { data, error } = await db
    .from('factpt_documents')
    .select('*')
    .eq('id', documentId)
    .single();
  if (error || !data) {
    throw error || new Error('Documento fiscal não encontrado.');
  }
  const job = data as FactPtJob;
  if (!['awaiting_approval', 'needs_data'].includes(job.status)) {
    throw new Error(
      'Apenas documentos por validar ou com dados em falta podem ser preparados.',
    );
  }

  const config = getFactPtConfig(job.source_type, job.environment);
  if (config.credentialSlot !== job.series_code.slice(-1)) {
    throw new Error('A série da fila não coincide com a origem do pagamento.');
  }

  const client = new FactPtClient(config);
  let fiscal = await resolveFiscalSnapshot(db, job, client);
  if (job.environment === 'production' && isFromPreviousYear(fiscal.paidAt)) {
    // Held before its bank movement was linked: the movement may show this year.
    const source = await loadFactPtSourceSnapshot(db as never, job.source_type, job.source_id, job.source_table);
    if (isFromPreviousYear(source.paymentDate)) throw new Error(PREVIOUS_YEAR_MESSAGE);
    fiscal = { ...fiscal, paidAt: source.paymentDate };
    const { error: dateError } = await db
      .from('factpt_documents').update({ fiscal_snapshot: fiscal }).eq('id', job.id);
    if (dateError) throw dateError;
  }
  const decision = decideFactPtDocument(fiscal);
  if (decision.type === 'needs_data') {
    const { error: updateError } = await db
      .from('factpt_documents')
      .update({
        status: 'needs_data',
        document_type: null,
        review_prepared_at: null,
        last_error_code: decision.reason,
        last_error: factPtNeedsDataMessage(decision),
        processing_started_at: null,
      })
      .eq('id', job.id);
    if (updateError) throw updateError;
    return reviewPreview(job, fiscal, decision, null, null);
  }

  const clientReview = await resolveReviewClient(
    db,
    job,
    fiscal,
    decision,
    client,
  );
  fiscal = clientReview.fiscal;
  const preparedAt = new Date().toISOString();
  const { error: updateError } = await db
    .from('factpt_documents')
    .update({
      status: 'awaiting_approval',
      document_type: decision.type,
      review_prepared_at: preparedAt,
      approved_at: null,
      approved_by: null,
      approved_snapshot_hash: null,
      last_error_code: null,
      last_error: null,
      processing_started_at: null,
    })
    .eq('id', job.id);
  if (updateError) throw updateError;
  return reviewPreview(
    job,
    fiscal,
    decision,
    preparedAt,
    clientReview.resolution,
  );
}

export async function approveFactPtDocument(
  documentId: string,
  approvedBy: string,
  confirmProduction = false,
  db: SupabaseClient | null = supabaseServer,
) {
  if (!db) throw new Error('Supabase service role não configurado.');
  if (!approvedBy.trim()) throw new Error('O administrador aprovador é obrigatório.');

  const { data, error } = await db
    .from('factpt_documents')
    .select('id, environment, source_type, status, review_prepared_at, fiscal_snapshot')
    .eq('id', documentId)
    .single();
  if (error || !data) {
    throw error || new Error('Documento fiscal não encontrado.');
  }
  if (data.status !== 'awaiting_approval') {
    throw new Error('O documento não está a aguardar aprovação.');
  }
  if (!data.review_prepared_at || !hasStoredFiscalSnapshot(data.fiscal_snapshot)) {
    throw new Error('Prepare e valide os dados da fatura antes de aprovar.');
  }
  if (
    data.environment === 'production'
    && (
      !['pilgrimage', 'donation', 'quota', 'store'].includes(data.source_type)
      || !isFactPtProductionEnabled()
    )
  ) {
    throw new Error('A origem não está autorizada na FACT.pt de produção.');
  }
  if (data.environment === 'production' && !confirmProduction) {
    throw new Error(
      'A aprovação de produção exige confirmação explícita da emissão real.',
    );
  }

  const decision = decideFactPtDocument(data.fiscal_snapshot);
  if (decision.type === 'needs_data') {
    throw new Error(
      `Os dados fiscais deixaram de estar válidos: ${
        decision.missingFields?.join(', ') || decision.reason
      }.`,
    );
  }

  const approvedAt = new Date().toISOString();
  const approvedSnapshotHash = fiscalSnapshotHash(data.fiscal_snapshot);
  const { data: approved, error: updateError } = await db
    .from('factpt_documents')
    .update({
      status: 'pending',
      approved_at: approvedAt,
      approved_by: approvedBy,
      approved_snapshot_hash: approvedSnapshotHash,
      next_attempt_at: approvedAt,
      processing_started_at: null,
      last_error_code: null,
      last_error: null,
    })
    .eq('id', documentId)
    .eq('status', 'awaiting_approval')
    .select('id, status, approved_at, approved_snapshot_hash')
    .single();
  if (updateError || !approved) {
    throw updateError || new Error('O documento já não aguarda aprovação.');
  }
  return approved;
}

export async function processFactPtQueue(
  environment: FactPtEnvironment = 'sandbox',
  limit = 5,
  db: SupabaseClient | null = supabaseServer,
): Promise<FactPtQueueResult> {
  if (!db) throw new Error('Supabase service role não configurado.');
  if (environment === 'production') {
    if (!isFactPtProductionEnabled()) {
      return {
        claimed: 0,
        issued: 0,
        emailed: 0,
        needsData: 0,
        failed: 0,
        deferred: 0,
      };
    }
    const { data: settings, error: settingsError } = await db
      .from('factpt_settings')
      .select('auto_enabled, production_pilgrimages_only, production_donations_enabled, production_quotas_enabled, production_store_enabled')
      .eq('environment', 'production')
      .maybeSingle();
    if (settingsError) throw settingsError;
    if (
      !settings?.auto_enabled
      || (
        !settings.production_pilgrimages_only
        && !settings.production_donations_enabled
        && !settings.production_quotas_enabled
        && !settings.production_store_enabled
      )
    ) {
      return {
        claimed: 0,
        issued: 0,
        emailed: 0,
        needsData: 0,
        failed: 0,
        deferred: 0,
      };
    }
  }

  const safeLimit = Math.max(1, Math.min(10, Math.floor(limit)));
  const { data, error } = await db.rpc('claim_factpt_documents', {
    p_limit: safeLimit,
    p_stale_after_seconds: 900,
    p_environment: environment,
  });
  if (error) throw error;

  const jobs = (data || []) as FactPtJob[];
  const result: FactPtQueueResult = {
    claimed: jobs.length,
    issued: 0,
    emailed: 0,
    needsData: 0,
    failed: 0,
    deferred: 0,
  };
  for (const job of jobs) {
    const outcome = await processJob(db, job);
    if (outcome === 'emailed') {
      result.issued += 1;
      result.emailed += 1;
    } else if (outcome === 'resent') {
      result.emailed += 1;
    } else if (outcome === 'needs_data') {
      result.needsData += 1;
    } else if (outcome === 'deferred') {
      result.deferred += 1;
    } else {
      result.failed += 1;
    }
  }
  return result;
}

export async function resendFactPtDocument(
  documentId: string,
  db: SupabaseClient | null = supabaseServer,
) {
  if (!db) throw new Error('Supabase service role não configurado.');
  const { data, error } = await db
    .from('factpt_documents')
    .select('*')
    .eq('id', documentId)
    .single();
  if (error || !data) throw error || new Error('Documento não encontrado.');
  const job = data as FactPtJob;
  if (!job.factpt_document_id || !job.factpt_number || !job.issued_at) {
    throw new Error('O documento ainda não foi emitido na FACT.pt.');
  }
  if (!hasStoredFiscalSnapshot(job.fiscal_snapshot)) {
    throw new Error('Snapshot fiscal indisponível para reenviar o documento.');
  }

  await db
    .from('factpt_documents')
    .update({
      email_attempt_count: Number(data.email_attempt_count || 0) + 1,
      email_last_error: null,
    })
    .eq('id', documentId);
  const client = new FactPtClient(
    getFactPtConfig(job.source_type, job.environment),
  );
  try {
    await sendIssuedDocumentEmail(
      db,
      job,
      job.fiscal_snapshot,
      client,
      {
        id: job.factpt_document_id,
        number: job.factpt_number,
        permanentUrl: job.permanent_url,
        type: job.document_type || 'invoice_receipt',
      },
      undefined,
      `factpt-${job.id}-manual-${randomUUID()}`,
    );
  } catch (emailError) {
    await db
      .from('factpt_documents')
      .update({
        status: 'email_failed',
        email_last_error: serializeError(emailError),
      })
      .eq('id', documentId);
    throw emailError;
  }
}
