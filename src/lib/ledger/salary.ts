import { aliasKey } from './alias-rules';
import { documentPeriod } from './areas';
import { formatPeriod, sumAmounts } from './format';

/** The category of a salary. The database code is older than the word the page uses. */
export const SALARY = 'remuneracao';

export function shiftPeriod(period: string, months: number): string {
  const [year, month] = period.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1 + months, 1)).toISOString().slice(0, 7);
}

/** Paid in the last days of the month, or in the first ones of the next. */
export function salaryMonth(bookingDate: string): string {
  const period = bookingDate.slice(0, 7);
  return Number(bookingDate.slice(8, 10)) <= 10 ? shiftPeriod(period, -1) : period;
}

/** "PAGAMENTO TSU - TRANSFERENCIA 123456789202611" → "2026-11": the reference is the tax number and the month. */
export function socialSecurityMonth(description: string): string | null {
  if (!/\bTSU\b/i.test(description)) return null;
  const match = description.trim().match(/(?<!\d)\d{9}(20\d{2})(0[1-9]|1[0-2])$/);
  return match ? `${match[1]}-${match[2]}` : null;
}

const plain = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const MONTH = /(?<![a-z])(jan(?:eiro)?|fev(?:ereiro)?|mar(?:co)?|abr(?:il)?|maio?|jun(?:ho)?|jul(?:ho)?|ago(?:sto)?|set(?:embro)?|out(?:ubro)?|nov(?:embro)?|dez(?:embro)?)(?![a-z])[ _-]*(20\d{2}|\d{2})?(?!\d)/g;

/** The month in names like "CP_vencimento_NOV26.pdf". Without a year, the last such month before the file was saved. */
export function fileMonth(fileName: string, savedAt: string): string | null {
  const found = [...plain(fileName).matchAll(MONTH)];
  if (found.length > 1) return null;
  if (!found.length) return documentPeriod(fileName, null, null);
  const month = String(MONTHS.indexOf(found[0][1].slice(0, 3)) + 1).padStart(2, '0');
  const written = found[0][2];
  if (written) return `${written.length === 2 ? `20${written}` : written}-${month}`;
  const saved = savedAt.slice(0, 7);
  const sameYear = `${saved.slice(0, 4)}-${month}`;
  return sameYear > saved ? shiftPeriod(sameYear, -12) : sameYear;
}

export type PaperKind = 'salary' | 'social' | 'tax';
/** Which of the month's three payments a file is about, by its name. */
export function paperKind(fileName: string): PaperKind | null {
  const name = plain(fileName);
  if (/vencimento|salario|ordenado/.test(name)) return 'salary';
  if (/seguranca.?social|(?<![a-z])tsu(?![a-z])/.test(name)) return 'social';
  // "Retenção" alone is not enough: the one of the "recibos verdes" is another payment.
  if (/(?<![a-z])irs/.test(name) && !/verde/.test(name)) return 'tax';
  return null;
}

export const monthWord = (period: string) => formatPeriod(period).split(' ')[0].toLowerCase();

type Line = { amount: number; description: string; bookingDate: string; categoryCode: string | null; suggestedCategoryCode: string | null };

export const isSalary = (line: Line) => line.amount < 0 && (line.categoryCode || line.suggestedCategoryCode) === SALARY;

/** What a salary or a social security payment is about, instead of the bank's reference. */
export function monthNote(line: Line): string | null {
  if (isSalary(line)) return `Salário de ${monthWord(salaryMonth(line.bookingDate))}`;
  const month = line.amount < 0 ? socialSecurityMonth(line.description) : null;
  return month && `Salários de ${monthWord(month)}`;
}

export type SalaryRow = {
  id: string; booking_date: string; amount: number | string; description_raw: string; counterparty_name: string | null;
  category_code: string | null; status: string; paper_document: boolean;
};
export type SalaryFile = { id: string; fileName: string; savedAt: string; kind: string | null; movementId: string | null };

export type Payment = {
  id: string; date: string; amount: number;
  /** The person, for a salary. */
  person: string | null;
  confirmed: boolean;
  /** `proof`: only the bank's proof of transfer, not the payslip. */
  paper: 'ok' | 'proof' | 'missing';
};
export type SalaryPerson = { key: string; name: string; bankName: string };
export type SalaryMonth = {
  month: string; salaries: Payment[]; socialSecurity: Payment[]; tax: Payment[];
  total: number;
  /** The State's two payments are known: the total is final. */
  whole: boolean;
};
export type LoosePapers = { month: string; kind: PaperKind; files: { id: string; fileName: string }[]; options: Payment[] };
export type SalaryOverview = {
  people: SalaryPerson[];
  /** Newest first. */
  months: SalaryMonth[];
  /** Paid to someone who gets a salary, but filed as an ordinary expense. */
  misfiled: Payment[];
  /** Already in the folders, about one of these months and joined to no payment. */
  loose: LoosePapers[];
};

/** Whoever had a salary as the last payment confirmed, by the bank's date. Correcting an old one changes nothing. */
export function salaryKeys(rows: Pick<SalaryRow, 'booking_date' | 'counterparty_name' | 'category_code' | 'status'>[]): Set<string> {
  const last = new Map<string, { date: string; salary: boolean }>();
  for (const row of rows) {
    const key = aliasKey(row.counterparty_name);
    if (!key || !row.category_code || row.status !== 'reconciled') continue;
    const known = last.get(key);
    if (!known || row.booking_date >= known.date) last.set(key, { date: row.booking_date, salary: row.category_code === SALARY });
  }
  return new Set([...last].filter(([, { salary }]) => salary).map(([key]) => key));
}

/** One line per month: the salaries, and what the State got because of them. */
export function buildSalaries(rows: SalaryRow[], files: SalaryFile[], names: Map<string, string> = new Map()): SalaryOverview {
  const live = rows.filter(row => Number(row.amount) < 0 && row.status !== 'ignored').sort((a, b) => a.booking_date.localeCompare(b.booking_date));
  const keys = salaryKeys(live);
  const keyOf = (row: SalaryRow) => aliasKey(row.counterparty_name) || '';
  const paid = live.filter(row => row.category_code === SALARY || (!row.category_code && keys.has(keyOf(row))));
  const state = live.filter(row => row.category_code === 'impostos');

  const joined = new Map<string, SalaryFile[]>();
  for (const file of files) if (file.movementId) joined.set(file.movementId, [...(joined.get(file.movementId) || []), file]);
  const about = (file: SalaryFile, kind: PaperKind, month: string) => paperKind(file.fileName) === kind && fileMonth(file.fileName, file.savedAt) === month;

  const people = new Map<string, SalaryPerson>();
  for (const row of paid) {
    const key = keyOf(row);
    if (key) people.set(key, { key, name: names.get(key) || row.counterparty_name!, bankName: row.counterparty_name! });
  }
  const payment = (row: SalaryRow): Payment => {
    const papers = joined.get(row.id) || [];
    const isProof = (file: SalaryFile) => file.kind !== 'recibo' && !/recibo/.test(plain(file.fileName)) && (file.kind === 'comprovativo' || /^cp[ _-]|comprovativo/.test(plain(file.fileName)));
    const salary = !socialSecurityMonth(row.description_raw) && row.category_code !== 'impostos';
    return {
      id: row.id, date: row.booking_date, amount: Math.abs(Number(row.amount)),
      person: salary ? names.get(keyOf(row)) || row.counterparty_name : null,
      confirmed: row.status === 'reconciled',
      paper: row.paper_document ? 'ok' : !papers.length ? 'missing' : salary && papers.every(isProof) ? 'proof' : 'ok',
    };
  };

  const months: SalaryMonth[] = [...new Set(paid.map(row => salaryMonth(row.booking_date)))].sort().reverse().map(month => {
    const salaries = paid.filter(row => salaryMonth(row.booking_date) === month).map(payment);
    const socialSecurity = state.filter(row => socialSecurityMonth(row.description_raw) === month).map(payment);
    // The bank's reference says nothing about the IRS: only the paper joined to the payment does.
    const tax = state.filter(row => !socialSecurityMonth(row.description_raw) && (joined.get(row.id) || []).some(file => about(file, 'tax', month))).map(payment);
    return {
      month, salaries, socialSecurity, tax,
      total: sumAmounts([...salaries, ...socialSecurity, ...tax].map(item => item.amount)),
      whole: socialSecurity.length > 0 && tax.length > 0,
    };
  });

  const alone = files.filter(file => !file.movementId);
  const loose = months.flatMap(({ month, salaries, socialSecurity, tax }) => (['salary', 'social', 'tax'] as const).map((kind): LoosePapers => ({
    month, kind,
    files: alone.filter(file => about(file, kind, month)).map(({ id, fileName }) => ({ id, fileName })),
    options: kind === 'salary' ? salaries : kind === 'social' ? socialSecurity : tax.length ? tax
      // Due the month after. Without a paper, any payment to the State could be it: the admin says which.
      : state.filter(row => row.booking_date.slice(0, 7) === shiftPeriod(month, 1) && !socialSecurityMonth(row.description_raw) && !joined.has(row.id)).map(payment),
  }))).filter(item => item.files.length && item.options.length);

  return {
    people: [...people.values()], months, loose,
    misfiled: live.filter(row => row.category_code === 'outra_despesa' && keys.has(keyOf(row))).map(payment).reverse(),
  };
}
