"use client";

import { MotionConfig } from 'framer-motion';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, Eye, LogOut } from 'lucide-react';

import { formatEur, sumAmounts } from '../../../lib/ledger/format';
import DocumentosTab from './DocumentosTab';
import FechoTab from './FechoTab';
import { BottomTabs, MonthSwitcher, OpenMonths, Segmented } from './MonthControls';
import MovementRow from './MovementRow';
import MovimentosTab from './MovimentosTab';
import Overview from './Overview';
import ReaderDrawer from './ReaderDrawer';
import { ToastProvider } from './Toasts';
import { pendingOf, type Pending } from './pending';
import type { LedgerMovement } from './types';
import { useLedger } from './useLedger';
import { Card, EmptyState, ErrorState, Hint, IconButton, LoadingRows, needsInvoiceFile } from './ui';

type Tab = 'em-falta' | 'movimentos' | 'documentos' | 'fecho';

const TABS: { key: Tab; label: string }[] = [
  { key: 'em-falta', label: 'Em falta' },
  { key: 'movimentos', label: 'Movimentos' },
  { key: 'documentos', label: 'Documentos' },
  { key: 'fecho', label: 'Fecho' },
];

const GROUPS: { key: Pending; title: string; hint: string }[] = [
  { key: 'invoice', title: 'Entradas sem fatura-recibo', hint: 'Dinheiro que entrou e ainda não tem FR encontrada.' },
  { key: 'document', title: 'Despesas sem documento', hint: 'Falta o ficheiro da fatura ou a indicação de que está em papel.' },
  { key: 'confirm', title: 'Por confirmar pelo Apostolado', hint: 'A equipa ainda tem de confirmar o que é ou ligar a fatura já encontrada.' },
];

/** The Contabilidade for the accountant: the same data as the admin, nothing to press that changes it. */
export default function ReaderView({ email, onLogout }: { email: string; onLogout: () => void }) {
  return (
    <MotionConfig reducedMotion="user">
      <ToastProvider>
        <Reader email={email} onLogout={onLogout} />
      </ToastProvider>
    </MotionConfig>
  );
}

function Reader({ email, onLogout }: { email: string; onLogout: () => void }) {
  const ledger = useLedger();
  const [tab, setTab] = useState<Tab>('em-falta');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    const wanted = new URLSearchParams(window.location.search).get('tab');
    if (TABS.some(item => item.key === wanted)) setTab(wanted as Tab);
  }, []);
  const changeTab = useCallback((next: Tab) => {
    setTab(next);
    const url = new URL(window.location.href);
    url.searchParams.set('tab', next);
    window.history.replaceState(null, '', url.toString());
  }, []);

  const openMovement = useCallback((movement: LedgerMovement) => setSelectedId(movement.id), []);
  const selected = selectedId ? ledger.movements.find(movement => movement.id === selectedId) || null : null;
  const pending = useMemo(() => ledger.movements.filter(movement => pendingOf(movement)), [ledger.movements]);
  const live = ledger.mode === 'live';

  return (
    <div className="lg-above-tabs relative isolate mx-auto flex max-w-7xl flex-col gap-5 px-4 pb-12 pt-5 sm:px-8">
      <div className="lg-ambient pointer-events-none absolute inset-x-0 top-0 -z-10 h-[720px]" aria-hidden />
      <header className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-[20px] font-semibold tracking-[-0.02em] text-zinc-900">Contabilidade</h1>
          <p className="truncate text-[13px] text-zinc-500">Apostolado de Garabandal · {email}</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <span className="lg-pill flex h-8 items-center gap-1.5 rounded-full px-3 text-[12.5px] font-medium text-zinc-500"><Eye className="h-3.5 w-3.5" aria-hidden /> Só leitura</span>
          <IconButton label="Sair" onClick={onLogout}><LogOut className="h-4 w-4" aria-hidden /></IconButton>
        </div>
      </header>

      <div className="flex flex-wrap items-center gap-3">
        {tab !== 'documentos' && <MonthSwitcher periods={ledger.periods} period={ledger.period} openByPeriod={ledger.openByPeriod} onPick={ledger.setPeriod} />}
        <Segmented tabs={TABS} tab={tab} openCount={pending.length} onChange={changeTab} />
        {ledger.mode === 'demo' && <span className="lg-pill rounded-full px-2.5 py-1 text-[12px] font-medium text-zinc-500">Exemplo</span>}
        <div className="ml-auto"><OpenMonths counts={ledger.openByPeriod} current={ledger.period} onPick={ledger.setPeriod} /></div>
      </div>

      {ledger.error ? <ErrorState message={ledger.error} onRetry={ledger.reload} /> : ledger.loading ? <LoadingRows /> : (
        <>
          {(tab === 'em-falta' || tab === 'movimentos') && (
            <Overview movements={ledger.movements} previous={ledger.previous} monthBalance={ledger.monthBalance} onOpenTodo={() => changeTab('em-falta')} />
          )}
          {tab === 'em-falta' ? (
            <PendingList movements={pending} empty={ledger.movements.length === 0} selectedId={selectedId} onOpen={openMovement} />
          ) : tab === 'movimentos' ? (
            <MovimentosTab movements={ledger.movements} selectedId={selectedId} onOpen={openMovement} monthBalance={ledger.monthBalance} />
          ) : tab === 'documentos' ? (
            live || ledger.mode === 'demo' ? (
              <DocumentosTab
                viewOnly
                example={ledger.mode === 'demo'}
                period={ledger.period}
                periods={ledger.periods}
                missing={ledger.movements.filter(needsInvoiceFile)}
                onPeriod={ledger.setPeriod}
                onOpenMovement={(id, period) => { if (period !== ledger.period) ledger.setPeriod(period); setSelectedId(id); }}
              />
            ) : <Card><EmptyState title="Os documentos aparecem com os movimentos reais" /></Card>
          ) : (
            <FechoTab
              viewOnly
              period={ledger.period}
              movements={ledger.movements}
              readOnlyReason="Só leitura"
              closedBy={ledger.closed}
              onGo={target => changeTab(target === 'por-tratar' ? 'em-falta' : target)}
              monthBalance={ledger.monthBalance}
              live={live}
              onChanged={ledger.reload}
            />
          )}
        </>
      )}

      <BottomTabs tabs={TABS} tab={tab} openCount={pending.length} onChange={changeTab} />

      <ReaderDrawer movement={selected} live={live} onClose={() => setSelectedId(null)} />
    </div>
  );
}

function PendingList({ movements, empty, selectedId, onOpen }: {
  movements: LedgerMovement[];
  empty: boolean;
  selectedId: string | null;
  onOpen: (movement: LedgerMovement) => void;
}) {
  if (movements.length === 0) {
    return (
      <Card>
        {empty ? <EmptyState title="Ainda não há movimentos" /> : (
          <EmptyState
            icon={<span className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-500 text-white"><Check className="h-7 w-7" strokeWidth={3} aria-hidden /></span>}
            title="Não falta nada neste mês"
          />
        )}
      </Card>
    );
  }
  return (
    <div className="flex flex-col gap-8">
      {GROUPS.map(group => {
        const rows = movements.filter(movement => pendingOf(movement) === group.key);
        if (!rows.length) return null;
        return (
          <section key={group.key} aria-label={group.title}>
            <header className="mb-3 flex items-center justify-between gap-3 px-1">
              <h2 className="flex items-center gap-2 text-[17px] font-semibold tracking-[-0.02em] text-zinc-900">
                {group.title} <span className="text-[15px] font-medium tabular-nums text-zinc-400">{rows.length}</span> <Hint>{group.hint}</Hint>
              </h2>
              <span className="shrink-0 text-[13px] tabular-nums text-zinc-500">{formatEur(sumAmounts(rows.map(row => row.amount)), { signed: true })}</span>
            </header>
            <Card className="overflow-hidden">
              {rows.map(movement => (
                <div key={movement.id} className="group/item"><MovementRow movement={movement} onOpen={onOpen} active={movement.id === selectedId} /></div>
              ))}
            </Card>
          </section>
        );
      })}
    </div>
  );
}
