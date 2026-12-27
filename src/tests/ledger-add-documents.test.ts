import { describe, expect, it } from 'vitest';

import { markSame, placeProblem, sha256Of, sizeProblem, willAdd, type AddItem } from '../components/admin/contabilidade/files/adding';
import { trashDaysLeft } from '../lib/ledger/files-rules';

const item = (key: string, change: Partial<AddItem> = {}): AddItem => ({
  key, name: `${key}.pdf`, file: new File(['x'], `${key}.pdf`), sha256: key, checked: true, problem: null, twin: null, sameAs: null,
  keep: false, movement: null, status: 'ready', error: null, ...change,
});
const movement = { id: 'm', date: '2026-11-09', period: '2026-11', who: 'Energia', description: '', amount: -10, category: '', status: '', documents: 0, needsDocument: true };
const twin = { id: 't', fileName: 'luz.pdf', path: 'Casa', trashed: false };

describe('adding several documents', () => {
  it('counts the first of two equal files and says which one the other repeats', () => {
    const [first, second, other] = markSame([item('a', { sha256: 'x' }), item('b', { sha256: 'x' }), item('c')]);
    expect([first.sameAs, second.sameAs, other.sameAs]).toEqual([null, 'a.pdf', null]);
    // Once the first leaves the list, the second is no longer a repeat.
    expect(markSame([second, other])[0].sameAs).toBeNull();
  });

  it('leaves out what is repeated, too large or already stored, unless the admin insists', () => {
    expect(willAdd(item('a'))).toBe(true);
    expect(willAdd(item('a', { twin }))).toBe(false);
    expect(willAdd(item('a', { twin, keep: true }))).toBe(true);
    expect(willAdd(item('a', { problem: 'grande' }))).toBe(false);
    expect(willAdd(item('a', { status: 'done' }))).toBe(false);
    expect(willAdd(item('a', { status: 'failed' }))).toBe(true);
  });

  it('asks for a folder only while a file has no payment either', () => {
    expect(placeProblem([item('a'), item('b')], '')).toMatch(/cada um/);
    expect(placeProblem([item('a')], '')).toMatch(/liga-o/);
    expect(placeProblem([item('a'), item('b')], 'casa')).toBeNull();
    expect(placeProblem([item('a', { movement })], '')).toBeNull();
    // What stays out does not need a place.
    expect(placeProblem([item('a', { movement }), item('b', { twin })], '')).toBeNull();
  });

  it('says how big a file is when it does not fit', () => {
    expect(sizeProblem(0)).toMatch(/vazio/);
    expect(sizeProblem(12 * 1024 * 1024)).toBe('Tem 12 MB e o máximo são 9 MB.');
    expect(sizeProblem(9 * 1024 * 1024)).toBeNull();
  });

  it('reads the same fingerprint as the server', async () => {
    expect(await sha256Of(new Blob(['abc']))).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });
});

describe('days left in the trash', () => {
  const now = new Date('2026-12-27T12:00:00Z');
  it('counts down from 30 and never goes below zero', () => {
    expect(trashDaysLeft('2026-12-27T12:00:00Z', now)).toBe(30);
    expect(trashDaysLeft('2026-11-28T12:00:00Z', now)).toBe(1);
    expect(trashDaysLeft('2026-11-01T12:00:00Z', now)).toBe(0);
  });
});
