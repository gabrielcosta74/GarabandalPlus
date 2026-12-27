import { sumAmounts } from '../../../lib/ledger/format';
import type { LedgerMovement } from './types';

/**
 * Opening balance = first balance minus its own movement.
 * Statement files carry a balance on every line; the bank feed does not, so the
 * month then uses the balance worked back from the bank's own figure.
 */
export function monthBalances(movements: LedgerMovement[], fromBank?: { opening: number; closing: number } | null) {
  const withBalance = movements.filter(movement => movement.balanceAfter !== null);
  const income = sumAmounts(movements.filter(m => m.amount > 0).map(m => m.amount));
  const expenses = sumAmounts(movements.filter(m => m.amount < 0).map(m => m.amount));
  if (withBalance.length === 0) {
    if (!fromBank) return null;
    const computed = sumAmounts([fromBank.opening, income, expenses]);
    return { opening: fromBank.opening, income, expenses, closing: fromBank.closing, matches: Math.abs(computed - fromBank.closing) < 0.005, computed };
  }
  const first = withBalance[0];
  const last = withBalance[withBalance.length - 1];
  const opening = sumAmounts([first.balanceAfter as number, -first.amount]);
  const computed = sumAmounts([opening, income, expenses]);
  const closing = last.balanceAfter as number;
  return { opening, income, expenses, closing, matches: Math.abs(computed - closing) < 0.005, computed };
}
