"use client";

import { usePathname, useSearchParams } from 'next/navigation';
import { useCallback } from 'react';

import DocumentosTab from './DocumentosTab';
import { useLedgerPage } from './LedgerShell';
import { EmptyState, ErrorState, LoadingRows, needsInvoiceFile } from './ui';

/** The folders, on a page of their own. The folder is in the address, so Back returns to the one before. */
export default function DocumentosPage() {
  const { ledger, query, setQuery, adding, added, capture, openMovement } = useLedgerPage();
  const pathname = usePathname();
  const params = useSearchParams();
  const place = params?.get('pasta') || null;

  const goTo = useCallback((next: string | null) => {
    const search = new URLSearchParams(window.location.search);
    if (next) search.set('pasta', next); else search.delete('pasta');
    const url = `${pathname}${search.size ? `?${search}` : ''}`;
    if (url !== `${window.location.pathname}${window.location.search}`) window.history.pushState(null, '', url);
  }, [pathname]);

  if (ledger.error) return <ErrorState message={ledger.error} onRetry={ledger.reload} />;
  if (ledger.loading && !ledger.periods.length) return <LoadingRows />;
  if (ledger.mode !== 'live' && ledger.mode !== 'demo') return <EmptyState title="Os documentos aparecem com os movimentos reais" />;
  return (
    <DocumentosTab
      example={ledger.mode === 'demo'}
      period={ledger.period}
      periods={ledger.periods}
      missing={ledger.movements.filter(needsInvoiceFile)}
      query={query}
      onQuery={setQuery}
      place={place}
      onPlace={goTo}
      adding={adding}
      onAdded={added}
      onPeriod={ledger.setPeriod}
      onOpenMovement={openMovement}
      onCapture={capture}
      onChanged={ledger.reload}
    />
  );
}
