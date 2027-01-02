import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ verifyAdmin: vi.fn(), getUser: vi.fn(), row: vi.fn() }));
vi.mock('server-only', () => ({}));
vi.mock('../lib/admin-auth', () => ({ verifyAdmin: mocks.verifyAdmin }));
vi.mock('../lib/supabase', () => {
  const chain = { select: () => chain, eq: () => chain, is: () => chain, maybeSingle: mocks.row };
  return { supabaseServer: { auth: { getUser: mocks.getUser }, from: () => chain } };
});

import { readerMayOpen, readerMaySee, requireLedgerReader } from '../lib/ledger/readers';
import { requireAdmin } from '../lib/ledger/server';

const request = (token = 'token') => new Request('http://localhost/x', { headers: token ? { Authorization: `Bearer ${token}` } : {} });
const status = async (req = request()) => {
  const result = await requireLedgerReader(req);
  return result.ok ? result.role : result.response.status;
};

beforeEach(() => {
  mocks.verifyAdmin.mockResolvedValue({ authorized: false, error: 'Forbidden: Not an Admin' });
  mocks.getUser.mockResolvedValue({ data: { user: { id: 'u', email: 'Conta@Example.com', email_confirmed_at: '2026-12-23' } }, error: null });
  mocks.row.mockResolvedValue({ data: { email: 'conta@example.com' }, error: null });
});

describe('requireLedgerReader', () => {
  it('lets an admin and an active reader in', async () => {
    expect(await status()).toBe('reader');
    mocks.verifyAdmin.mockResolvedValue({ authorized: true, user: { id: 'a', email: 'admin@example.com' } });
    expect(await status()).toBe('admin');
  });

  it('refuses everyone else', async () => {
    expect(await status(request(''))).toBe(401);
    mocks.row.mockResolvedValue({ data: null, error: null });
    expect(await status()).toBe(403);
    mocks.row.mockResolvedValue({ data: null, error: { code: '42P01', message: 'missing' } });
    expect(await status()).toBe(403);
    mocks.row.mockResolvedValue({ data: { email: 'conta@example.com' }, error: null });
    mocks.getUser.mockResolvedValue({ data: { user: { id: 'u', email: 'conta@example.com', email_confirmed_at: null } }, error: null });
    expect(await status()).toBe(403);
    mocks.getUser.mockResolvedValue({ data: { user: null }, error: { message: 'expired' } });
    expect(await status()).toBe(401);
  });

  it('is not enough for the admin guard', async () => {
    expect((await requireAdmin(request())).ok).toBe(false);
  });
});

describe('what a reader sees', () => {
  it('is what has a folder or justifies a movement', async () => {
    expect(readerMaySee({ folderId: 'f', links: [] })).toBe(true);
    expect(readerMaySee({ folderId: null, links: [{ movement: {} }] })).toBe(true);
    expect(readerMaySee({ folderId: null, links: [{ movement: null }] })).toBe(false);
    mocks.row.mockResolvedValue({ data: { folder_id: null, bank_transaction_id: null }, error: null });
    expect(await readerMayOpen('d')).toBe(false);
    mocks.row.mockResolvedValue({ data: { folder_id: 'f', bank_transaction_id: null }, error: null });
    expect(await readerMayOpen('d')).toBe(true);
    mocks.row.mockResolvedValue({ data: null, error: null });
    expect(await readerMayOpen('d')).toBe(false);
  });
});

/** The promise to the user: a reader changes nothing. Checked over every route file. */
describe('routes open to a reader', () => {
  const root = join(__dirname, '../app/api');
  const files = readdirSync(root, { recursive: true, encoding: 'utf8' }).filter(file => file.endsWith('route.ts'));
  const open = files.filter(file => readFileSync(join(root, file), 'utf8').includes('requireLedgerReader('));

  it('are only the ones chosen', () => {
    expect(open.map(file => file.replace('admin/contabilidade/', '')).sort()).toEqual([
      'acesso/route.ts', 'documentos/[docId]/route.ts', 'documentos/route.ts', 'documentos/zip/route.ts',
      'fecho/excel/route.ts', 'fecho/route.ts', 'ficheiros/route.ts', 'movimentos/[id]/documentos/route.ts', 'movimentos/route.ts', 'pastas/route.ts', 'salarios/route.ts',
    ]);
  });

  it('trust a handle() that only lets admins through', () => {
    const source = readFileSync(join(__dirname, '../lib/ledger/files-http.ts'), 'utf8');
    expect(source).toMatch(/function handle\([^{]*\{ email[^{]*\{\s*const admin = await requireAdmin\(req\);\s*if \(!admin\.ok\) return admin\.response;/);
  });

  it('never accept a reader in a method that writes', () => {
    for (const file of open) {
      const handlers = readFileSync(join(root, file), 'utf8').split('export async function ').slice(1);
      for (const handler of handlers) {
        if (handler.startsWith('GET(')) continue;
        expect(handler, file).not.toContain('requireLedgerReader(');
        // handle() is the admin check of the folder and file routes.
        expect(handler, file).toMatch(/requireAdmin\(|return handle\(req,/);
      }
    }
  });
});
