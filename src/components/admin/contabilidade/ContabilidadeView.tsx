"use client";

import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { useCallback, useEffect, useMemo, useState } from 'react';

import { requiresDocument } from '../../../lib/ledger/categories';
import { formatEur } from '../../../lib/ledger/format';
import { closeReady } from '../../../lib/ledger/terminal-close';
import FechoTab from './FechoTab';
import BankSyncStatus, { BankAlerts } from './BankSyncStatus';
import ImportDialog from './ImportDialog';
import { BottomTabs, MonthSwitcher, OpenMonths, Segmented } from './MonthControls';
import MovementDrawer from './MovementDrawer';
import MovimentosTab from './MovimentosTab';
import Overview from './Overview';
import AccessDialog from './AccessDialog';
import AdminGuide from './AdminGuide';
import DocumentosTab from './DocumentosTab';
import PaymentsBankCheck from './PaymentsBankCheck';
import PorTratarTab from './PorTratarTab';
import { ToastProvider, useToast } from './Toasts';
import type { LedgerMovement } from './types';
import { adminFetch, useLedger } from './useLedger';
import QuickCapture from './QuickCapture';
import { Card, EmptyState, ErrorState, LoadingRows, SPRING, cx, isOpen, missingDocument, needsInvoiceFile } from './ui';

type Tab = 'por-tratar' | 'movimentos' | 'documentos' | 'fecho';

const TABS: { key: Tab; label: string }[] = [
  { key: 'por-tratar', label: 'Por tratar' },
  { key: 'movimentos', label: 'Movimentos' },
  { key: 'documentos', label: 'Documentos' },
  { key: 'fecho', label: 'Fecho' },
];

function readTabFromUrl(): Tab {
  if (typeof window === 'undefined') return 'por-tratar';
  const value = new URLSearchParams(window.location.search).get('tab');
  return TABS.some(tab => tab.key === value) ? (value as Tab) : 'por-tratar';
}

export default function ContabilidadeView() {
  return (
    <MotionConfig reducedMotion="user">
      <ToastProvider>
        <Contabilidade />
      </ToastProvider>
    </MotionConfig>
  );
}

function Contabilidade() {
  const ledger = useLedger();
  const toast = useToast();
  const [tab, setTab] = useState<Tab>('por-tratar');
  const [importOpen, setImportOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // A fixed list while photographing, so the queue does not jump as each one is saved.
  const [captureList, setCaptureList] = useState<LedgerMovement[] | null>(null);
  const [bulkError, setBulkError] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);

  useEffect(() => { setTab(readTabFromUrl()); }, []);

  const selected = useMemo(
    () => (selectedId ? ledger.movements.find(movement => movement.id === selectedId) || null : null),
    [ledger.movements, selectedId],
  );
  const openMovement = useCallback((movement: LedgerMovement) => setSelectedId(movement.id), []);

  const changeTab = useCallback((next: Tab) => {
    setTab(next);
    const url = new URL(window.location.href);
    url.searchParams.set('tab', next);
    window.history.replaceState(null, '', url.toString());
  }, []);

  const openCount = useMemo(() => ledger.movements.filter(movement => isOpen(movement) || missingDocument(movement)).length, [ledger.movements]);

  const approve = useCallback(async (rows: LedgerMovement[]) => {
    setBulkError(null);
    const total = rows.length === 1 ? formatEur(rows[0].amount, { signed: true }) : 'Comissões, imposto do selo e liquidações';
    const title = rows.length === 1 ? 'Movimento aprovado' : `${rows.length} movimentos aprovados`;
    if (ledger.isLocal) {
      const snapshots = rows.map(row => ({ id: row.id, status: row.status, needsDocument: row.needsDocument, reviewedBy: row.reviewedBy, reviewedAt: row.reviewedAt, categoryCode: row.categoryCode, invoiceRefs: row.invoiceRefs, close: row.close }));
      rows.forEach(row => ledger.updateLocal(row.id, {
        status: 'reconciled',
        needsDocument: requiresDocument(row.categoryCode),
        reviewedBy: 'você',
        reviewedAt: new Date().toISOString(),
        ...(row.close && closeReady(row.close) ? {
          categoryCode: 'fecho_tpa' as const,
          invoiceRefs: row.close.payments.map(payment => payment.invoiceRef as string),
          close: { ...row.close, state: 'linked' as const },
        } : {}),
      }));
      toast({
        title,
        description: total,
        action: { label: 'Desfazer', onClick: () => snapshots.forEach(({ id, ...rest }) => ledger.updateLocal(id, rest)) },
      });
      return;
    }
    let done = 0;
    for (const row of rows) {
      try {
        await adminFetch(`/api/admin/contabilidade/movimentos/${row.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(closeReady(row.close) ? { action: 'link_close' } : {
            action: 'approve',
            categoryCode: row.categoryCode || row.suggestedCategoryCode,
            invoiceRef: row.suggestion?.confidence === 'manual' ? row.suggestion.invoiceRef : undefined,
          }),
        });
        done += 1;
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Erro ao aprovar.';
        setBulkError(message);
        toast({ tone: 'error', title: `Parou em ${done} de ${rows.length}`, description: message });
        break;
      }
    }
    if (done === rows.length) toast({ title, description: total });
    ledger.reload();
  }, [ledger, toast]);

  const syncBank = useCallback(async () => {
    setSyncing(true);
    try {
      const result = await adminFetch('/api/admin/contabilidade/sincronizar', { method: 'POST' });
      if (result.status === 'synced') {
        const count = Number(result.rowsNew || 0);
        toast({ title: count ? `${count} ${count === 1 ? 'movimento novo' : 'movimentos novos'}` : 'Sem movimentos novos', description: 'Montepio atualizado agora.' });
      } else if (result.status === 'rate_limited') {
        toast({ tone: 'info', title: 'O Montepio limitou as consultas de hoje', description: 'Pode importar o extrato do Montepio Net, se precisar já.' });
      } else if (result.status === 'waiting') {
        toast({ tone: 'info', title: 'Consultado há instantes', description: 'Aguarde um minuto e tente de novo.' });
      } else {
        toast({ tone: 'info', title: 'O banco não respondeu', description: 'Os movimentos já guardados continuam disponíveis.' });
      }
      ledger.reload();
    } catch (error) {
      toast({ tone: 'error', title: 'Falhou a sincronização', description: error instanceof Error ? error.message : 'Tente novamente mais tarde.' });
      ledger.reload();
    } finally {
      setSyncing(false);
    }
  }, [ledger, toast]);

  const showOverview = tab === 'por-tratar' || tab === 'movimentos';

  return (
    <div className="lg-above-tabs relative isolate flex flex-col gap-5 pb-10">
      <div className="lg-ambient pointer-events-none absolute -inset-x-8 -top-8 -z-10 h-[720px] md:-inset-x-12" aria-hidden />
      {/* Toolbar: a translucent layer the page scrolls under. */}
      <div
        className={cx(
          'relative z-30 -mx-6 -mt-6 px-6 pb-3 pt-6 md:sticky md:-top-5 md:-mx-8 md:-mt-8 md:px-8 md:pt-8',
          'bg-gray-50/70 backdrop-blur-2xl backdrop-saturate-150',
          'after:pointer-events-none after:absolute after:inset-x-0 after:top-full after:h-6 after:bg-gradient-to-b after:from-gray-50/70 after:to-transparent',
        )}
      >
        <div className="flex flex-wrap items-center gap-x-3 gap-y-3">
          {/* The documents choose their own year. */}
          {tab !== 'documentos' && <MonthSwitcher periods={ledger.periods} period={ledger.period} openByPeriod={ledger.openByPeriod} onPick={ledger.setPeriod} />}
          {ledger.mode === 'demo' && (
            <span className="lg-pill rounded-full px-2.5 py-1 text-[12px] font-medium text-zinc-500" title="Nomes e valores inventados. Nada é guardado.">
              Exemplo
            </span>
          )}
          {ledger.mode === 'preview' && (
            <span className="rounded-full bg-zinc-900/[0.06] px-2.5 py-1 text-[12px] font-medium text-zinc-500" title={`Pré-visualização de ${ledger.previewFileName}. Nada é guardado.`}>
              Pré-visualização
            </span>
          )}

          <div className="order-last hidden w-full md:block lg:order-none lg:flex lg:w-auto lg:flex-1 lg:justify-center">
            <Segmented tabs={TABS} tab={tab} openCount={openCount} onChange={changeTab} />
          </div>

          <div className="ml-auto flex items-center gap-1.5 lg:ml-0">
            <BankSyncStatus
              bank={ledger.bank}
              connected={ledger.mode === 'bank' || !!ledger.bank}
              canSync={ledger.mode === 'bank' || ledger.mode === 'live'}
              syncing={syncing || (ledger.mode === 'bank' && ledger.loading)}
              onSync={ledger.mode === 'bank' ? ledger.refreshFromBank : () => void syncBank()}
              onImport={() => setImportOpen(true)}
            />
            <AccessDialog />
            <AdminGuide issuing={!!ledger.bank?.donationIssueFrom} />
          </div>
        </div>
      </div>

      {(ledger.mode === 'bank' || ledger.mode === 'live') && <BankAlerts bank={ledger.bank} onImport={() => setImportOpen(true)} />}

      {ledger.error ? (
        <ErrorState message={ledger.error} onRetry={ledger.reload} />
      ) : ledger.loading ? (
        <LoadingRows />
      ) : (
        <>
          {bulkError && <ErrorState message={bulkError} />}

          <AnimatePresence initial={false}>
            {showOverview && (
              <motion.div
                key="overview"
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={SPRING}
                className="-m-4 overflow-hidden p-4"
              >
                <Overview movements={ledger.movements} previous={ledger.previous} monthBalance={ledger.monthBalance} onOpenTodo={() => changeTab('por-tratar')} />
              </motion.div>
            )}
          </AnimatePresence>

          <motion.div
            key={tab}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={SPRING}
            className="flex flex-col gap-5"
          >
            {tab === 'por-tratar' ? (
              <PorTratarTab
                movements={ledger.movements}
                selectedId={selectedId}
                readOnlyReason={ledger.readOnlyReason}
                onOpen={openMovement}
                onApprove={rows => void approve(rows)}
                onQuickCapture={ledger.mode === 'live' && !ledger.readOnlyReason ? () => setCaptureList(ledger.movements.filter(needsInvoiceFile)) : undefined}
                aside={<OpenMonths counts={ledger.openByPeriod} current={ledger.period} onPick={ledger.setPeriod} />}
                notices={ledger.mode === 'live' ? <PaymentsBankCheck refreshKey={ledger.movements} /> : null}
              />
            ) : tab === 'documentos' ? (
              ledger.mode === 'live' || ledger.mode === 'demo'
                ? (
                  <DocumentosTab
                    example={ledger.mode === 'demo'}
                    period={ledger.period}
                    periods={ledger.periods}
                    missing={ledger.movements.filter(needsInvoiceFile)}
                    onPeriod={ledger.setPeriod}
                    onOpenMovement={(id, docPeriod) => { if (docPeriod !== ledger.period) ledger.setPeriod(docPeriod); setSelectedId(id); }}
                    onCapture={ledger.mode === 'live' && !ledger.readOnlyReason ? () => setCaptureList(ledger.movements.filter(needsInvoiceFile)) : undefined}
                  />
                )
                : <Card><EmptyState title="Os documentos aparecem com os movimentos reais" /></Card>
            ) : tab === 'movimentos' ? (
              <MovimentosTab movements={ledger.movements} selectedId={selectedId} onOpen={openMovement} monthBalance={ledger.monthBalance} />
            ) : (
              <FechoTab
                period={ledger.period}
                movements={ledger.movements}
                readOnlyReason={ledger.readOnlyReason}
                closedBy={ledger.closed}
                onGo={changeTab}
                monthBalance={ledger.monthBalance}
                live={ledger.mode === 'live'}
                onChanged={ledger.reload}
              />
            )}
          </motion.div>
        </>
      )}

      <BottomTabs tabs={TABS} tab={tab} openCount={openCount} onChange={changeTab} />

      <QuickCapture
        open={!!captureList}
        movements={captureList || []}
        onClose={() => setCaptureList(null)}
        onChanged={ledger.reload}
      />

      <MovementDrawer
        movement={selected}
        readOnlyReason={ledger.readOnlyReason}
        onClose={() => setSelectedId(null)}
        onChanged={ledger.reload}
        onLocalChange={ledger.isLocal ? ledger.updateLocal : undefined}
      />
      <ImportDialog
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onPreview={ledger.showStoredPreview}
        onImported={ledger.reload}
      />
    </div>
  );
}
