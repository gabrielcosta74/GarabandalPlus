import 'server-only';

import { createAdminNotification } from '../admin-notifications';
import { aliasKey } from './alias-rules';
import { addDays } from './invoice-safety';
import { SALARY, buildSalaries, monthWord, salaryKeys, salaryMonth, type SalaryFile, type SalaryOverview, type SalaryRow } from './salary';
import { db } from './server';

const COLUMNS = 'id, booking_date, amount, description_raw, counterparty_name, category_code, status, paper_document';

/** Every payment to whoever ever got a salary, whatever it was filed as. */
async function loadPeopleRows(): Promise<SalaryRow[]> {
  const salaries = await db().from('bank_transactions').select('counterparty_name').eq('category_code', SALARY).lt('amount', 0);
  if (salaries.error) throw salaries.error;
  const names = [...new Set((salaries.data || []).map(row => row.counterparty_name as string | null).filter((name): name is string => !!name))];
  if (!names.length) return [];
  const { data, error } = await db().from('bank_transactions').select(COLUMNS).in('counterparty_name', names).lt('amount', 0).order('booking_date');
  if (error) throw error;
  return (data || []) as SalaryRow[];
}

export const loadSalaryKeys = async () => salaryKeys(await loadPeopleRows());

/** The bank cuts and mixes names: the admin may have written the right one. */
async function loadNames(keys: string[]): Promise<Map<string, string>> {
  if (!keys.length) return new Map();
  const { data, error } = await db().from('counterparty_aliases').select('alias_normalized, display_name').in('alias_normalized', keys);
  if (error) throw error;
  return new Map((data || []).filter(row => row.display_name).map(row => [row.alias_normalized as string, row.display_name as string]));
}

const keysOf = (rows: SalaryRow[]) => [...new Set(rows.map(row => aliasKey(row.counterparty_name)).filter((key): key is string => !!key))];

/** Bank name → the name to show, for whoever gets a salary. */
export async function loadSalaryNames(): Promise<Map<string, string>> {
  const rows = await loadPeopleRows();
  const names = await loadNames(keysOf(rows));
  return new Map(rows.flatMap(({ counterparty_name: bankName }) => {
    const name = names.get(aliasKey(bankName) || '');
    return bankName && name ? [[bankName, name] as const] : [];
  }));
}

/** Everything about salaries, month by month. Reads only. */
export async function loadSalaries(): Promise<SalaryOverview> {
  const people = await loadPeopleRows();
  if (!people.length) return buildSalaries([], []);
  const [state, names] = await Promise.all([
    db().from('bank_transactions').select(COLUMNS).eq('category_code', 'impostos').lt('amount', 0).gte('booking_date', people[0].booking_date),
    loadNames(keysOf(people)),
  ]);
  if (state.error) throw state.error;
  const rows = [...people, ...((state.data || []) as SalaryRow[])];

  type Doc = { id: string; file_name: string | null; created_at: string; doc_kind: string | null };
  const [links, loose] = await Promise.all([
    db().from('ledger_document_links').select('bank_transaction_id, expense_documents(id, file_name, created_at, doc_kind)').in('bank_transaction_id', rows.map(row => row.id)),
    db().from('expense_documents').select('id, file_name, created_at, doc_kind, ledger_document_links(id)')
      .or('file_name.ilike.%vencimento%,file_name.ilike.%sal_rio%,file_name.ilike.%ordenado%,file_name.ilike.%seguran_a%social%,file_name.ilike.%tsu%,file_name.ilike.%irs%'),
  ]);
  if (links.error || loose.error) throw links.error || loose.error;
  const file = (doc: Doc, movementId: string | null): SalaryFile => ({ id: doc.id, fileName: doc.file_name || '', savedAt: doc.created_at, kind: doc.doc_kind, movementId });
  const files = [
    ...((links.data || []) as unknown as { bank_transaction_id: string; expense_documents: Doc | null }[])
      .flatMap(link => (link.expense_documents ? [file(link.expense_documents, link.bank_transaction_id)] : [])),
    ...((loose.data || []) as unknown as (Doc & { ledger_document_links: unknown[] })[])
      .filter(doc => !doc.ledger_document_links.length).map(doc => file(doc, null)),
  ];
  return buildSalaries(rows, files, names);
}

/** The name to show for someone paid a salary. The bank's own stays in the movement. */
export async function renameSalaryPerson(key: string, name: string): Promise<boolean> {
  const { data, error } = await db().from('counterparty_aliases')
    .update({ display_name: name, updated_at: new Date().toISOString() }).eq('alias_normalized', key).select('id');
  if (error) throw error;
  return !!data?.length;
}

/** Older than this it is history (an imported statement), not news. */
const NEWS_DAYS = 14;

/** Tells the admins when a salary leaves the bank. Told once per movement. */
export async function announceSalaries(today = new Date().toISOString().slice(0, 10)): Promise<{ salaries: number }> {
  const rows = await loadPeopleRows();
  const keys = salaryKeys(rows);
  const news = rows.filter(row => row.status !== 'ignored' && row.booking_date >= addDays(today, -NEWS_DAYS)
    && (row.category_code === SALARY || (!row.category_code && keys.has(aliasKey(row.counterparty_name) || ''))));
  const names = await loadNames(keysOf(news));
  for (const row of news) {
    const name = names.get(aliasKey(row.counterparty_name) || '') || row.counterparty_name;
    await createAdminNotification(
      'salary', 'Salário pago',
      `${name}, ${monthWord(salaryMonth(row.booking_date))} - EUR ${Math.abs(Number(row.amount)).toFixed(2)}`,
      `/admin/contabilidade?mes=${row.booking_date.slice(0, 7)}&movimento=${row.id}`,
      `salary:${row.id}`,
    );
  }
  return { salaries: news.length };
}
