"use client";

import { useCallback, useEffect, useMemo, useState } from 'react';

import { requiresDocument } from '../../../lib/ledger/categories';
import { formatEur, formatPeriod } from '../../../lib/ledger/format';
import { closeReady } from '../../../lib/ledger/terminal-close';
import SelectField from '../SelectField';
import { FIELD } from '../transaction-style';
import AccessDialog from './AccessDialog';
import AdminGuide from './AdminGuide';
import BankSyncStatus, { BankAlerts } from './BankSyncStatus';
import DocumentosTab from './DocumentosTab';
import FechoTab from './FechoTab';
import ImportDialog from './ImportDialog';
import LedgerRoot from './LedgerRoot';
import MonthSummary, { monthName } from './MonthSummary';
import MovementDrawer from './MovementDrawer';
import MovimentosTab from './MovimentosTab';
import PaymentsBankCheck from './PaymentsBankCheck';
import PorTratarTab, { type Approval } from './PorTratarTab';
import QuickCapture from './QuickCapture';
import SidePanel from './SidePanel';
import Tabs from './Tabs';
import { useToast } from './Toasts';
import { needsWork } from './proposal';
import type { LedgerMovement } from './types';
import { adminFetch, useLedger } from './useLedger';
import { Button, EmptyState, ErrorState, LoadingRows, isOpen, movementTitle, needsInvoiceFile } from './ui';

type Tab = 'por-tratar' | 'movimentos' | 'documentos';

const TABS: { key: Tab; label: string }[] = [
  { key: 'por-tratar', label: 'Por resolver' },
  { key: 'movimentos', label: 'Movimentos' },
  { key: 'documentos', label: 'Documentos' },
];

export default function ContabilidadeView() {
  return <LedgerRoot><Contabilidade /></LedgerRoot>;
}

const patchMovement = (id: string, body: unknown) => adminFetch(`/api/admin/contabilidade/movimentos/${id}`, {
  method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
});

function Contabilidade() {
  const ledger = useLedger();
  const toast = useToast();
  const [tab, setTab] = useState<Tab>('por-tratar');
  const [importOpen, setImportOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // A fixed list while photographing, so the queue does not jump as each one is saved.
  const [captureList, setCaptureList] = useState<LedgerMovement[] | null>(null);
  const [closing, setClosing] = useState(false);
  const [query, setQuery] = useState('');
  /** "Juntar documentos" was pressed: the folders ask where to put them. */
  const [adding, setAdding] = useState(false);
  const added = useCallback(() => setAdding(false), []);
  const [syncing, setSyncing] = useState(false);

  useEffect(() => {
    const wanted = new URLSearchParams(window.location.search).get('tab');
    if (TABS.some(item => item.key === wanted)) setTab(wanted as Tab);
    // The old address of the closing page.
    if (wanted === 'fecho') setClosing(true);
  }, []);

  const selected = useMemo(
    () => (selectedId ? ledger.movements.find(movement => movement.id === selectedId) || null : null),
    [ledger.movements, selectedId],
  );
  const openMovement = useCallback((movement: LedgerMovement) => setSelectedId(movement.id), []);

  const changeTab = useCallback((next: Tab) => {
    setTab(next);
    setQuery('');
    const url = new URL(window.location.href);
    url.searchParams.set('tab', next);
    window.history.replaceState(null, '', url.toString());
  }, []);

  const openCount = useMemo(() => ledger.movements.filter(needsWork).length, [ledger.movements]);

  /** Says yes to what the system found. Nothing is issued, and it can be undone. */
  const approve = useCallback(async (rows: LedgerMovement[], onProgress?: (done: number) => void): Promise<Approval> => {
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
            reviewedBy: 'você',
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

  const syncBank = useCallback(async () => {
    setSyncing(true);
    try {
      const result = await adminFetch('/api/admin/contabilidade/sincronizar', { method: 'POST' });
      if (result.status === 'synced') {
        const count = Number(result.rowsNew || 0);
        toast({ title: count ? `${count} ${count === 1 ? 'movimento novo' : 'movimentos novos'}` : 'Sem movimentos novos', description: 'Montepio atualizado agora.' });
      } else if (result.status === 'rate_limited') {
        toast({ tone: 'info', title: 'O Montepio limitou as consultas de hoje', description: 'Podes importar o extrato do Montepio Net.' });
      } else if (result.status === 'waiting') {
        toast({ tone: 'info', title: 'Consultado há instantes', description: 'Espera um minuto e tenta de novo.' });
      } else {
        toast({ tone: 'info', title: 'O banco não respondeu', description: 'Os movimentos já guardados continuam disponíveis.' });
      }
      ledger.reload();
    } catch (error) {
      toast({ tone: 'error', title: 'Falhou a sincronização', description: error instanceof Error ? error.message : 'Tenta mais tarde.' });
      ledger.reload();
    } finally {
      setSyncing(false);
    }
  }, [ledger, toast]);

  const name = monthName(ledger.period);
  const canEdit = ledger.mode === 'live' && !ledger.readOnlyReason;
  const documents = tab === 'documentos';
  const capture = canEdit ? () => setCaptureList(ledger.movements.filter(needsInvoiceFile)) : undefined;
  const settled = openCount === 0 && ledger.movements.length > 0;

  return (
    <div className="mx-auto max-w-[1240px] pb-16">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-[28px] font-bold leading-tight tracking-[-0.025em]">
          Contabilidade
          {ledger.mode === 'demo' && <span className="ml-3 text-[15px] font-medium tracking-normal text-zinc-500">Exemplo, nada é guardado</span>}
          {ledger.mode === 'preview' && <span className="ml-3 text-[15px] font-medium tracking-normal text-zinc-500">Pré-visualização de {ledger.previewFileName}</span>}
        </h1>
        <div className="flex w-full items-center gap-2 sm:w-auto">
          <SelectField aria-label="Mês" value={ledger.period || ''} onChange={event => ledger.setPeriod(event.target.value)} className="font-semibold!">
            {ledger.periods.map(period => <option key={period} value={period}>{formatPeriod(period)}</option>)}
          </SelectField>
          <Button variant={settled && !ledger.closed ? 'primary' : 'secondary'} disabled={!ledger.movements.length} onClick={() => setClosing(true)} className="max-sm:min-w-0 max-sm:flex-1 max-sm:px-2!">
            {ledger.closed ? `Fecho de ${name}` : `Fechar ${name}`}
          </Button>
        </div>
      </div>

      {(ledger.mode === 'bank' || ledger.mode === 'live') && <BankAlerts bank={ledger.bank} onImport={() => setImportOpen(true)} />}

      {ledger.error ? <div className="mt-10"><ErrorState message={ledger.error} onRetry={ledger.reload} /></div> : ledger.loading ? <div className="mt-10"><LoadingRows /></div> : (
        <>
          <div className="mt-9">
            <MonthSummary
              period={ledger.period} left={openCount} closed={!!ledger.closed} movements={ledger.movements} monthBalance={ledger.monthBalance}
              openByPeriod={ledger.openByPeriod} onPick={ledger.setPeriod}
            />
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1">
            <BankSyncStatus
              bank={ledger.bank}
              connected={ledger.mode === 'bank' || !!ledger.bank}
              canSync={ledger.mode === 'bank' || ledger.mode === 'live'}
              syncing={syncing}
              onSync={ledger.mode === 'bank' ? ledger.refreshFromBank : () => void syncBank()}
              onImport={() => setImportOpen(true)}
            />
            <AccessDialog />
            <AdminGuide issuing={!!ledger.bank?.donationIssueFrom} />
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-between gap-x-6 border-b border-zinc-200">
            <Tabs tabs={TABS} tab={tab} counts={{ 'por-tratar': openCount, movimentos: ledger.movements.length }} onChange={changeTab} />
            <div className="flex w-full items-center gap-2 pb-2 max-md:pt-2 md:w-auto md:flex-1 md:justify-end">
              <input
                type="search" aria-label="Pesquisar" placeholder={documents ? 'Nome do ficheiro ou fatura' : 'Nome, valor ou fatura'} value={query}
                onChange={event => setQuery(event.target.value)}
                className={`${FIELD} min-w-0 flex-1 placeholder:text-muted md:max-w-[260px]`}
              />
              {(ledger.mode === 'live' || ledger.mode === 'demo') && (
                <Button variant={documents ? 'primary' : 'secondary'} onClick={() => { changeTab('documentos'); setAdding(true); }}>
                  <span className="sm:hidden">Juntar</span><span className="max-sm:hidden">Juntar documentos</span>
                </Button>
              )}
            </div>
          </div>

          <div className="mt-7">
            {tab === 'por-tratar' ? (
              <PorTratarTab
                key={ledger.period}
                movements={ledger.movements}
                query={query}
                readOnlyReason={ledger.readOnlyReason}
                onOpen={openMovement}
                onApprove={approve}
                onQuickCapture={capture}
                notices={ledger.mode === 'live' ? <PaymentsBankCheck refreshKey={ledger.movements} /> : null}
                ready={(
                  <EmptyState
                    title={ledger.closed ? `${formatPeriod(ledger.period)} está fechado` : `${formatPeriod(ledger.period)} está pronto`}
                    action={ledger.closed ? undefined : <Button variant="primary" onClick={() => setClosing(true)}>Fechar {name}</Button>}
                  >
                    Tudo tem fatura ou documento.
                  </EmptyState>
                )}
              />
            ) : tab === 'movimentos' ? (
              <MovimentosTab movements={ledger.movements} query={query} selectedId={selectedId} onOpen={openMovement} />
            ) : ledger.mode === 'live' || ledger.mode === 'demo' ? (
              <DocumentosTab
                example={ledger.mode === 'demo'}
                period={ledger.period}
                periods={ledger.periods}
                missing={ledger.movements.filter(needsInvoiceFile)}
                query={query}
                onQuery={setQuery}
                adding={adding}
                onAdded={added}
                onPeriod={ledger.setPeriod}
                onOpenMovement={(id, docPeriod) => { if (docPeriod !== ledger.period) ledger.setPeriod(docPeriod); setSelectedId(id); }}
                onCapture={capture}
                onChanged={ledger.reload}
              />
            ) : <EmptyState title="Os documentos aparecem com os movimentos reais" />}
          </div>
        </>
      )}

      <SidePanel open={closing} onClose={() => setClosing(false)} title={ledger.closed ? formatPeriod(ledger.period) : `Fechar ${name}`}>
        <FechoTab
          period={ledger.period}
          movements={ledger.movements}
          readOnlyReason={ledger.readOnlyReason}
          closedBy={ledger.closed}
          onGo={next => { setClosing(false); changeTab(next); }}
          monthBalance={ledger.monthBalance}
          live={ledger.mode === 'live'}
          onChanged={ledger.reload}
        />
      </SidePanel>

      <QuickCapture open={!!captureList} movements={captureList || []} onClose={() => setCaptureList(null)} onChanged={ledger.reload} />

      <MovementDrawer
        movement={selected}
        readOnlyReason={ledger.readOnlyReason}
        onClose={() => setSelectedId(null)}
        onChanged={ledger.reload}
        onLocalChange={ledger.isLocal ? ledger.updateLocal : undefined}
      />
      <ImportDialog open={importOpen} onClose={() => setImportOpen(false)} onPreview={ledger.showStoredPreview} onImported={ledger.reload} />
    </div>
  );
}
