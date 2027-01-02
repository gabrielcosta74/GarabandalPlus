"use client";

import { useCallback, useEffect, useMemo, useState } from 'react';
import { LogOut } from 'lucide-react';

import { formatEur, sumAmounts } from '../../../lib/ledger/format';
import { FIELD } from '../transaction-style';
import DocumentosTab from './DocumentosTab';
import FechoTab from './FechoTab';
import LedgerRoot from './LedgerRoot';
import MonthSummary from './MonthSummary';
import MovementRow from './MovementRow';
import MovimentosTab from './MovimentosTab';
import ReaderDrawer from './ReaderDrawer';
import SalariesView from './SalariesView';
import Tabs from './Tabs';
import { pendingOf, type Pending } from './pending';
import type { LedgerMovement } from './types';
import { useLedger } from './useLedger';
import { Card, EmptyState, ErrorState, IconButton, LoadingRows, needsInvoiceFile } from './ui';

type Tab = 'em-falta' | 'movimentos' | 'documentos' | 'salarios' | 'fecho';

const TABS: { key: Tab; label: string }[] = [
  { key: 'em-falta', label: 'Em falta' },
  { key: 'movimentos', label: 'Movimentos' },
  { key: 'documentos', label: 'Documentos' },
  { key: 'salarios', label: 'Salários' },
  { key: 'fecho', label: 'Fecho' },
];

const GROUPS: { key: Pending; title: string; hint: string }[] = [
  { key: 'invoice', title: 'Entradas sem fatura-recibo', hint: 'Dinheiro que entrou e ainda não tem fatura encontrada.' },
  { key: 'document', title: 'Despesas sem documento', hint: 'Falta o ficheiro da fatura ou a indicação de que está em papel.' },
  { key: 'confirm', title: 'Por confirmar pelo Apostolado', hint: 'A equipa ainda tem de confirmar o que é ou confirmar a fatura já encontrada.' },
];

/** The Contabilidade for the accountant: the same data as the admin, nothing to press that changes it. */
export default function ReaderView({ email, onLogout }: { email: string; /** Absent for an admin who came to see what the accountant sees. */ onLogout?: () => void }) {
  return <LedgerRoot><Reader email={email} onLogout={onLogout} /></LedgerRoot>;
}

function Reader({ email, onLogout }: { email: string; onLogout?: () => void }) {
  const ledger = useLedger();
  const [tab, setTab] = useState<Tab>('em-falta');
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    const wanted = new URLSearchParams(window.location.search).get('tab');
    if (TABS.some(item => item.key === wanted)) setTab(wanted as Tab);
  }, []);
  const changeTab = useCallback((next: Tab) => {
    setTab(next);
    setQuery('');
    const url = new URL(window.location.href);
    url.searchParams.set('tab', next);
    window.history.replaceState(null, '', url.toString());
  }, []);

  const openMovement = useCallback((movement: LedgerMovement) => setSelectedId(movement.id), []);
  const selected = selectedId ? ledger.movements.find(movement => movement.id === selectedId) || null : null;
  const pending = useMemo(() => ledger.movements.filter(movement => pendingOf(movement)), [ledger.movements]);
  const live = ledger.mode === 'live';

  return (
    <div className="mx-auto max-w-[1240px] px-5 pb-16 pt-6 sm:px-10 sm:pt-8">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-[28px] font-bold leading-tight tracking-[-0.025em]">Contabilidade{ledger.mode === 'demo' && <span className="ml-3 text-[15px] font-medium tracking-normal text-zinc-500">Exemplo</span>}</h1>
          <p className="truncate text-zinc-500">Apostolado de Garabandal, só leitura. {email}</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {onLogout && <IconButton label="Sair" onClick={onLogout}><LogOut className="h-[18px] w-[18px]" aria-hidden /></IconButton>}
        </div>
      </header>

      {ledger.error ? <div className="mt-10"><ErrorState message={ledger.error} onRetry={ledger.reload} /></div> : ledger.loading && !ledger.periods.length ? <div className="mt-10"><LoadingRows /></div> : (
        <>
          <div className="mt-9">
            <MonthSummary period={ledger.period} periods={ledger.periods} left={pending.length} closed={!!ledger.closed} closedPeriods={ledger.closedPeriods} movements={ledger.movements} monthBalance={ledger.monthBalance} openByPeriod={ledger.openByPeriod} onPick={ledger.setPeriod} />
          </div>
          <div className="mb-7 mt-8 flex flex-wrap items-center justify-between gap-x-6 border-b border-zinc-200">
            <Tabs tabs={TABS} tab={tab} counts={{ 'em-falta': pending.length, movimentos: ledger.movements.length }} onChange={changeTab} />
            {(tab === 'movimentos' || tab === 'documentos') && (
              <input
                type="search" aria-label="Pesquisar" placeholder={tab === 'documentos' ? 'Nome do ficheiro ou fatura' : 'Nome, valor ou fatura'} value={query} onChange={event => setQuery(event.target.value)}
                className={`${FIELD} mb-2 w-full placeholder:text-muted max-md:mt-2 md:w-[290px]`}
              />
            )}
          </div>
          {ledger.loading && tab !== 'documentos' && tab !== 'salarios' ? <LoadingRows /> : tab === 'em-falta' ? (
            <PendingList movements={pending} empty={ledger.movements.length === 0} selectedId={selectedId} onOpen={openMovement} />
          ) : tab === 'movimentos' ? (
            <MovimentosTab movements={ledger.movements} query={query} selectedId={selectedId} onOpen={openMovement} />
          ) : tab === 'salarios' ? (
            live || ledger.mode === 'demo' ? (
              <SalariesView viewOnly example={ledger.mode === 'demo'} onOpen={(id, period) => { if (period !== ledger.period) ledger.setPeriod(period); setSelectedId(id); }} />
            ) : <EmptyState title="Os salários aparecem com os movimentos reais" />
          ) : tab === 'documentos' ? (
            live || ledger.mode === 'demo' ? (
              <DocumentosTab
                viewOnly
                example={ledger.mode === 'demo'}
                period={ledger.period}
                periods={ledger.periods}
                missing={ledger.movements.filter(needsInvoiceFile)}
                query={query}
                onQuery={setQuery}
                onPeriod={ledger.setPeriod}
                onOpenMovement={(id, period) => { if (period !== ledger.period) ledger.setPeriod(period); setSelectedId(id); }}
              />
            ) : <EmptyState title="Os documentos aparecem com os movimentos reais" />
          ) : (
            <div className="max-w-[560px]"><FechoTab
              viewOnly
              period={ledger.period}
              movements={ledger.movements}
              readOnlyReason="Só leitura"
              closedBy={ledger.closed}
              onGo={target => changeTab(target === 'por-tratar' ? 'em-falta' : target)}
              monthBalance={ledger.monthBalance}
              live={live}
              onChanged={ledger.reload}
            /></div>
          )}
        </>
      )}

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
  if (movements.length === 0) return <EmptyState title={empty ? 'Ainda não há movimentos' : 'Não falta nada neste mês'} />;
  return (
    <div className="flex flex-col gap-10">
      {GROUPS.map(group => {
        const rows = movements.filter(movement => pendingOf(movement) === group.key);
        if (!rows.length) return null;
        return (
          <section key={group.key} aria-label={group.title}>
            <header className="mb-3 flex items-end justify-between gap-3">
              <div>
                <h2 className="text-xl font-bold tracking-[-0.02em] text-zinc-900">{group.title} <span className="font-medium text-zinc-500">{rows.length}</span></h2>
                <p className="text-zinc-500">{group.hint}</p>
              </div>
              <span className="shrink-0 font-semibold text-zinc-900">{formatEur(sumAmounts(rows.map(row => row.amount)), { signed: true })}</span>
            </header>
            <Card>
              {rows.map(movement => <MovementRow key={movement.id} movement={movement} onOpen={onOpen} active={movement.id === selectedId} />)}
            </Card>
          </section>
        );
      })}
    </div>
  );
}
