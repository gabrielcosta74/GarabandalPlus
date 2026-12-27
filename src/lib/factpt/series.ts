import type { FactPtSeriesCode, FactPtSeriesLetter } from './types';

/*
 * The FACT.pt series change every year: the admin links each API key to the new
 * series by hand. FACT.pt cannot tell which series a key is linked to, so the
 * app keeps the year itself and proves it with the first FR of that year.
 * Pure, so the worker, the route and the panel agree.
 */

export const SERIES_LETTERS = ['D', 'Q', 'L'] as const satisfies readonly FactPtSeriesLetter[];

export const SERIES_LABEL: Record<FactPtSeriesLetter, string> = {
  D: 'Donativos e peregrinações',
  Q: 'Quotas',
  L: 'Loja',
};

export type SeriesRow = {
  letter: FactPtSeriesLetter;
  year: number;
  activated_at: string;
  verified_at: string | null;
  first_number: string | null;
  problem_number: string | null;
  problem_at: string | null;
};

/** The FR that proves a new series, while it has not done so yet. */
export type FirstDocument = {
  status: string;
  factpt_document_id: string | null;
  email_attempt_count?: number | null;
};

export type SeriesState =
  | 'on'
  | 'paused'
  /** The year turned and the series did not: nothing goes out. */
  | 'stopped'
  /** Already changed for next year: starts by itself on 1 January. */
  | 'scheduled'
  /** Changed, waiting for a payment to prove it. */
  | 'first'
  | 'checking'
  /** The first FR went out, or may have, but its number could not be read. */
  | 'stuck'
  | 'wrong';

export function lisbonDate(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Lisbon', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(now);
}

export const lisbonYear = (now: Date = new Date()) => Number(lisbonDate(now).slice(0, 4));

export function seriesCode(letter: FactPtSeriesLetter, year: number = lisbonYear()): FactPtSeriesCode {
  return `${year}${letter}` as FactPtSeriesCode;
}

export function seriesState(
  row: SeriesRow,
  context: { year: number; paused: boolean; first: FirstDocument | null },
): SeriesState {
  if (row.year < context.year) return 'stopped';
  if (row.problem_at) return 'wrong';
  if (row.year > context.year) return 'scheduled';
  if (context.paused) return 'paused';
  if (row.verified_at) return 'on';
  if (!context.first) return 'first';
  const { status, email_attempt_count: attempts } = context.first;
  if (status === 'processing' || (status === 'email_failed' && Number(attempts || 0) < 5)) return 'checking';
  return 'stuck';
}

/** Put on a payment from an earlier year: the admin invoices it by hand on FACT.pt. */
export const PREVIOUS_YEAR_PAYMENT = 'previous_year_payment';
export const PREVIOUS_YEAR_MESSAGE = 'Pagamento de um ano anterior. Emita esta FR à mão na FACT.pt.';

export const isFromPreviousYear = (paidAt: string, now: Date = new Date()) =>
  lisbonYear(new Date(paidAt)) < lisbonYear(now);

/** From mid December the panel explains the change and lets the admin prepare it. */
export const SERIES_CHANGE_OPENS = '12-15';

/** The year a series can be switched to today, or null when there is nothing to change. */
export function nextSeriesYear(row: Pick<SeriesRow, 'year'>, today: string): number | null {
  const year = Number(today.slice(0, 4));
  if (row.year < year) return year;
  if (row.year === year && today.slice(5) >= SERIES_CHANGE_OPENS) return year + 1;
  return null;
}

const NUMBER = /(?:^|\s)(\d{4}[A-Z]+)\/(\d+)$/;

/** Compares an issued number ("FR 2027D/1") with the series it should be in. */
export function checkIssuedNumber(
  expected: string,
  number: string | null | undefined,
): 'right' | 'wrong' | 'unknown' {
  const issued = String(number || '').trim().toUpperCase().match(NUMBER)?.[1];
  if (!issued) return 'unknown';
  return issued === expected ? 'right' : 'wrong';
}

export function numberInSeries(number: string | null | undefined): number | null {
  const match = String(number || '').trim().toUpperCase().match(NUMBER);
  return match ? Number(match[2]) : null;
}
