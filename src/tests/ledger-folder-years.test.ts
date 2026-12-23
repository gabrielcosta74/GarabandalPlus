import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

type Row = Record<string, unknown>;
const state = vi.hoisted(() => ({ tables: {} as Record<string, Row[]>, now: '2027-01-02T10:00:00Z', lockedMonths: new Set<string>() }));

/** A tiny in-memory stand-in for the few query shapes these modules use. */
vi.mock('../lib/supabase', () => {
  const embed = (table: string, row: Row): Row => {
    if (table === 'expense_documents') return { ...row, bank_transactions: state.tables.bank_transactions.find(tx => tx.id === row.bank_transaction_id) || null };
    if (table === 'ledger_document_links') {
      return {
        ...row, bank_transactions: state.tables.bank_transactions.find(tx => tx.id === row.bank_transaction_id) || null,
        expense_documents: state.tables.expense_documents.find(doc => doc.id === row.document_id) || null,
      };
    }
    return row;
  };
  const value = (row: Row, path: string) => path.split('.').reduce<unknown>((at, key) => (at as Row | null)?.[key], row);
  const from = (table: string) => {
    const tests: Array<(row: Row) => boolean> = [];
    let patch: Row | null = null;
    let slice: [number, number] = [0, 999];
    const run = () => {
      const rows = state.tables[table].filter(row => tests.every(test => test(embed(table, row))));
      if (patch) {
        for (const row of rows) {
          const tx = state.tables.bank_transactions.find(item => item.id === row.bank_transaction_id);
          if (tx && state.lockedMonths.has(String(tx.period))) return { data: null, error: { code: 'P0001', message: 'Mês fechado.' } };
        }
        rows.forEach(row => Object.assign(row, patch));
      }
      // Never more than 1000 rows, like the real API.
      return { data: rows.slice(slice[0], Math.min(slice[1], slice[0] + 999) + 1).map(row => embed(table, row)), error: null };
    };
    const query = {
      select: () => query, order: () => query, limit: () => query,
      update: (next: Row) => { patch = next; return query; },
      range: (a: number, b: number) => { slice = [a, b]; return query; },
      eq: (key: string, wanted: unknown) => { tests.push(row => value(row, key) === wanted); return query; },
      is: (key: string, wanted: unknown) => { tests.push(row => (value(row, key) ?? null) === wanted); return query; },
      not: (key: string) => { tests.push(row => (value(row, key) ?? null) !== null); return query; },
      in: (key: string, wanted: unknown[]) => { tests.push(row => wanted.includes(value(row, key))); return query; },
      lt: (key: string, wanted: string) => { tests.push(row => String(value(row, key)) < wanted); return query; },
      like: (key: string, wanted: string) => { tests.push(row => String(value(row, key)).startsWith(wanted.replace('%', ''))); return query; },
      maybeSingle: async () => { const result = run(); return { ...result, data: result.data?.[0] ?? null }; },
      then: (resolve: (result: unknown) => unknown) => Promise.resolve(run()).then(resolve),
    };
    return query;
  };
  const rpc = async (_name: string, { p_year }: { p_year: number }) => {
    const folders = state.tables.ledger_folders;
    if (!folders.some(row => row.year === p_year)) {
      folders.push({ id: `y${p_year}`, parent_id: null, name: String(p_year), year: p_year, area: null });
      for (const code of ['viagens', 'casa', 'software', 'pessoas', 'impostos', 'banco', 'compras', 'doacoes']) {
        folders.push({ id: `${p_year}-${code}`, parent_id: `y${p_year}`, name: code, year: p_year, area: code });
      }
    }
    return { data: folders.filter(row => row.year === p_year && row.area).map(row => ({ id: row.id, area: row.area })), error: null };
  };
  return { supabaseServer: { from, rpc } };
});
vi.mock('server-only', () => ({}));
vi.mock('../lib/admin-auth', () => ({ verifyAdmin: vi.fn() }));

import { AREAS, areaForCategory, documentPeriod, fileState } from '../lib/ledger/areas';
import { LEDGER_CATEGORIES } from '../lib/ledger/categories';
import { listDocuments } from '../lib/ledger/document-archive';
import { createFolder, documentedMovementIds, listFiles, listFolders, updateFile } from '../lib/ledger/files';
import { arrangeUnfiled, closedYears, followCategory, keepYearsReady } from '../lib/ledger/folder-years';

const tx = (id: string, period: string, category: string | null, suggested: string | null = null): Row => ({
  id, period, booking_date: `${period}-15`, category_code: category, raw: { suggested_category: suggested },
  description_raw: 'COMPRA EXEMPLO', counterparty_name: null, amount: -10, status: 'reconciled',
});
const doc = (id: string, patch: Row = {}): Row => ({ id, file_name: `${id}.pdf`, folder_id: null, bank_transaction_id: null, uploaded_by: 'a@exemplo.pt', created_at: '2026-12-01', storage_path: `${id}.pdf`, ...patch });
const link = (id: string, document: string, movement: string): Row => ({ id, document_id: document, target_type: 'bank_transaction', target_id: movement, bank_transaction_id: movement });
const folderOf = (id: string) => state.tables.expense_documents.find(row => row.id === id)!.folder_id;

beforeEach(() => {
  vi.useFakeTimers({ now: new Date(state.now), toFake: ['Date'] });
  state.lockedMonths = new Set();
  state.tables = { ledger_folders: [], expense_documents: [], bank_transactions: [], ledger_document_links: [], ledger_periods: [] };
});

describe('areas', () => {
  it('are the same in the page and in the database', () => {
    const sql = readFileSync(join(__dirname, '../../supabase/migrations/20261224100000_ledger_folder_years.sql'), 'utf8');
    for (const area of AREAS) expect(sql).toContain(`('${area.code}', '${area.name}')`);
  });

  it('take every category', () => {
    for (const category of LEDGER_CATEGORIES) expect(areaForCategory(category.code), category.code).not.toBeNull();
    expect(areaForCategory(null)).toBeNull();
  });
});

describe('documentPeriod', () => {
  it.each([
    ['fatura 2026-03-14.pdf', '2026-03'], ['20260314_recibo.pdf', '2026-03'], ['FT 14-03-2026.pdf', '2026-03'],
    ['IVA 03.2026.pdf', '2026-03'], ['Vencimento Março 2026.pdf', '2026-03'], ['Vodafone dez.pdf', '2026-12'],
    ['FT 2026-0123.pdf', null], ['jan a mar 2026.pdf', null], ['hotel exemplo.pdf', null], [null, null],
  ])('%s → %s', (name, period) => expect(documentPeriod(name, null, 2026)).toBe(period));

  it('trusts the document date first', () => expect(documentPeriod('jan.pdf', '2026-11-02', 2026)).toBe('2026-11'));
});

describe('fileState', () => {
  it('only chases files that can have a movement', () => {
    expect(fileState({ links: 1, imported: true, period: null })).toBe('complete');
    expect(fileState({ links: 0, imported: true, period: '2026-07' })).toBe('archive');
    expect(fileState({ links: 0, imported: true, period: '2026-08' })).toBe('link');
    expect(fileState({ links: 0, imported: true, period: null })).toBe('archive');
    expect(fileState({ links: 0, imported: false, period: null })).toBe('link');
  });
});

describe('years', () => {
  it('open by themselves, once', async () => {
    await keepYearsReady();
    await keepYearsReady();
    expect(state.tables.ledger_folders.filter(row => row.year === 2027)).toHaveLength(9);
  });

  it('take a file by the year it was paid, on both sides of New Year', async () => {
    state.tables.bank_transactions = [tx('t1', '2026-12', 'software'), tx('t2', '2027-01', 'software')];
    state.tables.expense_documents = [doc('d1', { bank_transaction_id: 't1' }), doc('d2', { bank_transaction_id: 't2', doc_date: '2026-12-30' })];
    expect(await arrangeUnfiled()).toEqual({ filed: 2, skipped: 0 });
    expect([folderOf('d1'), folderOf('d2')]).toEqual(['2026-software', '2027-software']);
  });

  it('leave alone what somebody filed, and what has no category or is in a closed month', async () => {
    state.tables.bank_transactions = [tx('t1', '2026-12', 'software'), tx('t2', '2026-12', null), tx('t3', '2026-10', 'viagem')];
    state.tables.expense_documents = [doc('d1', { bank_transaction_id: 't1', folder_id: 'mine' }), doc('d2', { bank_transaction_id: 't2' }), doc('d3', { bank_transaction_id: 't3' })];
    state.lockedMonths.add('2026-10');
    expect(await arrangeUnfiled()).toEqual({ filed: 0, skipped: 2 });
    expect([folderOf('d1'), folderOf('d2'), folderOf('d3')]).toEqual(['mine', null, null]);
  });

  it('move the file when the category changes, unless it was moved by hand', async () => {
    state.tables.bank_transactions = [tx('t1', '2026-12', 'alojamento', 'outra_despesa')];
    state.tables.expense_documents = [doc('d1', { bank_transaction_id: 't1', folder_id: '2026-compras' }), doc('d2', { bank_transaction_id: 't1', folder_id: '2026-casa' })];
    await followCategory('t1', 'outra_despesa', 'alojamento');
    expect([folderOf('d1'), folderOf('d2')]).toEqual(['2026-viagens', '2026-casa']);
  });

  it('close only when they are over and every month with movements is closed', async () => {
    state.tables.bank_transactions = [tx('t1', '2026-11', 'software'), tx('t2', '2026-12', 'software'), tx('t3', '2027-01', 'software')];
    state.tables.ledger_periods = [{ period: '2026-11', status: 'closed' }];
    expect([...await closedYears()]).toEqual([]);
    state.tables.ledger_periods.push({ period: '2026-12', status: 'closed' }, { period: '2027-01', status: 'closed' });
    expect([...await closedYears()]).toEqual([2026]);
  });
});

describe('files in years', () => {
  beforeEach(async () => {
    await keepYearsReady();
    state.tables.bank_transactions = [tx('t1', '2026-12', 'viagem'), tx('t2', '2027-01', 'viagem')];
    state.tables.expense_documents = [doc('d1', { bank_transaction_id: 't1' }), doc('d2', { folder_id: '2027-compras' })];
    state.tables.ledger_document_links = [link('l1', 'd1', 't1'), link('l2', 'd1', 't2')];
    await arrangeUnfiled();
  });

  it('show a file paid in two years in both, once each', async () => {
    const count = Object.fromEntries((await listFolders()).folders.map(folder => [folder.id, folder.fileCount]));
    expect(count).toMatchObject({ '2026-viagens': 1, '2027-viagens': 1, '2027-compras': 1 });
    expect((await listFiles({ view: 'area', folderId: '2027-viagens' })).map(file => file.id)).toEqual(['d1']);
    expect((await listFiles({ view: 'area', folderId: '2026-viagens' })).map(file => file.id)).toEqual(['d1']);
    for (const period of ['2026-12', '2027-01']) expect((await listDocuments({ period })).map(item => item.id)).toEqual(['d1']);
  });

  it('keep loose files and folders inside an area', async () => {
    await expect(updateFile('d2', { folderId: 'y2027' })).rejects.toThrow('uma das 8 áreas');
    await expect(createFolder({ name: 'Solta' }, 'a')).rejects.toThrow('uma das 8 áreas');
    await expect(createFolder({ name: 'Solta', parentId: 'y2027' }, 'a')).rejects.toThrow('uma das 8 áreas');
  });

  it('refuse changes in a closed year', async () => {
    state.tables.ledger_periods = [{ period: '2026-12', status: 'closed' }];
    expect((await listFolders()).folders.find(folder => folder.id === '2026-casa')?.locked).toBe(true);
    await expect(updateFile('d2', { folderId: '2026-casa' })).rejects.toThrow('Este ano está fechado');
    await expect(createFolder({ name: 'Nova', parentId: '2026-casa' }, 'a')).rejects.toThrow('Este ano está fechado');
  });

  it('read past the 1000 rows the database returns at a time', async () => {
    state.tables.ledger_document_links = Array.from({ length: 2300 }, (_, index) => link(`x${index}`, `doc${index}`, `mov${index}`));
    expect((await documentedMovementIds()).size).toBe(2300);
  });
});
