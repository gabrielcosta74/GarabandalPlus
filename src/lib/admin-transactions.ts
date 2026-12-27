import type { MonthlyTransactionInfo } from './donation-monthly-transactions';
import type { PaymentMethodInfo, PaymentMethodKey } from './payment-method';

export type FactptDocumentSummary = {
  id: string;
  environment: 'sandbox' | 'production';
  status: 'awaiting_approval' | 'pending' | 'needs_data' | 'processing' | 'issued' | 'failed' | 'email_failed';
  series_code: string;
  document_type: 'invoice_receipt' | 'simplified_invoice' | null;
  client_action: 'reused' | 'created' | 'updated' | 'final_consumer' | null;
  factpt_number: string | null;
  permanent_url: string | null;
  last_error: string | null;
  issued_at: string | null;
  email_sent_at: string | null;
  review_prepared_at: string | null;
  approved_at: string | null;
  amount: number | null;
  payment_method: string | null;
  comments: string | null;
  fiscal_snapshot: {
    total?: number;
    currency?: string;
    paymentMethod?: string;
    reference?: string;
    customer?: {
      name?: string;
      email?: string;
      nif?: string | null;
      address?: string | null;
      postalCode?: string | null;
      city?: string | null;
      country?: string | null;
    };
    lines?: Array<{ reference?: string; description?: string; quantity?: number; unitPriceNet?: number; taxRate?: number }>;
  } | null;
};

export type TransactionCategory = 'pilgrimage' | 'donation' | 'quota' | 'shop';

/** Uma linha de `/api/admin/transactions/consolidated`. */
export type AdminTransaction = {
  id: string;
  category: TransactionCategory;
  reference: string;
  amount: number;
  currency: string;
  customer_name: string | null;
  customer_email: string | null;
  customer_nif?: string | null;
  customer_address?: string | null;
  customer_city?: string | null;
  customer_zip?: string | null;
  customer_country?: string | null;
  status: string;
  /** O que ficou gravado, tal e qual. Para mostrar, usar `payment_method`. */
  method: string | null;
  payment_method: PaymentMethodInfo;
  provider: string | null;
  created_at: string;
  proof_url?: string;
  notes?: string;
  details_link: string;
  items?: Array<{ name: string; qty: number; price: number; total: number }>;
  /** Descrição concreta: qual peregrinação, que artigos, que quota. */
  subject?: string | null;
  /** Detalhe secundário (ex.: Sinal, Prestação, nº de artigos). */
  subject_detail?: string | null;
  /** Referência que enviamos ao gateway (orderRef). */
  external_reference?: string | null;
  gateway_transaction_id?: string | null;
  payment_token?: string | null;
  processing_fee_amount?: number | null;
  /** Total cobrado no gateway (base + taxa), quando difere do valor base. */
  charged_amount?: number | null;
  /** A data é o período que o pagamento cobre, não o dia em que entrou. */
  date_is_approximate?: boolean;
  /** Texto que aparece no backoffice da Reduniq. */
  gateway_description?: string | null;
  factpt_document?: FactptDocumentSummary | null;
  legacy_invoice_sent_at?: string | null;
  manual_fiscal_record?: boolean;
  /** Só nos pagamentos de donativos mensais. */
  monthly?: MonthlyTransactionInfo | null;
};

export const CATEGORY_LABELS: Record<TransactionCategory, string> = {
  pilgrimage: 'Peregrinações', donation: 'Donativos', quota: 'Quotas', shop: 'Loja',
};

export type Tone = 'normal' | 'muted' | 'waiting' | 'problem';

export function paymentGroup(status: string): 'paid' | 'pending' | 'failed' {
  const value = String(status || '').toLowerCase();
  if (['paid', 'pago', 'verified', 'succeeded'].includes(value)) return 'paid';
  return ['pending', 'pendente', 'verifying', 'pending_verification'].includes(value) ? 'pending' : 'failed';
}

export function paymentState(status: string): { label: string; tone: Tone } {
  const group = paymentGroup(status);
  if (group === 'paid') return { label: 'Pago', tone: 'muted' };
  if (group === 'pending') return { label: 'Por confirmar', tone: 'waiting' };
  // Quase sempre alguém que saiu a meio: não há nada para o admin resolver, por isso não vai a vermelho.
  return { label: /^cancell?ed$|^cancelad/i.test(status) ? 'Cancelado' : 'Não foi pago', tone: 'muted' };
}

/** A fatura em duas linhas: o essencial e o que falta. */
export function invoiceState(transaction: Pick<AdminTransaction, 'status' | 'factpt_document' | 'manual_fiscal_record' | 'legacy_invoice_sent_at'>): { label: string; note: string; tone: Tone } {
  const document = transaction.factpt_document;
  if (!document) {
    if (transaction.manual_fiscal_record || transaction.legacy_invoice_sent_at) return { label: 'Emitida à mão', note: '', tone: 'muted' };
    const group = paymentGroup(transaction.status);
    if (group === 'pending') return { label: 'Por emitir', note: 'Depois de confirmar', tone: 'muted' };
    return { label: 'Sem fatura', note: '', tone: 'muted' };
  }
  const number = document.factpt_number || 'Emitida';
  switch (document.status) {
    case 'issued': return { label: number, note: document.environment === 'sandbox' ? 'Fatura de teste' : document.email_sent_at ? 'Enviada por email' : 'Sem email enviado', tone: 'normal' };
    case 'email_failed': return { label: number, note: 'O email não seguiu', tone: 'problem' };
    case 'failed': return { label: 'Erro na emissão', note: 'É preciso repetir', tone: 'problem' };
    case 'needs_data': return { label: 'Faltam dados', note: 'É preciso completar', tone: 'problem' };
    case 'awaiting_approval': return { label: 'Por aprovar', note: 'À tua espera', tone: 'waiting' };
    default: return { label: 'A emitir', note: 'Sai sozinha', tone: 'muted' };
  }
}

/** Faturas que não se resolvem sem alguém. */
export const invoiceNeedsWork = (transaction: AdminTransaction) =>
  ['failed', 'needs_data', 'email_failed', 'awaiting_approval'].includes(transaction.factpt_document?.status ?? '');

/** A segunda linha de cada pessoa: o que pagou. */
export function whatWasPaid(transaction: Pick<AdminTransaction, 'category' | 'subject' | 'subject_detail' | 'monthly' | 'items'>) {
  const { category, subject, subject_detail: detail, monthly } = transaction;
  if (category === 'donation') {
    const base = /casa do apostolado/i.test(subject ?? '') ? 'Donativo para a Casa do Apostolado' : 'Donativo';
    return monthly ? `${base}, ${monthly.monthNumber}.º mês` : base;
  }
  if (category === 'shop') return `Loja, ${subject ?? 'encomenda'}`;
  // Primeiro o tipo: o nome da viagem é comprido e pode ser cortado.
  if (category === 'pilgrimage' && detail && subject) return `${detail}, ${subject.replace(/^Peregrinação/, 'peregrinação')}`;
  return subject ?? 'Pagamento';
}

export type DatePreset = 'today' | 'last7' | 'last30' | 'this_month' | 'last_month' | 'this_year' | 'all' | 'custom';
export type TransactionView = 'all' | 'monthly' | 'pending' | 'invoices' | 'failed';

export type TransactionFilters = {
  view: TransactionView;
  category: 'all' | TransactionCategory;
  /** «Cartão» inclui Visa e Mastercard. */
  method: 'all' | PaymentMethodKey;
  nif: 'all' | 'with_nif' | 'without_nif';
  fiscalStatus: 'all' | 'manual' | 'unregistered' | FactptDocumentSummary['status'];
  fiscalSeries: string;
  search: string;
  datePreset: DatePreset;
  /** YYYY-MM-DD, só com `datePreset: 'custom'`. */
  dateFrom: string;
  dateTo: string;
  /** Quotas antigas pagas adiantadas têm data de 1 de janeiro do ano que cobrem. */
  includeFuture: boolean;
};

export const DEFAULT_FILTERS: TransactionFilters = {
  view: 'all', category: 'all', method: 'all', nif: 'all', fiscalStatus: 'all', fiscalSeries: 'all', search: '',
  datePreset: 'this_month', dateFrom: '', dateTo: '', includeFuture: false,
};

const startOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate());
const endOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate(), 23, 59, 59, 999);
const daysAgo = (now: Date, days: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - days);
const typedDate = (value: string) => {
  const date = value ? new Date(`${value}T00:00:00`) : null;
  return date && !Number.isNaN(date.getTime()) ? date : null;
};

export function dateRange(filters: Pick<TransactionFilters, 'datePreset' | 'dateFrom' | 'dateTo' | 'includeFuture'>, now = new Date()): { from: Date | null; to: Date | null } {
  const today = endOfDay(now);
  const year = now.getFullYear(), month = now.getMonth();
  const from = typedDate(filters.dateFrom), to = typedDate(filters.dateTo);
  const range = {
    today: { from: startOfDay(now), to: today },
    last7: { from: daysAgo(now, 6), to: today },
    last30: { from: daysAgo(now, 29), to: today },
    this_month: { from: new Date(year, month, 1), to: today },
    last_month: { from: new Date(year, month - 1, 1), to: endOfDay(new Date(year, month, 0)) },
    this_year: { from: new Date(year, 0, 1), to: today },
    all: { from: null, to: null },
    custom: { from, to: to && endOfDay(to) },
  }[filters.datePreset];
  return filters.includeFuture || (range.to && range.to <= today) ? range : { ...range, to: today };
}

export function inPeriod(transaction: Pick<AdminTransaction, 'created_at'>, { from, to }: { from: Date | null; to: Date | null }) {
  const time = Date.parse(transaction.created_at);
  return Number.isFinite(time) && (!from || time >= from.getTime()) && (!to || time <= to.getTime());
}

const CARDS: PaymentMethodKey[] = ['card', 'visa', 'mastercard'];

/** Pesquisa e filtros, sem o período nem o separador. */
export function matchesFilters(transaction: AdminTransaction, filters: TransactionFilters) {
  if (filters.category !== 'all' && transaction.category !== filters.category) return false;
  const method = transaction.payment_method.key;
  if (filters.method !== 'all' && method !== filters.method && !(filters.method === 'card' && CARDS.includes(method))) return false;
  if (filters.nif !== 'all' && Boolean(transaction.customer_nif?.trim()) !== (filters.nif === 'with_nif')) return false;
  const document = transaction.factpt_document;
  if (filters.fiscalStatus !== 'all') {
    const status = document?.status ?? (transaction.manual_fiscal_record || transaction.legacy_invoice_sent_at ? 'manual' : 'unregistered');
    if (status !== filters.fiscalStatus) return false;
  }
  if (filters.fiscalSeries !== 'all' && !document?.series_code.endsWith(filters.fiscalSeries)) return false;

  const search = filters.search.trim().toLowerCase();
  return !search || [
    transaction.customer_name, transaction.customer_email, transaction.customer_nif, transaction.subject, transaction.gateway_description,
    transaction.reference, transaction.external_reference, transaction.gateway_transaction_id, transaction.payment_token,
    transaction.payment_method.label, transaction.monthly?.card, document?.factpt_number, document?.series_code,
  ].some((value) => value?.toLowerCase().includes(search));
}

/** O que está por resolver não deixa de o estar quando o mês muda. */
export const ignoresPeriod = (view: TransactionView) => view === 'pending' || view === 'invoices';

export function inView(transaction: AdminTransaction, view: TransactionView) {
  const group = paymentGroup(transaction.status);
  switch (view) {
    case 'monthly': return Boolean(transaction.monthly);
    case 'pending': return group === 'pending';
    case 'invoices': return invoiceNeedsWork(transaction);
    case 'failed': return group === 'failed';
    default: return group !== 'failed';
  }
}

/** Dinheiro que entrou, em cêntimos para não somar erros de arredondamento. */
export function received(transactions: AdminTransaction[]) {
  const cents: Record<TransactionCategory, number> = { pilgrimage: 0, donation: 0, quota: 0, shop: 0 };
  for (const transaction of transactions) {
    if (paymentGroup(transaction.status) === 'paid') cents[transaction.category] += Math.round(transaction.amount * 100);
  }
  return { total: Object.values(cents).reduce((sum, value) => sum + value, 0) / 100, byCategory: cents };
}
