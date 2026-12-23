import { closeReady } from '../../../lib/ledger/terminal-close';
import type { LedgerMovement } from './types';
import { isOpen, missingDocument, missingInvoice } from './ui';

/** What the accountant is still waiting for, one reason per movement. */
export type Pending = 'invoice' | 'document' | 'confirm';

/** The FR exists; it only has to be linked. Not the same as having no invoice. */
function invoiceFound(movement: LedgerMovement): boolean {
  if (movement.split) return movement.split.every(part => part.state === 'issued');
  return !!movement.appInvoiceRef
    || (movement.suggestion?.confidence === 'manual' && !!movement.suggestion.invoiceRef)
    || (!!movement.close && closeReady(movement.close));
}

export function pendingOf(movement: LedgerMovement): Pending | null {
  if (movement.status === 'ignored') return null;
  if (missingDocument(movement)) return 'document';
  const noInvoice = missingInvoice(movement);
  if (noInvoice && !invoiceFound(movement)) return 'invoice';
  return noInvoice || isOpen(movement) ? 'confirm' : null;
}
