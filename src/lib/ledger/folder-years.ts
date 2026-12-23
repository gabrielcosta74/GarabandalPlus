import { AREAS, areaForCategory, type AreaCode } from './areas';
import { currentLisbonPeriod } from './format';
import { db, isMissingTableError, readAll } from './server';

/**
 * Years and areas: created once, filled by themselves. A file attached to a
 * movement goes to the area of its category, in the year it was paid. A file
 * somebody moved by hand is never moved again.
 */

export type FolderRow = { id: string; parentId: string | null; name: string; year: number | null; area: AreaCode | null };

/** False until 20261224100000 is applied: files then simply stay without a folder. */
export async function yearsReady(): Promise<boolean> {
  const { error } = await db().from('ledger_folders').select('year').limit(1);
  if (!error) return true;
  if (error.code === '42703' || isMissingTableError(error)) return false;
  throw new Error(error.message);
}

export async function ensureYear(year: number): Promise<Map<AreaCode, string>> {
  const { data, error } = await db().rpc('ledger_ensure_year', { p_year: year });
  if (error) throw new Error(error.message);
  const areas = new Map((data || []).map((row: { area: AreaCode; id: string }) => [row.area, row.id] as const));
  if (areas.size !== AREAS.length) throw new Error(`O ano ${year} não tem as ${AREAS.length} áreas.`);
  return areas as Map<AreaCode, string>;
}

type Attached = {
  id: string; folder_id: string | null;
  bank_transactions: { period: string; category_code: string | null; raw: { suggested_category?: string | null } | null } | null;
};
const ATTACHED = 'id, folder_id, bank_transactions!inner(period, category_code, raw)';

/** Files with a movement and no folder yet, for one movement or for all. */
export async function arrangeUnfiled(movementId?: string): Promise<{ filed: number; skipped: number }> {
  const result = { filed: 0, skipped: 0 };
  if (!(await yearsReady())) return result;
  const docs = await readAll<Attached>((from, to) => {
    let query = db().from('expense_documents').select(ATTACHED).is('folder_id', null).not('bank_transaction_id', 'is', null);
    if (movementId) query = query.eq('bank_transaction_id', movementId);
    return query.order('id').range(from, to);
  });
  const years = new Map<number, Map<AreaCode, string>>();
  for (const doc of docs) {
    const movement = doc.bank_transactions;
    const area = areaForCategory(movement?.category_code || movement?.raw?.suggested_category);
    if (!movement || !area) { result.skipped += 1; continue; }
    const year = Number(movement.period.slice(0, 4));
    if (!years.has(year)) years.set(year, await ensureYear(year));
    const { data, error } = await db().from('expense_documents')
      .update({ folder_id: years.get(year)!.get(area) }).eq('id', doc.id).is('folder_id', null).select('id').maybeSingle();
    // P0001: the month is closed. The file stays where it is and still counts.
    if (error && error.code !== 'P0001') throw new Error(error.message);
    if (error || !data) result.skipped += 1; else result.filed += 1;
  }
  return result;
}

/** The movement changed category: its files follow, unless somebody had moved them. */
export async function followCategory(movementId: string, before: string | null, after: string): Promise<void> {
  if (!(await yearsReady())) return;
  const from = areaForCategory(before);
  const to = areaForCategory(after);
  if (from && to && from !== to) {
    const { data: movement, error } = await db().from('bank_transactions').select('period').eq('id', movementId).maybeSingle();
    if (error) throw new Error(error.message);
    if (movement) {
      const areas = await ensureYear(Number(String(movement.period).slice(0, 4)));
      const { error: moveError } = await db().from('expense_documents').update({ folder_id: areas.get(to) })
        .eq('bank_transaction_id', movementId).eq('folder_id', areas.get(from)!);
      if (moveError && moveError.code !== 'P0001') throw new Error(moveError.message);
    }
  }
  await arrangeUnfiled(movementId);
}

/** After each bank read: this year exists, and nothing attached is left without a folder. */
export async function keepYearsReady(): Promise<{ filed: number; skipped: number }> {
  if (!(await yearsReady())) return { filed: 0, skipped: 0 };
  await ensureYear(Number(currentLisbonPeriod().slice(0, 4)));
  return arrangeUnfiled();
}

/** Never lets the filing stop the work that triggered it. */
export async function quietly(step: () => Promise<unknown>): Promise<void> {
  try { await step(); } catch (error) { console.error('Contabilidade: falhou a arrumação do documento', error); }
}

/** A past year with every month that has movements closed: only to look at. */
export async function closedYears(): Promise<Set<number>> {
  const current = Number(currentLisbonPeriod().slice(0, 4));
  const [months, closed] = await Promise.all([
    readAll<{ period: string }>((from, to) => db().from('bank_transactions').select('period')
      .lt('period', `${current}-01`).order('id').range(from, to)),
    db().from('ledger_periods').select('period').eq('status', 'closed').limit(1000),
  ]);
  if (closed.error) throw new Error(closed.error.message);
  const done = new Set((closed.data || []).map(row => row.period as string));
  const open = new Set<number>();
  const years = new Set<number>();
  for (const { period } of months) {
    const year = Number(period.slice(0, 4));
    years.add(year);
    if (!done.has(period)) open.add(year);
  }
  return new Set([...years].filter(year => !open.has(year)));
}

/** The year a folder belongs to, however deep it is. */
export function yearOf(folders: Map<string, FolderRow>, id: string | null): number | null {
  let cursor = id;
  for (let depth = 0; cursor && depth < 25; depth += 1) {
    const folder = folders.get(cursor);
    if (!folder) return null;
    if (folder.year) return folder.year;
    cursor = folder.parentId;
  }
  return null;
}
