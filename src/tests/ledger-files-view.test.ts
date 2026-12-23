import { describe, expect, it } from 'vitest';

import { demoMovements } from '../components/admin/contabilidade/demo-data';
import { demoFilesApi } from '../components/admin/contabilidade/demo-files';
import { byMonth, pathFrom, type FileRow, type Movement, type Tree } from '../components/admin/contabilidade/files/shared';
import { bankDebitGuess, missingDocument, needsInvoiceFile } from '../components/admin/contabilidade/ui';
import { AREAS } from '../lib/ledger/areas';

const paid = (date: string): FileRow['links'][number] => ({ type: 'bank_transaction', targetId: date, label: '', movement: { id: date, date, period: date.slice(0, 7) } as Movement });
const file = (id: string, period: string | null, links: FileRow['links'] = []) => ({ id, period, links, folderPath: ['2026', 'Viagens e peregrinações', 'Aéreo'] }) as unknown as FileRow;

describe('files by month', () => {
  it('goes by the month of the payment, newest first, undated last', () => {
    const groups = byMonth([file('a', null), file('b', '2026-12', [paid('2027-01-05')]), file('c', '2026-10')], 2026);
    expect(groups.map(group => group.period)).toEqual(['2027-01', '2026-10', null]);
  });

  it('shows a file paid in two years under the year being looked at', () => {
    const both = file('a', '2026-12', [paid('2026-12-30'), paid('2027-01-05')]);
    expect(byMonth([both], 2027)[0].period).toBe('2027-01');
    expect(byMonth([both], 2026)[0].period).toBe('2026-12');
  });

  it('does not repeat the folder already on screen', () => {
    expect(pathFrom(file('a', null), 2)).toBe('Aéreo');
    expect(pathFrom(file('a', null), null)).toBe('Viagens e peregrinações / Aéreo');
  });
});

describe('what still needs an invoice', () => {
  it('leaves out a line that reads like a bank fee', () => {
    const guesses = demoMovements().filter(movement => missingDocument(movement) && bankDebitGuess(movement));
    expect(guesses.length).toBeGreaterThan(0);
    expect(guesses.some(needsInvoiceFile)).toBe(false);
  });
});

describe('example files', () => {
  it('have the 8 areas in each year and refuse every change', async () => {
    const tree = await demoFilesApi('/api/admin/contabilidade/pastas') as Tree;
    for (const year of [2026, 2027]) expect(tree.folders.filter(folder => folder.year === year && folder.area)).toHaveLength(AREAS.length);
    await expect(demoFilesApi('/api/admin/contabilidade/pastas', { method: 'POST' })).rejects.toThrow('exemplo');
  });
});
