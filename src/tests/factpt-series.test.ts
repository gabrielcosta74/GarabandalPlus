import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ email: vi.fn(), notify: vi.fn(), create: vi.fn(), filename: '' }));
vi.mock('../lib/email', () => ({ sendFactPtFiscalDocumentEmail: mocks.email }));
vi.mock('../lib/admin-notifications', () => ({ createAdminNotification: mocks.notify }));
vi.mock('../lib/factpt/client', async (original) => ({
  ...await original<typeof import('../lib/factpt/client')>(),
  FactPtClient: class {
    listTaxes = async () => [{ id: 1, name: 'Isento', value: '0' }];
    findProductsByReference = async () => [];
    findOrCreateClient = async () => ({ client: { id: 7 }, created: false, updated: false });
    createInvoiceReceipt = mocks.create;
    downloadDocumentPdfResource = async () => ({ bytes: new Uint8Array([1]), filename: mocks.filename });
    downloadDocumentPdf = async () => new Uint8Array([1]);
  },
}));

import { processFactPtQueue } from '../lib/factpt/processor';
import { checkIssuedNumber, lisbonDate, nextSeriesYear, seriesState, type SeriesRow } from '../lib/factpt/series';
import { SeriesActionError, applySeriesAction, emissionNotice, notifySeriesChange } from '../lib/factpt/series-store';
import { loadByHandPayments, registerByHand } from '../lib/factpt/by-hand';
import { fakeSupabase } from './fake-supabase';

const row = (over: Partial<SeriesRow> = {}): SeriesRow => ({
  letter: 'D', year: 2026, activated_at: '2026-01-01T00:00:00Z', verified_at: '2026-01-01T00:00:00Z',
  first_number: null, problem_number: null, problem_at: null, ...over,
});
const at = (iso: string) => new Date(iso);

describe('the year of a series', () => {
  it('uses the Lisbon calendar', () => {
    expect(lisbonDate(at('2026-12-31T23:59:59Z'))).toBe('2026-12-31');
    expect(lisbonDate(at('2027-01-01T00:00:00Z'))).toBe('2027-01-01');
  });

  it('stops when the year turns, waits when changed early', () => {
    const context = { year: 2027, paused: false, first: null };
    expect(seriesState(row(), context)).toBe('stopped');
    expect(seriesState(row({ year: 2027 }), { ...context, year: 2026 })).toBe('scheduled');
    expect(seriesState(row({ year: 2027 }), { ...context, paused: true })).toBe('paused');
    expect(seriesState(row({ year: 2027 }), context)).toBe('on');
    // An old problem never hides that the year has to change.
    expect(seriesState(row({ problem_at: 'x' }), context)).toBe('stopped');
  });

  it('follows the first FR', () => {
    const fresh = row({ year: 2027, verified_at: null });
    const state = (first: Parameters<typeof seriesState>[1]['first']) => seriesState(fresh, { year: 2027, paused: false, first });
    expect(state(null)).toBe('first');
    expect(state({ status: 'processing', factpt_document_id: null })).toBe('checking');
    expect(state({ status: 'email_failed', factpt_document_id: '1', email_attempt_count: 1 })).toBe('checking');
    expect(state({ status: 'email_failed', factpt_document_id: '1', email_attempt_count: 5 })).toBe('stuck');
    expect(state({ status: 'failed', factpt_document_id: null })).toBe('stuck');
  });

  it('only offers the change from 15 December', () => {
    expect(nextSeriesYear({ year: 2026 }, '2026-12-14')).toBeNull();
    expect(nextSeriesYear({ year: 2026 }, '2026-12-15')).toBe(2027);
    expect(nextSeriesYear({ year: 2027 }, '2026-12-31')).toBeNull();
    expect(nextSeriesYear({ year: 2026 }, '2027-02-10')).toBe(2027);
  });

  it('compares numbers, not ids', () => {
    expect(checkIssuedNumber('2027D', 'FR 2027D/1')).toBe('right');
    expect(checkIssuedNumber('2027D', 'FR 2026D/1432')).toBe('wrong');
    expect(checkIssuedNumber('2027D', '88123')).toBe('unknown');
  });
});

describe('issuing in the new year', () => {
  const year = Number(lisbonDate().slice(0, 4));
  const code = `${year}D`;
  const document = (over = {}) => ({
    id: 'doc-1', environment: 'production', source_type: 'donation', source_table: 'donations', source_id: 'don-1',
    series_code: code, status: 'processing', attempt_count: 1, email_attempt_count: 0, approved_at: null,
    factpt_document_id: null, factpt_number: null, issued_at: null,
    fiscal_snapshot: {
      sourceType: 'donation', sourceId: 'don-1', paidAt: new Date().toISOString(), documentDate: '2020-01-01',
      total: 10, currency: 'EUR', paymentMethod: 'bank_transfer', language: 'pt',
      customer: { name: 'Ana Costa', email: 'ana@example.test', address: 'Rua 1', postalCode: '1000-001', city: 'Lisboa', country: 'pt' },
      lines: [{ reference: 'AAG-003', description: 'Doação', type: 'other', quantity: 1, unitPriceNet: 10, taxRate: 0, taxId: '1', unitId: 1 }],
    },
    ...over,
  });
  const run = async (doc: ReturnType<typeof document>, series: Partial<SeriesRow> = {}) => {
    const tables = {
      factpt_documents: [doc] as Record<string, unknown>[],
      factpt_series: [row({ year, verified_at: null, ...series })] as unknown as Record<string, unknown>[],
      factpt_settings: [{ environment: 'production', auto_enabled: true, production_donations_enabled: true }],
      factpt_clients: [],
    };
    const result = await processFactPtQueue('production', 5, fakeSupabase(tables, { claim_factpt_documents: () => [{ ...doc }] }));
    return { result, doc: tables.factpt_documents[0], series: tables.factpt_series[0] };
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv('FACTPT_PRODUCTION_ENABLED', 'true');
    vi.stubEnv('FACTPT_PRODUCTION_KEY_2026D', 'key');
    vi.stubEnv('FACTPT_PRODUCTION_UNIT_ID', '1');
    vi.stubEnv('FACTPT_PRODUCTION_ZERO_TAX_ID_2026D', '1');
    mocks.create.mockResolvedValue({ data: { id: 501 } });
    mocks.email.mockResolvedValue({ sent: true, messageId: 'm' });
    mocks.filename = `ASSOCI_FR_${year}0102_${code}_1.pdf`;
  });

  it('dates it today, sends it and proves the series', async () => {
    const { result, doc, series } = await run(document());
    expect(result).toMatchObject({ issued: 1, emailed: 1 });
    expect(mocks.create.mock.calls[0][0].document.date).toBe(lisbonDate());
    expect(doc).toMatchObject({ status: 'issued', factpt_number: `FR ${code}/1` });
    expect(series).toMatchObject({ first_number: `FR ${code}/1`, problem_at: null });
    expect(series.verified_at).toBeTruthy();
  });

  it('stops the series and keeps the email when the number is from another year', async () => {
    mocks.filename = `ASSOCI_FR_${year}0102_${year - 1}D_1432.pdf`;
    const { result, doc, series } = await run(document());
    expect(result).toMatchObject({ emailed: 0, failed: 1 });
    expect(mocks.email).not.toHaveBeenCalled();
    expect(doc).toMatchObject({ status: 'issued', last_error_code: 'wrong_series', factpt_number: `FR ${year - 1}D/1432` });
    expect(series).toMatchObject({ problem_number: `FR ${year - 1}D/1432`, verified_at: null });
    expect(series.problem_at).toBeTruthy();
    expect(mocks.notify).toHaveBeenCalledOnce();
  });

  it('never issues money received last year and confirmed now', async () => {
    const old = document();
    old.fiscal_snapshot.paidAt = `${year - 1}-12-31T23:50:00Z`;
    const { result, doc, series } = await run(old);
    expect(mocks.create).not.toHaveBeenCalled();
    expect(result).toMatchObject({ issued: 0, needsData: 1 });
    expect(doc).toMatchObject({ status: 'awaiting_approval', last_error_code: 'previous_year_payment' });
    expect(series).toMatchObject({ verified_at: null, problem_at: null });
  });

  it('never sends a date from one year to the series of another', async () => {
    const { result, doc } = await run(document({ series_code: `${year - 1}D` }));
    expect(mocks.create).not.toHaveBeenCalled();
    expect(result.deferred).toBe(1);
    expect(doc.status).toBe('pending');
  });

  it('leaves the series unproven when the number cannot be read', async () => {
    mocks.filename = 'document.pdf';
    const { series } = await run(document());
    expect(series).toMatchObject({ verified_at: null, problem_at: null });
  });

  it('still emails last year’s FR in January without touching the new series', async () => {
    const { result, series } = await run(document({
      series_code: `${year - 1}D`, factpt_document_id: '9', factpt_number: `FR ${year - 1}D/1430`, issued_at: `${year - 1}-12-31T23:55:00Z`,
    }));
    expect(result.emailed).toBe(1);
    expect(mocks.create).not.toHaveBeenCalled();
    expect(series).toMatchObject({ verified_at: null, problem_at: null });
  });
});

describe('the admin changes the series', () => {
  const store = (rows: SeriesRow[], paused = false) => {
    const tables = {
      factpt_series: rows as unknown as Record<string, unknown>[],
      factpt_settings: [{ environment: 'production', emission_paused_at: paused ? 'x' : null }] as Record<string, unknown>[],
      factpt_documents: [] as Record<string, unknown>[],
    };
    return { tables, db: fakeSupabase(tables, {}) };
  };
  const act = (db: ReturnType<typeof fakeSupabase>, input: Parameters<typeof applySeriesAction>[1], when: string) =>
    applySeriesAction(db, input, 'admin@example.test', at(when));

  it('activates only the chosen letters, unproven', async () => {
    const { tables, db } = store([row(), row({ letter: 'Q' }), row({ letter: 'L' })]);
    await act(db, { action: 'activate', letters: ['D', 'Q'] }, '2027-01-02T10:00:00Z');
    expect(tables.factpt_series.map((series) => [series.year, !!series.verified_at])).toEqual([[2027, false], [2027, false], [2026, true]]);
  });

  it('can be undone until midnight, not after', async () => {
    const { tables, db } = store([row()]);
    await act(db, { action: 'activate', letters: ['D'] }, '2026-12-30T10:00:00Z');
    await expect(act(db, { action: 'activate', letters: ['D'] }, '2026-12-30T10:01:00Z')).rejects.toThrow(SeriesActionError);
    await act(db, { action: 'undo', letters: ['D'] }, '2026-12-30T10:02:00Z');
    expect(tables.factpt_series[0]).toMatchObject({ year: 2026 });
    expect(tables.factpt_series[0].verified_at).toBeTruthy();
    await act(db, { action: 'activate', letters: ['D'] }, '2026-12-31T10:00:00Z');
    await expect(act(db, { action: 'undo', letters: ['D'] }, '2027-01-01T00:00:00Z')).rejects.toThrow('anular');
  });

  it('is refused out of season', async () => {
    await expect(act(store([row()]).db, { action: 'activate', letters: ['D'] }, '2026-10-01T10:00:00Z')).rejects.toThrow('já está ativa');
  });

  it('a wrong series is only cleared by trying again', async () => {
    const { tables, db } = store([row({ year: 2027, verified_at: null, problem_at: 'x', problem_number: 'FR 2026D/9' })]);
    await expect(act(db, { action: 'confirm', letter: 'D' }, '2027-01-02T10:00:00Z')).rejects.toThrow(SeriesActionError);
    await act(db, { action: 'retry', letter: 'D' }, '2027-01-02T10:00:00Z');
    expect(tables.factpt_series[0]).toMatchObject({ problem_at: null, verified_at: null });
  });

  it('tells Contabilidade when an FR will wait', async () => {
    expect(await emissionNotice(store([row()]).db, ['D'], at('2026-12-30T10:00:00Z'))).toBeNull();
    expect(await emissionNotice(store([row()]).db, ['D'], at('2027-01-01T10:00:00Z'))).toContain('série 2027');
    expect(await emissionNotice(store([row()], true).db, ['D'], at('2026-12-30T10:00:00Z'))).toContain('parada');
  });

  it('reminds on 30 December and warns when it stops', async () => {
    const keys = async (rows: SeriesRow[], when: string) => {
      mocks.notify.mockClear();
      await notifySeriesChange(store(rows).db, at(when));
      return mocks.notify.mock.calls.map((call) => call[4]);
    };
    expect(await keys([row()], '2026-12-29T10:00:00Z')).toEqual([]);
    expect(await keys([row()], '2026-12-30T10:00:00Z')).toEqual(['factpt-series-reminder-2026']);
    expect(await keys([row()], '2027-01-01T00:05:00Z')).toEqual(['factpt-series-stopped-2027']);
    expect(await keys([row({ year: 2027 })], '2027-01-01T00:05:00Z')).toEqual([]);
  });
});

describe('payments left without an FR', () => {
  const now = at('2027-01-02T10:00:00Z');
  const customer = { name: 'Ana Costa', email: 'ana@example.test', nif: '123456789', address: 'Rua 1', postalCode: '1000-001', city: 'Lisboa', country: 'pt' };
  const payment = (id: string, over: Record<string, unknown> = {}) => ({
    id, environment: 'production', source_type: 'donation', source_table: 'donations', source_id: id, series_code: '2026D', status: 'awaiting_approval',
    amount: '30.00', payment_confirmed_at: '2026-12-31T23:58:00Z', last_error_code: 'previous_year_payment', factpt_document_id: null,
    fiscal_snapshot: { customer }, ...over,
  });
  const store = (documents: Record<string, unknown>[], remote: Record<string, unknown>[] = []) => {
    const tables = { factpt_documents: documents, factpt_remote_documents: remote };
    return { tables, db: fakeSupabase(tables, {}) };
  };

  it('lists only last year’s, with what the FR needs', async () => {
    const { db } = store([
      payment('late'), payment('failed', { status: 'failed', last_error_code: 'validation' }),
      payment('new', { status: 'pending', payment_confirmed_at: '2027-01-01T00:00:00Z', last_error_code: null }),
      payment('done', { status: 'issued' }),
      payment('transfer', { payment_confirmed_at: '2027-01-02T09:00:00Z', fiscal_snapshot: { customer, paidAt: '2026-12-30T00:00:00Z' } }),
    ]);
    const list = await loadByHandPayments(db, now);
    expect(list.map((item) => item.id).sort()).toEqual(['failed', 'late', 'transfer']);
    expect(list.find((item) => item.id === 'late')).toMatchObject({
      name: 'Ana Costa', amount: 30, paidOn: '2026-12-31', nif: '123456789', address: 'Rua 1, 1000-001 Lisboa, PT', suggestion: null,
    });
    expect(await loadByHandPayments(db, at('2026-12-31T23:59:00Z'))).toHaveLength(2);
  });

  it('suggests the FR already made by hand', async () => {
    const invoice = { number: '2026D/1440', doc_type: 'invoicereceipt', doc_date: '2026-12-31', gross: 30, payment_status: 'paid', client_name: 'Ana Costa', identifier_id: null };
    expect((await loadByHandPayments(store([payment('a')], [invoice]).db, now))[0].suggestion).toBe('2026D/1440');
    expect((await loadByHandPayments(store([payment('a')], [{ ...invoice, client_name: 'Rui Melo' }]).db, now))[0].suggestion).toBeNull();
  });

  it('registers the number and leaves nothing to issue', async () => {
    const { tables, db } = store([payment('a')]);
    await registerByHand(db, 'a', ' fr 2026d/1440 ', now);
    expect(tables.factpt_documents[0]).toMatchObject({
      status: 'issued', factpt_number: 'FR 2026D/1440', series_code: '2026D', last_error_code: 'manually_issued_outside_platform', factpt_document_id: null,
    });
    expect(await loadByHandPayments(db, now)).toEqual([]);
  });

  it('refuses a number that cannot be right', async () => {
    const { db } = store(
      [payment('a'), payment('b', { status: 'issued', factpt_number: 'FR 2026D/9' }), payment('new', { payment_confirmed_at: '2027-01-02T09:00:00Z', last_error_code: null })],
      [{ number: '2026D/8', gross: 99 }],
    );
    await expect(registerByHand(db, 'a', '1440', now)).rejects.toThrow('2026D/123');
    await expect(registerByHand(db, 'a', '2026Q/3', now)).rejects.toThrow('série D');
    await expect(registerByHand(db, 'a', '2025D/3', now)).rejects.toThrow('série D');
    await expect(registerByHand(db, 'a', '2026D/9', now)).rejects.toThrow('noutro pagamento');
    await expect(registerByHand(db, 'a', '2026D/8', now)).rejects.toThrow('outro valor');
    await expect(registerByHand(db, 'new', '2027D/1', now)).rejects.toThrow(SeriesActionError);
  });
});
