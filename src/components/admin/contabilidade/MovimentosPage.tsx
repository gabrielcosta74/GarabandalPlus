"use client";

import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';

import { formatPeriod } from '../../../lib/ledger/format';
import { BankAlerts, BankLine } from './BankSyncStatus';
import FechoTab from './FechoTab';
import { useLedgerPage, type MovementFilter } from './LedgerShell';
import MonthSummary, { monthName } from './MonthSummary';
import MovimentosTab from './MovimentosTab';
import PaymentsBankCheck from './PaymentsBankCheck';
import PorTratarTab from './PorTratarTab';
import SidePanel from './SidePanel';
import Tabs from './Tabs';
import { needsWork, workGroup } from './proposal';
import { useApproval } from './useApproval';
import { Button, EmptyState, ErrorState, LoadingRows } from './ui';

const FILTERS: { key: MovementFilter; label: string }[] = [
  { key: 'open', label: 'Por tratar' },
  { key: 'confirm', label: 'Só confirmar' },
  { key: 'attach', label: 'Falta a fatura' },
  { key: 'choose', label: 'Dizer o que é' },
  { key: 'all', label: 'Todos' },
];

/** The month: what is left to close it, then every line of the bank. */
export default function MovimentosPage() {
  const { ledger, query, filter, setFilter, selectedId, openMovement, capture, syncing, syncBank, importStatement, href } = useLedgerPage();
  const router = useRouter();
  const [closing, setClosing] = useState(false);
  const approve = useApproval(ledger);

  // The old addresses, from when everything was one page.
  useEffect(() => {
    const url = new URL(window.location.href);
    const wanted = url.searchParams.get('tab');
    if (!wanted) return;
    url.searchParams.delete('tab');
    if (wanted === 'documentos') { router.replace(`${url.pathname}/documentos${url.search}`); return; }
    if (wanted === 'movimentos') setFilter('all');
    if (wanted === 'fecho') setClosing(true);
    window.history.replaceState(null, '', url.toString());
  }, [router, setFilter]);

  const { movements, period } = ledger;
  const counts = useMemo(() => {
    const open = movements.filter(needsWork);
    const of = (group: MovementFilter) => open.filter(movement => workGroup(movement) === group).length;
    return { open: open.length, confirm: of('confirm'), attach: of('attach'), choose: of('choose'), all: movements.length };
  }, [movements]);

  if (ledger.error) return <ErrorState message={ledger.error} onRetry={ledger.reload} />;
  if (ledger.loading && !ledger.periods.length) return <LoadingRows />;

  const name = monthName(period);
  const live = ledger.mode === 'live' || ledger.mode === 'bank';
  const settled = counts.open === 0 && movements.length > 0;
  const closeButton = (
    <Button variant={settled && !ledger.closed ? 'primary' : 'secondary'} disabled={!movements.length} onClick={() => setClosing(true)} className="max-sm:w-full">
      {ledger.closed ? `Ver o fecho de ${name}` : `Fechar ${name}`}
    </Button>
  );

  return (
    <>
      {live && <BankAlerts bank={ledger.bank} onImport={importStatement} />}
      <MonthSummary
        period={period} periods={ledger.periods} left={counts.open} closed={!!ledger.closed} closedPeriods={ledger.closedPeriods} movements={movements}
        monthBalance={ledger.monthBalance} openByPeriod={ledger.openByPeriod} onPick={ledger.setPeriod} action={closeButton}
      />

      <div className="mb-7 mt-7 flex flex-wrap items-center justify-between gap-x-6 border-b border-zinc-200">
        <Tabs label="Mostrar" tabs={FILTERS} tab={filter} counts={counts} onChange={setFilter} />
        {live && <BankLine bank={ledger.bank} connected={ledger.mode === 'bank' || !!ledger.bank} syncing={syncing} onSync={syncBank} settingsHref={href('definicoes')} />}
      </div>

      {ledger.loading ? <LoadingRows /> : filter === 'all' ? (
        <MovimentosTab movements={movements} query={query} selectedId={selectedId} onOpen={movement => openMovement(movement.id, movement.period)} />
      ) : (
        <PorTratarTab
          key={period}
          movements={movements}
          only={filter === 'open' ? null : filter}
          query={query}
          readOnlyReason={ledger.readOnlyReason}
          onOpen={movement => openMovement(movement.id, movement.period)}
          onApprove={approve}
          onQuickCapture={capture}
          notices={ledger.mode === 'live' ? <PaymentsBankCheck refreshKey={movements} /> : null}
          ready={(
            <EmptyState
              title={ledger.closed ? `${formatPeriod(period)} está fechado` : 'Está tudo tratado'}
              action={ledger.closed ? undefined : <Button variant="primary" onClick={() => setClosing(true)}>Fechar {name}</Button>}
            >
              Tudo tem fatura ou documento.
            </EmptyState>
          )}
        />
      )}

      <SidePanel open={closing} onClose={() => setClosing(false)} title={ledger.closed ? formatPeriod(period) : `Fechar ${name}`}>
        <FechoTab
          period={period}
          movements={movements}
          readOnlyReason={ledger.readOnlyReason}
          closedBy={ledger.closed}
          onGo={next => { setClosing(false); setFilter(next === 'movimentos' ? 'all' : 'open'); }}
          monthBalance={ledger.monthBalance}
          live={ledger.mode === 'live'}
          onChanged={ledger.reload}
        />
      </SidePanel>
    </>
  );
}
