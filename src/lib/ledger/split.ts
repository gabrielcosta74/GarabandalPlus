/*
 * One bank movement that pays two things (a donation and the annual fee).
 * The bank line stays whole; its parts are the payments linked to it, each with
 * its own amount and FR. Pure, so the server, the reports and the UI agree.
 */

import { seriesCode } from '../factpt/series';

export type SplitKind = 'donation' | 'quota';

export type SplitPart = {
  kind: SplitKind;
  amount: number;
  label: string;
  targetId: string;
};

export type SplitPartState = SplitPart & {
  invoiceRef: string | null;
  state: 'issued' | 'processing' | 'failed';
};

type PaymentLink = { target_type: string; target_id: string | null; amount?: number | string | null; label?: string | null };

export const SPLIT_CATEGORY: Record<SplitKind, 'doacao' | 'quota'> = { donation: 'doacao', quota: 'quota' };
export const SPLIT_SOURCE_TABLE: Record<SplitKind, string> = { donation: 'donations', quota: 'pagamentos_quotas' };

const cents = (value: number) => Math.round(value * 100);

/** Null for every ordinary movement: only two or more linked parts make a split. */
export function splitPartsOf(links: PaymentLink[]): SplitPart[] | null {
  const parts = links
    .filter(link => (link.target_type === 'donation' || link.target_type === 'quota') && link.target_id)
    .map(link => ({
      kind: link.target_type as SplitKind,
      amount: Number(link.amount),
      label: link.label || '',
      targetId: String(link.target_id),
    }))
    .sort((a, b) => a.kind.localeCompare(b.kind));
  return parts.length >= 2 ? parts : null;
}

/** What each category received: the parts of a split, or the whole movement. */
export function categoryShares(
  movement: { amount: number; category_code: string | null },
  parts: { kind: SplitKind; amount: number }[] | null | undefined,
): { category: string | null; amount: number }[] {
  if (!parts || parts.length < 2 || parts.reduce((sum, part) => sum + cents(part.amount), 0) !== cents(movement.amount)) {
    return [{ category: movement.category_code, amount: movement.amount }];
  }
  return parts.map(part => ({ category: SPLIT_CATEGORY[part.kind], amount: part.amount }));
}

export function partState(document: { factpt_number: string | null; status: string } | null | undefined): Pick<SplitPartState, 'invoiceRef' | 'state'> {
  if (document?.factpt_number && ['issued', 'email_failed'].includes(document.status)) {
    return { invoiceRef: document.factpt_number, state: 'issued' };
  }
  // Without a request there is nothing on its way: the admin has to look.
  // A held document (needs data, possible duplicate) waits for a person too.
  if (!document || ['failed', 'needs_data', 'awaiting_approval'].includes(document.status)) return { invoiceRef: null, state: 'failed' };
  return { invoiceRef: null, state: 'processing' };
}

/** The donation is whatever the bank received beyond the fee. Null when there is no valid split. */
export function donationShare(total: number, quotaAmount: number): number | null {
  if (!Number.isFinite(quotaAmount) || quotaAmount <= 0 || Math.abs(quotaAmount * 100 - cents(quotaAmount)) > 1e-6) return null;
  const rest = cents(total) - cents(quotaAmount);
  return rest > 0 ? rest / 100 : null;
}

/** Years the fee may pay for, and the first one still unpaid. */
export function feeYears(bookingDate: string, nextFee: string | null): { years: number[]; suggested: number | null } {
  const booking = Number(bookingDate.slice(0, 4));
  const years = [booking, booking + 1].filter(year => !nextFee || nextFee < `${year + 1}-01-31`);
  return { years, suggested: years[0] ?? null };
}

/** The usual annual fee, offered as the starting value of the fee part. */
export const USUAL_FEE = 25;

/** What each FR will say. A test keeps these equal to what is really sent to FACT.pt. */
export function splitInvoiceTexts(quotaYear: number): Record<SplitKind, { series: string; item: string; comment: string }> {
  return {
    donation: { series: seriesCode('D'), item: 'Doação - Associação do Apostolado de Garabandal', comment: 'Doação sem contrapartidas' },
    quota: { series: seriesCode('Q'), item: 'Pagamento quota anual - Membro Associado do Apostolado de Garabandal', comment: `Pagamento da quota relativo ao ano de ${quotaYear}` },
  };
}

/** One member the fee may belong to, for the admin to pick. */
export type SplitMember = {
  id: string;
  name: string;
  number: string;
  email: string;
  nif: string | null;
  address: string;
  zip: string;
  city: string;
  country: string;
  nextFee: string | null;
  /** How the bank name compares; "search" when the admin looked the member up. */
  match: 'exact' | 'partial' | 'search';
};
