import { categoryLabel, inboxGroup, isBankDebit, type InboxGroup } from '../../../lib/ledger/categories';
import { closeReady } from '../../../lib/ledger/terminal-close';
import { isSalary } from '../../../lib/ledger/salary';
import type { LedgerMovement } from './types';
import { bankDebitGuess, effectiveCategory, isOpen, missingDocument } from './ui';

/** Fine-grained group a movement falls in. */
export type Section = InboxGroup | 'linked' | 'manual' | 'bank';

/** `confirm` and `link` are settled with one click; `choose` and `attach` open the movement. */
export type Proposal = { action: 'confirm' | 'link' | 'choose' | 'attach'; what: string; why: string };

export function groupFor(movement: LedgerMovement): Section {
  // A split closes with its own two FRs, never through the bulk approval.
  if (movement.split) return 'income';
  if (movement.kind === 'tpa_close' && isOpen(movement)) return closeReady(movement.close) ? 'linked' : 'review';
  if (movement.linkedPaymentId && movement.appInvoiceRef) return 'linked';
  if (movement.suggestion?.confidence === 'manual' && movement.suggestion.invoiceRef) return 'manual';
  if (isBankDebit(movement.amount, movement.categoryCode)) return 'bank';
  // Filed as an expense, but it reads like a bank fee: a question, not a missing file.
  if (bankDebitGuess(movement)) return 'review';
  return inboxGroup({
    amount: movement.amount,
    categoryCode: movement.categoryCode,
    suggestedCategoryCode: movement.suggestedCategoryCode,
    needsDocument: movement.needsDocument,
    hasDocument: movement.documentCount > 0 || movement.paperDocument,
  });
}

/** An approved expense without its invoice is still work to do. */
export const needsWork = (movement: LedgerMovement) => isOpen(movement) || missingDocument(movement);

/** The system is sure: one yes is enough, nothing is issued. */
export const isFound = (movement: LedgerMovement) => ['linked', 'manual', 'safe', 'bank'].includes(groupFor(movement));

/** The three jobs of the month: say yes, find a paper, say what it is. */
export type WorkGroup = 'confirm' | 'attach' | 'choose';
export const workGroup = (movement: LedgerMovement): WorkGroup =>
  (isFound(movement) ? 'confirm' : proposalFor(movement).action === 'attach' ? 'attach' : 'choose');

function safeReason(movement: LedgerMovement, code: string | null): string {
  if (code?.startsWith('liquidacao')) return 'Depósito dos pagamentos do site';
  if (movement.amount > 0) return 'Não precisa de fatura';
  return movement.documentCount > 0 || movement.paperDocument ? 'Já tem documento' : 'Não precisa de documento';
}

/** What the system thinks this movement is, why, and what the admin has to do. */
export function proposalFor(movement: LedgerMovement): Proposal {
  const section = groupFor(movement);
  const code = effectiveCategory(movement);
  const label = code ? categoryLabel(code) : '';
  const { close, suggestion, split } = movement;

  if (split) {
    const issued = split.filter(part => part.state === 'issued').length;
    const failed = split.some(part => part.state === 'failed');
    return { action: 'choose', what: 'Doação e quota', why: failed ? 'Uma das faturas não saiu' : `${issued} de ${split.length} faturas emitidas` };
  }
  if (section === 'linked' && close) {
    const refs = close.payments.map(payment => payment.invoiceRef).filter(Boolean).join(', ');
    return { action: 'link', what: close.payments.length === 1 ? 'Fatura encontrada' : `${close.payments.length} faturas encontradas`, why: refs };
  }
  if (section === 'linked') return { action: 'confirm', what: label || 'Pagamento do site', why: [movement.linkedPaymentLabel, movement.appInvoiceRef].filter(Boolean).join(', ') };
  if (section === 'manual') return { action: 'confirm', what: label || 'Entrada', why: `${suggestion!.invoiceRef}, mesmo nome e valor` };
  if (section === 'bank') return { action: 'confirm', what: label, why: 'Débito do banco, não precisa de fatura' };
  if (section === 'safe') return { action: 'confirm', what: label, why: safeReason(movement, code) };

  if (close) {
    return close.state === 'choose'
      ? { action: 'choose', what: 'Que pagamentos são?', why: 'Há mais do que uma hipótese' }
      : { action: 'choose', what: 'Falta uma fatura', why: 'Um dos pagamentos ainda não tem fatura' };
  }
  if (bankDebitGuess(movement)) return { action: 'choose', what: 'É do banco?', why: 'Parece uma comissão ou imposto' };
  if (section === 'document') return { action: 'attach', what: label || 'Despesa', why: isSalary(movement) ? 'Falta o recibo de vencimento' : 'Falta a fatura ou o recibo' };
  if (movement.appInvoiceState === 'failed') return { action: 'choose', what: 'A fatura não saiu', why: 'Vê o motivo em Faturação' };
  if (movement.appInvoiceState === 'processing') return { action: 'choose', what: 'Fatura na fila', why: 'Já está a sair, não a emitas noutro sítio' };
  if (suggestion?.confidence === 'ambiguous') return { action: 'choose', what: 'Qual é a fatura?', why: `Há ${suggestion.invoiceRefs.length} possíveis` };
  if (suggestion?.invoiceRef) return { action: 'choose', what: label ? `${label}?` : 'O que é?', why: `Talvez ${suggestion.invoiceRef}` };
  if (suggestion?.confidence === 'learned') return { action: 'choose', what: label ? `${label}?` : 'O que é?', why: suggestion.reason };
  if (movement.amount > 0) return { action: 'choose', what: label ? `${label}?` : 'O que é?', why: 'Ainda não tem fatura' };
  return { action: 'choose', what: label ? `${label}?` : 'O que é?', why: 'O sistema não tem a certeza' };
}
