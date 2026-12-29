"use client";

import { useCallback } from 'react';

import { requiresDocument } from '../../../lib/ledger/categories';
import { formatEur } from '../../../lib/ledger/format';
import { closeReady } from '../../../lib/ledger/terminal-close';
import type { Approval } from './PorTratarTab';
import { useToast } from './Toasts';
import type { LedgerMovement } from './types';
import { adminFetch, type useLedger } from './useLedger';
import { isOpen, movementTitle } from './ui';

const patchMovement = (id: string, body: unknown) => adminFetch(`/api/admin/contabilidade/movimentos/${id}`, {
  method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
});

/** Says yes to what the system found. Nothing is issued, and it can be undone. */
export function useApproval(ledger: ReturnType<typeof useLedger>) {
  const toast = useToast();
  return useCallback(async (rows: LedgerMovement[], onProgress?: (done: number) => void): Promise<Approval> => {
    const words = (done: LedgerMovement[]) => (done.length === 1
      ? { title: 'Confirmado', description: `${movementTitle(done[0])}, ${formatEur(done[0].amount, { signed: true })}` }
      : { title: `${done.length} movimentos confirmados` });

    if (ledger.isLocal) {
      return {
        done: rows.length,
        commit: () => {
          rows.forEach(row => ledger.updateLocal(row.id, {
            status: 'reconciled',
            categoryCode: row.close ? 'fecho_tpa' : row.categoryCode || row.suggestedCategoryCode,
            needsDocument: requiresDocument(row.categoryCode || row.suggestedCategoryCode),
            reviewedBy: 'ti',
            reviewedAt: new Date().toISOString(),
            ...(row.close && closeReady(row.close) ? {
              invoiceRefs: row.close.payments.map(payment => payment.invoiceRef as string),
              close: { ...row.close, state: 'linked' as const },
            } : row.suggestion?.confidence === 'manual' && row.suggestion.invoiceRef ? { invoiceRefs: [row.suggestion.invoiceRef] } : {}),
          }));
          toast({ ...words(rows), action: { label: 'Desfazer', onClick: () => rows.forEach(({ id, ...before }) => ledger.updateLocal(id, before)) } });
        },
      };
    }

    const done: LedgerMovement[] = [];
    for (const row of rows) {
      onProgress?.(done.length + 1);
      try {
        await patchMovement(row.id, closeReady(row.close) ? { action: 'link_close' } : {
          action: 'approve',
          categoryCode: row.categoryCode || row.suggestedCategoryCode,
          invoiceRef: row.suggestion?.confidence === 'manual' ? row.suggestion.invoiceRef : undefined,
        });
        done.push(row);
      } catch (error) {
        toast({ tone: 'error', title: rows.length > 1 ? `Parou em ${done.length} de ${rows.length}` : 'Não foi possível confirmar', description: error instanceof Error ? error.message : undefined });
        break;
      }
    }
    // Reopening is only the way back for what was still open.
    const undo = async () => {
      let failed = 0;
      for (const row of done) await patchMovement(row.id, { action: 'reopen' }).catch(() => { failed += 1; });
      ledger.reload();
      if (failed) toast({ tone: 'error', title: failed === 1 ? 'Um movimento não voltou atrás' : `${failed} movimentos não voltaram atrás`, description: 'Abre-o em Movimentos e carrega em Reabrir.' });
      else toast({ tone: 'info', title: 'Voltou atrás' });
    };
    return {
      done: done.length,
      commit: () => {
        toast({ ...words(done), action: done.every(isOpen) ? { label: 'Desfazer', onClick: () => void undo() } : undefined });
        ledger.reload();
      },
    };
  }, [ledger, toast]);
}
