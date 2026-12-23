import { addDays } from './invoice-safety';

/*
 * "FECHO TPA" and "FECHO P.SERV." are not payments: each is the sum of
 * everything the site received by MB WAY (TPA) or by Multibanco reference
 * (P.SERV.) on one day, paid by the bank the day after. Every payment inside
 * already has its own FR, so a close is never invoiced: it is linked to them.
 * Pure, so the server and the UI agree.
 */

export type CloseRail = 'mbway' | 'multibanco';

export const RAIL_NAME: Record<CloseRail, string> = { mbway: 'MB WAY', multibanco: 'Multibanco' };

export type ClosePaymentKind = 'doacao' | 'peregrinacao' | 'quota' | 'loja';

/** One site payment, as recorded for FACT.pt. */
export type SitePayment = {
  id: string;
  kind: ClosePaymentKind;
  name: string | null;
  amount: number;
  /** Day (Lisbon) the payment was confirmed. */
  paidOn: string;
  /** What the site recorded: "mbway", "reduniq_pix"… Often just "reduniq_card" for everything. */
  declaredMethod: string | null;
  transactionId: string | null;
  invoiceRef: string | null;
};

export type ClosePayment = Pick<SitePayment, 'id' | 'kind' | 'name' | 'amount' | 'paidOn' | 'invoiceRef'>;

export type TerminalClose = {
  rail: CloseRail;
  paidOn: string;
  /**
   * linked: tied to its FRs. matched: the only payments that add up to it.
   * choose: more than one combination fits, or none does; a person decides.
   */
  state: 'linked' | 'matched' | 'choose';
  /** The payments inside; with "choose", the ones it may contain. */
  payments: ClosePayment[];
};

const cents = (value: number) => Math.round(value * 100);

/** Which rail a close belongs to and the day its payments were made. */
export function readClose(description: string, valueDate: string): { rail: CloseRail; paidOn: string } | null {
  const text = description.toUpperCase().replace(/\s+/g, ' ').trim();
  if (/^FECHO TPA/.test(text)) return { rail: 'mbway', paidOn: addDays(valueDate, -1) };
  if (!/^FECHO P\.? ?SERV/.test(text)) return null;
  // "202610141-44690" carries the day itself: 2026-10-14.
  const day = text.match(/(\d{4})(\d{2})(\d{2})\d-/);
  return { rail: 'multibanco', paidOn: day ? `${day[1]}-${day[2]}-${day[3]}` : addDays(valueDate, -1) };
}

/**
 * "certain": must be inside. "possible": may be. null: came another way.
 * The gateway's id is trusted before the method the site recorded, because the
 * person can change method on the payment page. Ids seen in production: "s2" and
 * 18 more characters for MB WAY / Multibanco, 22 digits for cards, a UUID for PIX.
 */
export function railFit(payment: Pick<SitePayment, 'declaredMethod' | 'transactionId'>, rail: CloseRail): 'certain' | 'possible' | null {
  const id = payment.transactionId || '';
  const national = /^s2[0-9A-Za-z]{18}$/.test(id);
  if (id && !national && (/^\d{22}$/.test(id) || /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(id))) return null;
  const method = (payment.declaredMethod || '').toLowerCase();
  if (/mb ?way/.test(method)) return rail === 'mbway' ? 'certain' : null;
  if (/multibanco/.test(method)) return rail === 'multibanco' ? 'certain' : null;
  if (national) return 'possible';
  if (/pix|transfer|manual|paypal|stripe/.test(method) || method === 'card') return null;
  return 'possible';
}

const MAX_COMBINATIONS = 50;
const MAX_STEPS = 100_000;

/** Every way to reach the target, or null when there are too many to be worth telling apart. */
function combinations(payments: SitePayment[], target: number): SitePayment[][] | null {
  const found: SitePayment[][] = [];
  const sorted = payments.filter(payment => cents(payment.amount) > 0).sort((a, b) => b.amount - a.amount);
  // What is still reachable from each position: a branch that cannot get there is dropped.
  const rest = new Array<number>(sorted.length + 1).fill(0);
  for (let index = sorted.length - 1; index >= 0; index -= 1) rest[index] = rest[index + 1] + cents(sorted[index].amount);
  let steps = 0;
  const walk = (index: number, left: number, chosen: SitePayment[]): boolean => {
    steps += 1;
    if (steps > MAX_STEPS || found.length > MAX_COMBINATIONS) return false;
    if (left === 0) { found.push(chosen); return true; }
    for (let next = index; next < sorted.length && rest[next] >= left; next += 1) {
      const value = cents(sorted[next].amount);
      if (value <= left && !walk(next + 1, left - value, [...chosen, sorted[next]])) return false;
    }
    return true;
  };
  return walk(0, target, []) && found.length <= MAX_COMBINATIONS ? found : null;
}

const visible = ({ id, kind, name, amount, paidOn, invoiceRef }: SitePayment): ClosePayment => ({ id, kind, name, amount, paidOn, invoiceRef });

export function matchClose(amount: number, close: { rail: CloseRail; paidOn: string }, payments: SitePayment[]): TerminalClose {
  const day = payments.filter(payment => payment.paidOn === close.paidOn);
  const certain = day.filter(payment => railFit(payment, close.rail) === 'certain');
  const possible = day.filter(payment => railFit(payment, close.rail) === 'possible');

  const left = cents(amount) - certain.reduce((sum, payment) => sum + cents(payment.amount), 0);
  if (left >= 0) {
    const options = combinations(possible, left) || [];
    // The gateway id says "national"; without one the method is only a guess.
    const guesses = (rows: SitePayment[]) => rows.filter(payment => !payment.transactionId).length;
    const fewest = Math.min(...options.map(guesses));
    const best = options.filter(option => guesses(option) === fewest);
    if (best.length === 1 && certain.length + best[0].length > 0) {
      const chosen = new Set([...certain, ...best[0]]);
      return { ...close, state: 'matched', payments: day.filter(payment => chosen.has(payment)).map(visible) };
    }
  }
  return { ...close, state: 'choose', payments: [...certain, ...possible].map(visible) };
}

/** Ready to be linked: the payments are known and every one has its FR. */
export function closeReady(close: TerminalClose | null | undefined): boolean {
  return close?.state === 'matched' && close.payments.every(payment => !!payment.invoiceRef);
}

/** True when the chosen payments add up to exactly what the bank paid and all have an FR. */
export function selectionFits(amount: number, chosen: ClosePayment[]): boolean {
  return chosen.length > 0 && chosen.every(payment => !!payment.invoiceRef)
    && chosen.reduce((sum, payment) => sum + cents(payment.amount), 0) === cents(amount);
}
