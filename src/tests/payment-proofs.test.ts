import { beforeEach, describe, expect, it, vi } from 'vitest';

const fake = vi.hoisted(() => ({
  files: new Map<string, { bytes: Uint8Array; type: string }>(),
  storageDown: false,
  inserted: [] as any[],
  updated: [] as any[],
  rows: {} as Record<string, any[]>,
  user: null as any,
  notify: vi.fn(),
}));

vi.mock('../lib/supabase', () => {
  const down = { data: null, error: { message: 'down' } };
  const bucket = (name: string) => ({
    upload: async (path: string, bytes: Uint8Array, { contentType }: any) => {
      if (fake.storageDown) return down;
      fake.files.set(`${name}/${path}`, { bytes, type: contentType });
      return { data: { path }, error: null };
    },
    // Like storage: `search` matches part of a name.
    list: async (folder: string, { search }: any) => fake.storageDown ? down : {
      data: [...fake.files.keys()].filter(key => key.startsWith(`${name}/${folder}/`)).map(key => ({ name: key.split('/').pop()! })).filter(file => file.name.includes(search)),
      error: null,
    },
    createSignedUrls: async (paths: string[]) => fake.storageDown ? down : {
      data: paths.map(path => fake.files.has(`${name}/${path}`)
        ? { path, error: null, signedUrl: `https://db.test/storage/v1/object/sign/${name}/${path}?token=t` }
        : { path, error: 'Either the object does not exist or you do not have access to it', signedUrl: null }),
      error: null,
    },
  });
  const from = (table: string) => {
    let row: any = null;
    const q: any = new Proxy({}, { get: (_t, key) => {
      if (key === 'insert') return (value: any) => { row = value; fake.inserted.push(value); return q; };
      if (key === 'update') return (value: any) => { fake.updated.push(value); return q; };
      if (key === 'single') return async () => ({ data: row ?? fake.rows[table]?.[0] ?? null, error: null });
      if (key === 'then') return (done: any) => done({ data: fake.rows[table] ?? [], error: null });
      return () => q;
    } });
    return q;
  };
  return { supabaseServer: { storage: { from: bucket }, from, auth: { getUser: async () => ({ data: { user: fake.user }, error: fake.user ? null : { message: 'no' } }) } } };
});
vi.mock('../lib/email', () => ({ sendDonationNotification: fake.notify }));
vi.mock('../lib/admin-auth', () => ({ verifyAdmin: async () => ({ authorized: true }) }));
vi.mock('../lib/admin-assurance', () => ({ adminAssurance: async () => 'ok' }));

import { GET as adminAuction } from '../app/api/admin/auction/route';
import { GET as adminDonations } from '../app/api/admin/donations/route';
import { POST as winner } from '../app/api/auction/winner/route';
import { POST as manual } from '../app/api/donations/manual/route';
import { POST as sendProof } from '../app/api/donations/proof/route';
import { MAX_PROOF_BYTES, proofProblem } from '../lib/proof-file';
import { locateReceipt, signReceipts } from '../lib/receipt-utils';

const PDF = new TextEncoder().encode('%PDF-1.7 test');
const OLD = 'https://db.test/storage/v1/object/public/payment-proofs/1768000000000_ab%20c.pdf';
const ITEM = '22222222-2222-4222-8222-222222222222';
let visitor = 0;

// A browser always says how long the file is; an empty value here means it did not.
const send = (body: Uint8Array, headers: Record<string, string> = {}) => sendProof(new Request('https://site.test/api/donations/proof', {
  method: 'POST', body: body as any, headers: { 'cf-connecting-ip': `p${visitor}`, 'content-type': 'application/pdf', 'content-length': String(body.length), ...headers },
}));
const donate = (proofUrl: unknown) => manual(new Request('https://site.test/api/donations/manual', {
  method: 'POST', headers: { 'cf-connecting-ip': `p${visitor}` },
  body: JSON.stringify({ amount: 25, donorName: 'Maria Teste', donorEmail: 'maria@example.com', donorAddress: 'Rua 1', donorCity: 'Lisboa', donorZip: '1000-001', donorCountry: 'PT', proofUrl }),
}));
const sendReceipt = (body: Uint8Array, item = ITEM) => winner(new Request(`https://site.test/api/auction/winner?item_id=${item}`, {
  method: 'POST', body: body as any, headers: { authorization: 'Bearer t', 'cf-connecting-ip': `p${visitor}`, 'content-type': 'text/html' },
}));

beforeEach(() => {
  visitor += 1;
  fake.files.clear(); fake.inserted = []; fake.updated = []; fake.rows = {}; fake.user = null; fake.storageDown = false;
  vi.clearAllMocks();
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('sending the proof of a donation', () => {
  it('takes a file from someone without an account and answers with a path', async () => {
    const answer = await send(PDF);
    const { path } = await answer.json();
    expect(answer.status).toBe(200);
    expect(path).toMatch(/^donations\/[0-9a-f-]{36}\.pdf$/);
    expect(fake.files.get(`payment-proofs/${path}`)).toEqual({ bytes: PDF, type: 'application/pdf' });
  });

  it('goes by what is inside the file, not by the type it claims', async () => {
    expect((await send(new TextEncoder().encode('<script>alert(1)</script>'))).status).toBe(415);
    const { path } = await (await send(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]), { 'content-type': 'application/pdf' })).json();
    expect(path).toMatch(/\.jpg$/);
    expect(fake.files.get(`payment-proofs/${path}`)!.type).toBe('image/jpeg');
    expect(fake.files.size).toBe(1);
  });

  it('takes exactly 10 MB and nothing above', async () => {
    const full = new Uint8Array(MAX_PROOF_BYTES); full.set(PDF);
    expect((await send(full)).status).toBe(200);
    const over = new Uint8Array(MAX_PROOF_BYTES + 1); over.set(PDF);
    expect((await send(over)).status).toBe(413);
    expect((await send(PDF, { 'content-length': String(MAX_PROOF_BYTES + 1) })).status).toBe(413);
  });

  it('refuses an empty file and one that was cut on the way', async () => {
    expect((await send(new Uint8Array())).status).toBe(400);
    expect((await send(PDF, { 'content-length': '5000' })).status).toBe(400);
    expect(fake.files.size).toBe(0);
  });

  it('without a declared length, refuses a file near the limit, which may have been cut', async () => {
    const big = new Uint8Array(MAX_PROOF_BYTES - 60_000); big.set(PDF);
    expect((await send(big, { 'content-length': '' })).status).toBe(413);
    expect((await send(PDF, { 'content-length': '' })).status).toBe(200);
  });

  it('stops after 10 files in 10 minutes', async () => {
    for (let i = 0; i < 10; i += 1) expect((await send(PDF)).status).toBe(200);
    const refused = await send(PDF);
    expect(refused.status).toBe(429);
    expect(Number(refused.headers.get('retry-after'))).toBeGreaterThan(0);
  });

  it('says so when storage is down', async () => {
    fake.storageDown = true;
    expect((await send(PDF)).status).toBe(500);
  });

  it('checks type and size in the form, and lets the server decide when the browser knows no type', () => {
    expect(proofProblem({ type: 'text/html', size: 1 })).toBe('type');
    expect(proofProblem({ type: 'image/png', size: MAX_PROOF_BYTES + 1 })).toBe('size');
    expect(proofProblem({ type: '', size: 1 })).toBeNull();
  });
});

describe('registering a donation by bank transfer', () => {
  it('keeps the path of a proof that was sent', async () => {
    const { path } = await (await send(PDF)).json();
    expect((await donate(path)).status).toBe(200);
    expect(fake.inserted).toHaveLength(1);
    expect(fake.inserted[0]).toMatchObject({ proof_url: path, method: 'bank_transfer', status: 'pending_verification', amount_cents: 2500 });
    expect(fake.notify).toHaveBeenCalledTimes(1);
  });

  it('refuses anything that is not a proof stored by the site', async () => {
    fake.files.set('payment-proofs/1768000000000_abc.pdf', { bytes: PDF, type: 'application/pdf' });
    const { path } = await (await send(PDF)).json();
    for (const wrong of [
      undefined, '', { path }, 'https://evil.test/a.pdf', OLD, '1768000000000_abc.pdf', `/${path}`, `${path}\n`, 'donations/../1768000000000_abc.pdf',
      'donations/11111111-1111-4111-8111-111111111111.pdf', path.replace('.pdf', '.png'),
    ]) expect((await donate(wrong)).status, String(wrong)).toBe(400);
    expect(fake.inserted).toHaveLength(0);
    expect(fake.notify).not.toHaveBeenCalled();
  });

  it('does not register when it cannot check', async () => {
    const { path } = await (await send(PDF)).json();
    fake.storageDown = true;
    expect((await donate(path)).status).toBe(500);
    expect(fake.inserted).toHaveLength(0);
  });
});

describe('the auction winner', () => {
  beforeEach(() => { fake.user = { id: 'u1', email: 'geral@apostoladodegarabandal.com' }; fake.rows.auction_items = [{ id: ITEM, winner_id: 'u1' }]; });

  it('sends the receipt to the private bucket', async () => {
    expect((await sendReceipt(PDF)).status).toBe(200);
    const [key] = [...fake.files.keys()];
    expect(key).toMatch(new RegExp(`^receipts/auction-receipts/u1/${ITEM}/\\d+\\.pdf$`));
    expect(fake.files.get(key)!.type).toBe('application/pdf');
    expect(fake.updated[0].receipt_url).toBe(key.replace('receipts/', ''));
  });

  it('refuses other people and other kinds of file', async () => {
    expect((await sendReceipt(new TextEncoder().encode('<html>'))).status).toBe(415);
    fake.rows.auction_items = [{ id: ITEM, winner_id: 'someone-else' }];
    expect((await sendReceipt(PDF)).status).toBe(403);
    fake.user = null;
    expect((await sendReceipt(PDF)).status).toBe(401);
    expect(fake.files.size).toBe(0);
    expect(fake.updated).toHaveLength(0);
  });

  it('still saves the address, and no longer takes a link from the browser', async () => {
    const answer = await winner(new Request('https://site.test/api/auction/winner', {
      method: 'POST', headers: { authorization: 'Bearer t' },
      body: JSON.stringify({ item_id: ITEM, shipping_name: 'Ana', shipping_address: 'Rua 1', shipping_city: 'Porto', shipping_postal: '4000', receipt_url: 'https://evil.test' }),
    }));
    expect(answer.status).toBe(200);
    expect(fake.updated[0].shipping_info).toMatchObject({ name: 'Ana', city: 'Porto' });
    expect(fake.updated[0]).not.toHaveProperty('receipt_url');
  });

  it('is opened by the admin through a signed link', async () => {
    fake.files.set('receipts/auction-receipts/u1/a.pdf', { bytes: PDF, type: 'application/pdf' });
    fake.rows.auction_items = [{ id: ITEM, receipt_url: 'auction-receipts/u1/a.pdf' }, { id: 'b', receipt_url: null }];
    const { items } = await (await adminAuction(new Request('https://site.test', { headers: { authorization: 'Bearer t' } }))).json();
    expect(items[0].receipt_url).toBe('https://db.test/storage/v1/object/sign/receipts/auction-receipts/u1/a.pdf?token=t');
    expect(items[1].receipt_url).toBeNull();
  });
});

describe('opening proofs in the admin', () => {
  it('signs new paths and the old permanent address', async () => {
    fake.files.set('payment-proofs/donations/a.pdf', { bytes: PDF, type: 'application/pdf' });
    fake.files.set('payment-proofs/1768000000000_ab c.pdf', { bytes: PDF, type: 'application/pdf' });
    fake.rows.donations = [{ id: 1, proof_url: 'donations/a.pdf' }, { id: 2, proof_url: OLD }, { id: 3, proof_url: null }, { id: 4, proof_url: 'donations/gone.pdf' }, { id: 5, proof_url: 'https://evil.test/a.pdf' }];
    const rows = await (await adminDonations(new Request('https://site.test/api/admin/donations'))).json();
    expect(rows.map((row: any) => [row.has_proof, row.proof_url])).toEqual([
      [true, 'https://db.test/storage/v1/object/sign/payment-proofs/donations/a.pdf?token=t'],
      [true, 'https://db.test/storage/v1/object/sign/payment-proofs/1768000000000_ab c.pdf?token=t'],
      [false, null], [true, null], [true, null],
    ]);
  });

  it('finds the bucket in an address and does not break on a bad one', () => {
    expect(locateReceipt('u1/b1/file.pdf')).toEqual({ bucket: 'receipts', path: 'u1/b1/file.pdf' });
    expect(locateReceipt('https://db.test/storage/v1/object/sign/receipts/u1/a.pdf?token=x')).toEqual({ bucket: 'receipts', path: 'u1/a.pdf' });
    expect(locateReceipt('https://db.test/storage/v1/object/public/site-content/a.png')).toBeNull();
    expect(locateReceipt('https://db.test/storage/v1/object/public/receipts/%E0%A4%A')).toBeNull();
  });

  it('answers with nothing instead of failing the page when storage is down', async () => {
    fake.storageDown = true;
    expect((await signReceipts(['a.pdf'])).size).toBe(0);
  });
});
