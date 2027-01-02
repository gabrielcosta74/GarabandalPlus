import { requireLedgerReader } from '../../../../../lib/ledger/readers';
import {
  db,
  getMontepioAccount,
  isMissingTableError,
  readAll,
  type LedgerMovement,
} from '../../../../../lib/ledger/server';
import { bankLiveConfigured, loadBankLive } from '../../../../../lib/ledger/bank-live';
import { partState, splitPartsOf, type SplitPart } from '../../../../../lib/ledger/split';
import { loadTerminalCloses } from '../../../../../lib/ledger/terminal-close-server';
import { loadSalaryNames } from '../../../../../lib/ledger/salary-server';
import { documentedMovementIds, documentsByMovement } from '../../../../../lib/ledger/files';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const SELECT = [
  'id', 'period', 'booking_date', 'value_date', 'description_raw', 'amount', 'balance_after',
  'parsed_kind', 'category_code', 'counterparty_name', 'needs_document', 'paper_document',
  'status', 'ignore_reason', 'notes', 'reviewed_by', 'reviewed_at', 'raw',
].join(', ');

async function bankConnection() {
  const account = await getMontepioAccount();
  if (!account) return null;
  const { data, error } = await db().from('bank_connections')
    .select('last_synced_at, last_attempt_at, next_attempt_at, manual_blocked_until, last_error_code, last_balance, balance_checked_at, balance_limited_until, valid_until')
    .eq('account_id', account.id).maybeSingle();
  if (error) {
    if (isMissingTableError(error)) return null;
    throw error;
  }
  if (!data) return null;
  // Absent before its migration: the option then simply stays off.
  const { data: issuing } = await db().from('bank_accounts').select('app_donation_fr_from').eq('id', account.id).maybeSingle();
  return {
    donationIssueFrom: (issuing?.app_donation_fr_from as string | null | undefined) ?? null,
    fetchedAt: data.last_synced_at,
    nextRefreshAt: data.next_attempt_at,
    rateLimited: data.last_error_code === 'ASPSP_RATE_LIMIT_EXCEEDED',
    balanceLimited: !!data.balance_limited_until && Date.parse(data.balance_limited_until) > Date.now(),
    validUntil: data.valid_until,
    balance: data.last_balance === null ? null : Number(data.last_balance),
    balanceCheckedAt: data.balance_checked_at,
    lastErrorCode: data.last_error_code,
    lastAttemptAt: data.last_attempt_at,
    manualBlockedUntil: data.manual_blocked_until && Date.parse(data.manual_blocked_until) > Date.now() ? data.manual_blocked_until : null,
  };
}

/** Movements of one month (default: the latest month with movements). */
export async function GET(req: Request) {
  const access = await requireLedgerReader(req);
  if (!access.ok) return access.response;

  try {
    const url = new URL(req.url);
    // Every movement, page by page: balances and counters are wrong if one is left out.
    type PeriodRow = { id: string; period: string; status: string; amount: number; needs_document: boolean; paper_document: boolean };
    let periodRows: PeriodRow[] = [];
    let periodError: { code?: string; message: string } | null = null;
    try {
      periodRows = await readAll<PeriodRow>((from, to) => db()
        .from('bank_transactions')
        .select('id, period, status, amount, needs_document, paper_document')
        .order('period', { ascending: false }).order('id')
        .range(from, to));
    } catch (readError) {
      periodError = readError as { code?: string; message: string };
    }
    if (periodError) {
      if (isMissingTableError(periodError)) {
        // No ledger tables yet: show the account straight from the bank (read-only).
        if (bankLiveConfigured()) {
          try {
            const live = await loadBankLive({ force: access.role === 'admin' && url.searchParams.get('refresh') === '1' });
            return Response.json({ dbReady: false, source: 'bank', bank: { fetchedAt: live.fetchedAt, nextRefreshAt: live.nextRefreshAt, rateLimited: live.rateLimited, balanceLimited: live.balanceLimited, validUntil: live.validUntil, balance: live.balance }, movements: live.movements });
          } catch (bankError) {
            const message = bankError instanceof Error ? bankError.message : 'Erro no banco.';
            return Response.json({ dbReady: false, source: 'bank', bankError: message, movements: [] });
          }
        }
        return Response.json({ dbReady: false, periods: [], movements: [] });
      }
      throw periodError;
    }
    const periods = [...new Set((periodRows || []).map(row => row.period as string))];
    // Through every file link, not only the old "main movement" column.
    const withDocument = await documentedMovementIds();
    const openByPeriod: Record<string, number> = {};
    (periodRows || []).forEach(row => {
      const open = row.status === 'unreviewed' || row.status === 'suggested';
      const noDocument = row.status === 'reconciled' && Number(row.amount) < 0 && row.needs_document && !row.paper_document && !withDocument.has(row.id);
      if (open || noDocument) openByPeriod[row.period] = (openByPeriod[row.period] || 0) + 1;
    });
    const bank = await bankConnection();
    const requested = url.searchParams.get('period');
    const period = requested && /^\d{4}-\d{2}$/.test(requested) ? requested : periods[0];

    // The bank sends no balance per line. Worked back from today's balance it
    // matched the admin's statement to the cent for every month checked.
    const cents = (value: unknown) => Math.round(Number(value) * 100);
    const monthBalance = bank?.balance === null || bank?.balance === undefined || !period ? null : (() => {
      const later = (periodRows || []).filter(row => row.period > period).reduce((sum, row) => sum + cents(row.amount), 0);
      const within = (periodRows || []).filter(row => row.period === period).reduce((sum, row) => sum + cents(row.amount), 0);
      const closing = cents(bank.balance) - later;
      return { opening: (closing - within) / 100, closing: closing / 100, asOf: bank.balanceCheckedAt, current: period === periods[0] };
    })();
    if (!period) return Response.json({ dbReady: true, periods: [], movements: [], period: null, bank });

    const { data, error } = await db()
      .from('bank_transactions')
      .select(SELECT)
      .eq('period', period)
      .order('booking_date', { ascending: true })
      .order('created_at', { ascending: true });
    if (error) throw error;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- row shape comes from the SELECT list above
    const rows = (data || []) as unknown as Record<string, any>[];
    const ids = rows.map(row => row.id as string);

    const [links, documents, closed, closedMonths, closes, salaryNames] = await Promise.all([
      ids.length
        ? db().from('bank_transaction_links').select('bank_transaction_id, target_type, target_id, amount, label, method').in('bank_transaction_id', ids)
        : Promise.resolve({ data: [], error: null }),
      documentsByMovement(ids),
      db().from('ledger_periods').select('status, closed_by, closed_at').eq('period', period).maybeSingle(),
      db().from('ledger_periods').select('period').eq('status', 'closed'),
      // The month must open even if this extra reading fails.
      loadTerminalCloses(rows.filter(row => row.parsed_kind === 'tpa_close' && row.status !== 'ignored') as Parameters<typeof loadTerminalCloses>[0])
        .catch(closeError => {
          console.error('Contabilidade: falhou a leitura dos fechos MB WAY / Multibanco', closeError);
          return new Map() as Awaited<ReturnType<typeof loadTerminalCloses>>;
        }),
      loadSalaryNames().catch(nameError => {
        console.error('Contabilidade: falhou a leitura dos nomes dos salários', nameError);
        return new Map<string, string>();
      }),
    ]);

    // One transfer that paid two things has its own shape in the UI.
    const splits = new Map<string, SplitPart[]>();
    for (const id of ids) {
      const parts = splitPartsOf((links.data || []).filter(link => link.bank_transaction_id === id));
      if (parts) splits.set(id, parts);
    }

    const invoiceRefs = new Map<string, string[]>();
    const invoiceFromApp = new Set<string>();
    const linkedPayments = new Map<string, string>();
    const linkedPaymentLabels = new Map<string, string>();
    const linkedDonations = new Set<string>();
    const agreements = new Map<string, { id: string; label: string | null }>();
    (links.data || []).forEach((link: { bank_transaction_id: string; target_type: string; target_id: string | null; label: string | null; method?: string }) => {
      if (link.target_type === 'agreement' && link.target_id) agreements.set(link.bank_transaction_id, { id: link.target_id, label: link.label });
      if ((link.target_type === 'pilgrimage_payment' || link.target_type === 'donation') && link.target_id && !splits.has(link.bank_transaction_id)) {
        linkedPayments.set(link.bank_transaction_id, link.target_id);
        if (link.target_type === 'donation') linkedDonations.add(link.bank_transaction_id);
        if (link.label) linkedPaymentLabels.set(link.bank_transaction_id, link.label);
      }
      if (link.target_type !== 'factpt_document' || !link.label) return;
      invoiceRefs.set(link.bank_transaction_id, [...(invoiceRefs.get(link.bank_transaction_id) || []), link.label]);
      if (link.method === 'rule') invoiceFromApp.add(link.bank_transaction_id);
    });
    // FR the app already issued for the site payment a movement is linked to.
    const linkedPaymentIds = [...new Set([...linkedPayments.values(), ...[...splits.values()].flat().map(part => part.targetId)])];
    const appInvoiceByPayment = new Map<string, { number: string | null; status: string }>();
    if (linkedPaymentIds.length) {
      const { data: appDocs, error: appDocsError } = await db().from('factpt_documents')
        .select('source_id, factpt_number, status')
        .eq('environment', 'production').in('source_table', ['pilgrimage_payments', 'donations', 'pagamentos_quotas'])
        .in('source_id', linkedPaymentIds);
      if (appDocsError) throw appDocsError;
      (appDocs || []).forEach(doc => {
        appInvoiceByPayment.set(String(doc.source_id), { number: doc.factpt_number, status: doc.status });
      });
    }
    const documentCount = new Map<string, number>();
    Object.entries(documents).forEach(([movementId, names]) => documentCount.set(movementId, names.length));

    const movements: LedgerMovement[] = rows.map(row => ({
      id: row.id,
      period: row.period,
      bookingDate: row.booking_date,
      valueDate: row.value_date,
      description: row.description_raw,
      amount: Number(row.amount),
      balanceAfter: row.balance_after === null ? null : Number(row.balance_after),
      kind: row.parsed_kind,
      categoryCode: row.category_code,
      suggestedCategoryCode: row.category_code || (row.parsed_kind === 'tpa_close' ? 'fecho_tpa' : row.raw?.suggested_category) || null,
      counterpartyName: (Number(row.amount) < 0 && salaryNames.get(row.counterparty_name)) || row.counterparty_name,
      needsDocument: row.needs_document,
      paperDocument: row.paper_document,
      documentCount: documentCount.get(row.id) || 0,
      invoiceRefs: invoiceRefs.get(row.id) || [],
      invoiceFromApp: invoiceFromApp.has(row.id),
      linkedPaymentId: linkedPayments.get(row.id) || null,
      linkedPaymentLabel: linkedPaymentLabels.get(row.id) || null,
      split: splits.get(row.id)?.map(part => {
        const doc = appInvoiceByPayment.get(part.targetId);
        return { ...part, ...partState(doc ? { factpt_number: doc.number, status: doc.status } : null) };
      }) ?? null,
      close: closes.get(row.id) ?? null,
      agreementId: agreements.get(row.id)?.id ?? null,
      agreementLabel: agreements.get(row.id)?.label ?? null,
      linkedPaymentKind: linkedPayments.has(row.id) ? (linkedDonations.has(row.id) ? 'donation' : 'pilgrimage') : null,
      appInvoiceRef: (() => {
        const paymentId = linkedPayments.get(row.id);
        const doc = paymentId ? appInvoiceByPayment.get(paymentId) : null;
        return doc && ['issued', 'email_failed'].includes(doc.status) ? doc.number : null;
      })(),
      appInvoiceState: (() => {
        const paymentId = linkedPayments.get(row.id);
        const doc = paymentId ? appInvoiceByPayment.get(paymentId) : null;
        if (!doc) return null;
        if (doc.number && ['issued', 'email_failed'].includes(doc.status)) return 'issued';
        return ['failed', 'needs_data'].includes(doc.status) ? 'failed' : 'processing';
      })(),
      suggestion: row.raw?.suggestion && typeof row.raw.suggestion === 'object' ? {
        confidence: String(row.raw.suggestion.confidence || ''),
        reason: String(row.raw.suggestion.reason || ''),
        invoiceRef: row.raw.suggestion.invoiceRef ? String(row.raw.suggestion.invoiceRef) : null,
        invoiceRefs: Array.isArray(row.raw.suggestion.invoiceRefs) ? row.raw.suggestion.invoiceRefs.map(String) : [],
      } : null,
      status: row.status,
      ignoreReason: row.ignore_reason,
      notes: row.notes,
      reviewedBy: row.reviewed_by,
      reviewedAt: row.reviewed_at,
    }));

    return Response.json({
      dbReady: true,
      period,
      periods,
      closed: closed.data?.status === 'closed' ? closed.data : null,
      bank,
      openByPeriod,
      closedPeriods: (closedMonths.data || []).map(row => row.period as string),
      monthBalance,
      movements,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Não foi possível carregar os movimentos.';
    return Response.json({ error: message }, { status: 500 });
  }
}
