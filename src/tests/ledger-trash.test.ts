import { createHash } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';

type Row = Record<string, unknown>;
type Failure = { code?: string; message: string };
const state = vi.hoisted(() => ({
  tables: {} as Record<string, Record<string, unknown>[] | null>,
  bytes: {} as Record<string, string>,
  removeFails: false,
  locked: new Set<string>(),
  calls: [] as string[],
}));

vi.mock('server-only', () => ({}));
vi.mock('../lib/admin-auth', () => ({ verifyAdmin: vi.fn() }));
vi.mock('../lib/supabase', () => {
  const missing: Failure = { code: 'PGRST205', message: 'Could not find the table in the schema cache' };
  const from = (table: string) => {
    const tests: Array<(row: Row) => boolean> = [];
    let change: { kind: 'update'; patch: Row } | { kind: 'delete' } | { kind: 'insert'; row: Row } | null = null;
    let most = Infinity;
    const run = (): { data: Row[] | null; error: Failure | null; count?: number } => {
      const rows = state.tables[table];
      if (!rows) return { data: null, error: missing };
      if (change?.kind === 'insert') { rows.push(change.row); return { data: [change.row], error: null }; }
      const found = rows.filter(row => tests.every(test => test(row)));
      if (change && found.some(row => state.locked.has(String(row.id)))) return { data: null, error: { code: 'P0001', message: 'O mês está fechado.' } };
      if (change?.kind === 'update') { const { patch } = change; found.forEach(row => Object.assign(row, patch)); }
      if (change?.kind === 'delete') state.tables[table] = rows.filter(row => !found.includes(row));
      return { data: found.slice(0, most), error: null, count: found.length };
    };
    const query = {
      select: () => query, order: () => query, range: () => query,
      limit: (value: number) => { most = value; return query; },
      update: (patch: Row) => { change = { kind: 'update', patch }; return query; },
      delete: () => { change = { kind: 'delete' }; return query; },
      insert: (row: Row) => { change = { kind: 'insert', row }; return query; },
      eq: (key: string, wanted: unknown) => { tests.push(row => row[key] === wanted); return query; },
      is: (key: string, wanted: unknown) => { tests.push(row => (row[key] ?? null) === wanted); return query; },
      in: (key: string, wanted: unknown[]) => { tests.push(row => wanted.includes(row[key])); return query; },
      lt: (key: string, wanted: string) => { tests.push(row => String(row[key]) < wanted); return query; },
      maybeSingle: async () => { const result = run(); return { ...result, data: result.data?.[0] ?? null }; },
      then: (resolve: (result: unknown) => unknown) => Promise.resolve(run()).then(resolve),
    };
    return query;
  };
  const rpc = async (name: string, { p_id }: { p_id: string }) => {
    state.calls.push(`${name}:${p_id}`);
    return state.locked.has(p_id) ? { data: null, error: { code: 'P0001', message: 'O mês está fechado.' } } : { data: 'ok', error: null };
  };
  const storage = {
    from: () => ({
      download: async (path: string) => (path in state.bytes ? { data: new Blob([state.bytes[path]]), error: null } : { data: null, error: { message: 'não existe' } }),
      remove: async ([path]: string[]) => { if (state.removeFails) return { error: { message: 'falhou' } }; delete state.bytes[path]; return { error: null }; },
    }),
  };
  return { supabaseServer: { from, rpc, storage } };
});

import { findRepeated, freePath } from '../lib/ledger/repeated';
import { groupIds, moveFiles, purgeExpired, purgeFiles, restoreFiles, trashCount, trashFiles } from '../lib/ledger/trash';

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const sha = (text: string) => createHash('sha256').update(text).digest('hex');
const doc = (n: number, change: Row = {}): Row => ({ id: id(n), file_name: `f${n}.pdf`, folder_id: 'casa', storage_path: `p/${n}.pdf`, storage_bucket: 'ledger-documents', size_bytes: 3, sha256: null, ...change });

beforeEach(() => {
  state.tables = {
    expense_documents: [doc(1), doc(2), doc(3)],
    ledger_document_links: [], bank_transactions: [], ledger_periods: [],
    ledger_folders: [
      { id: 'y', parent_id: null, name: '2026', year: 2026, area: null },
      { id: 'casa', parent_id: 'y', name: 'Casa', year: 2026, area: 'casa' },
      { id: 'compras', parent_id: 'y', name: 'Compras', year: 2026, area: 'compras' },
    ],
    ledger_trashed_documents: [],
  };
  state.bytes = {};
  state.removeFails = false;
  state.locked = new Set();
  state.calls = [];
});

describe('several files at once', () => {
  it('moves the others when one is in a closed month', async () => {
    state.locked.add(id(2));
    const result = await moveFiles([1, 2, 3].map(n => ({ id: id(n), folderId: 'compras' })));
    expect(result.done.sort()).toEqual([id(1), id(3)]);
    expect(result.failed).toEqual([{ id: id(2), fileName: 'f2.pdf', message: 'O mês está fechado.' }]);
    expect(state.tables.expense_documents!.map(row => row.folder_id)).toEqual(['compras', 'casa', 'compras']);
  });

  it('puts each file back in its own folder when a move is undone', async () => {
    await moveFiles([{ id: id(1), folderId: 'compras' }, { id: id(2), folderId: null }]);
    expect(state.tables.expense_documents!.map(row => row.folder_id)).toEqual(['compras', null, 'casa']);
  });

  it('never files straight into the year', async () => {
    const { failed } = await moveFiles([{ id: id(1), folderId: 'y' }]);
    expect(failed[0].message).toMatch(/uma das 8 áreas/);
  });

  it('throws away and brings back one by one, saying what failed', async () => {
    state.locked.add(id(1));
    expect((await trashFiles([id(1), id(2), id(9)], 'a@x')).failed.map(item => item.id).sort()).toEqual([id(1), id(9)]);
    state.tables.ledger_trashed_documents = [doc(2)];
    expect(await restoreFiles([id(2), id(8)])).toMatchObject({ done: [id(2)], failed: [{ id: id(8) }] });
    expect(state.calls).toEqual([`ledger_trash_document:${id(1)}`, `ledger_trash_document:${id(2)}`, `ledger_restore_document:${id(2)}`]);
  });

  it('accepts only real ids, each once', () => {
    expect(groupIds([id(1), id(1)])).toEqual([id(1)]);
    expect(() => groupIds([])).toThrow();
    expect(() => groupIds(['x'])).toThrow();
    expect(() => groupIds(Array.from({ length: 301 }, (_, n) => id(n)))).toThrow(/300/);
  });
});

describe('the trash', () => {
  it('erases only what is there for more than 30 days', async () => {
    state.tables.ledger_trashed_documents = [doc(1, { trashed_at: '2026-11-20T00:00:00.000Z' }), doc(2, { trashed_at: '2026-12-20T00:00:00.000Z' })];
    state.bytes = { 'p/1.pdf': 'a', 'p/2.pdf': 'b' };
    expect(await purgeExpired(new Date('2026-12-27T00:00:00Z'))).toBe(1);
    expect(state.tables.ledger_trashed_documents!.map(row => row.id)).toEqual([id(2)]);
    expect(Object.keys(state.bytes)).toEqual(['p/2.pdf']);
  });

  it('keeps the file in the trash when its bytes could not be erased', async () => {
    state.tables.ledger_trashed_documents = [doc(1)];
    state.removeFails = true;
    expect((await purgeFiles([id(1)])).failed).toHaveLength(1);
    expect(state.tables.ledger_trashed_documents).toHaveLength(1);
  });

  it('hides itself, and deletes nothing, until the database has it', async () => {
    state.tables.ledger_trashed_documents = null;
    expect(await trashCount()).toBeNull();
    expect(await purgeExpired()).toBe(0);
  });
});

describe('repeated files', () => {
  it('finds the same bytes under another name, with the folder where they are', async () => {
    state.tables.expense_documents = [doc(1, { sha256: sha('abc') })];
    expect(await findRepeated({ sha256: sha('abc'), sizeBytes: 3 })).toEqual({ id: id(1), fileName: 'f1.pdf', path: '2026 / Casa', trashed: false });
    expect(await findRepeated({ sha256: sha('xyz'), sizeBytes: 3 })).toBeNull();
  });

  it('reads old files of the same size and remembers their fingerprint', async () => {
    state.bytes = { 'p/1.pdf': 'xyz', 'p/2.pdf': 'abc' };
    expect((await findRepeated({ sha256: sha('abc'), sizeBytes: 3 }))?.id).toBe(id(2));
    expect(state.tables.expense_documents!.map(row => row.sha256)).toEqual([sha('xyz'), sha('abc'), null]);
  });

  it('also says when it is in the trash', async () => {
    state.tables.ledger_trashed_documents = [doc(7, { sha256: sha('old') })];
    expect(await findRepeated({ sha256: sha('old'), sizeBytes: 99 })).toMatchObject({ id: id(7), trashed: true });
    state.tables.ledger_trashed_documents = null;
    expect(await findRepeated({ sha256: sha('old'), sizeBytes: 99 })).toBeNull();
  });

  it('gives a second copy its own place', () => {
    expect(freePath('files/a/b.pdf', false)).toBe('files/a/b.pdf');
    expect(freePath('files/a/b.pdf', true)).toMatch(/^files\/a\/b-[0-9a-f]{8}\.pdf$/);
  });
});
