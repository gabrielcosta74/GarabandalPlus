"use client";

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Suspense, createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { FIELD } from '../transaction-style';
import ImportDialog from './ImportDialog';
import LedgerRoot from './LedgerRoot';
import MovementDrawer from './MovementDrawer';
import QuickCapture from './QuickCapture';
import { useToast } from './Toasts';
import type { WorkGroup } from './proposal';
import type { LedgerMovement } from './types';
import { adminFetch, useLedger } from './useLedger';
import { Button, cx, needsInvoiceFile } from './ui';

export type MovementFilter = 'open' | WorkGroup | 'all';

const HOME = '/admin/contabilidade';
const PAGES = [
  { path: HOME, label: 'Movimentos' },
  { path: `${HOME}/documentos`, label: 'Documentos' },
  { path: `${HOME}/salarios`, label: 'Salários' },
  { path: `${HOME}/definicoes`, label: 'Definições' },
];

type Shared = {
  ledger: ReturnType<typeof useLedger>;
  /** What is typed at the top of the page. */
  query: string;
  setQuery: (query: string) => void;
  filter: MovementFilter;
  setFilter: (filter: MovementFilter) => void;
  selectedId: string | null;
  openMovement: (id: string, period: string) => void;
  /** "Juntar documentos" was pressed: the folders ask where. */
  adding: boolean;
  added: () => void;
  /** Photographs the missing invoices one by one. Absent when nothing can be saved. */
  capture?: () => void;
  syncing: boolean;
  syncBank: () => void;
  importStatement: () => void;
  /** Keeps the example open from page to page. */
  href: (path: 'movimentos' | 'documentos' | 'definicoes') => string;
};

const LedgerContext = createContext<Shared | null>(null);

export function useLedgerPage(): Shared {
  const shared = useContext(LedgerContext);
  if (!shared) throw new Error('Fora da contabilidade.');
  return shared;
}

/**
 * The frame of the three pages. It stays while they change, so the month, the
 * movement being looked at and what was read from the server are not lost.
 */
export default function LedgerShell({ children }: { children: ReactNode }) {
  return <LedgerRoot><Shell>{children}</Shell></LedgerRoot>;
}

function Shell({ children }: { children: ReactNode }) {
  const ledger = useLedger();
  const toast = useToast();
  const router = useRouter();
  const pathname = usePathname() || HOME;
  const documents = pathname.startsWith(`${HOME}/documentos`);
  const settings = pathname.startsWith(`${HOME}/definicoes`);
  const salaries = pathname.startsWith(`${HOME}/salarios`);

  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<MovementFilter>('open');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [syncing, setSyncing] = useState(false);
  // A fixed list while photographing, so the queue does not jump as each one is saved.
  const [captureList, setCaptureList] = useState<LedgerMovement[] | null>(null);
  useEffect(() => setQuery(''), [pathname]);

  const { period, setPeriod, reload, refreshFromBank, mode, movements } = ledger;
  const suffix = mode === 'demo' ? '?demo=1' : '';
  const href = useCallback((path: 'movimentos' | 'documentos' | 'definicoes') => `${HOME}${path === 'movimentos' ? '' : `/${path}`}${suffix}`, [suffix]);

  const selected = useMemo(() => (selectedId ? movements.find(movement => movement.id === selectedId) || null : null), [movements, selectedId]);
  const openMovement = useCallback((id: string, movementPeriod: string) => {
    if (movementPeriod !== period) setPeriod(movementPeriod);
    setSelectedId(id);
  }, [period, setPeriod]);
  // From a notice, which may be about a movement newer than the list on screen.
  const openFromNotice = useCallback((id: string, movementPeriod: string) => { openMovement(id, movementPeriod); reload(); }, [openMovement, reload]);
  const added = useCallback(() => setAdding(false), []);

  const readBank = useCallback(async () => {
    setSyncing(true);
    try {
      const result = await adminFetch('/api/admin/contabilidade/sincronizar', { method: 'POST' });
      if (result.status === 'synced') {
        const count = Number(result.rowsNew || 0);
        toast({ title: count ? `${count} ${count === 1 ? 'movimento novo' : 'movimentos novos'}` : 'Sem movimentos novos', description: 'Montepio atualizado agora.' });
      } else if (result.status === 'rate_limited') {
        toast({ tone: 'info', title: 'O Montepio limitou as consultas de hoje', description: 'Podes importar o extrato em Definições.' });
      } else if (result.status === 'waiting') {
        toast({ tone: 'info', title: 'Consultado há instantes', description: 'Espera um minuto e tenta de novo.' });
      } else {
        toast({ tone: 'info', title: 'O banco não respondeu', description: 'Os movimentos já guardados continuam disponíveis.' });
      }
    } catch (error) {
      toast({ tone: 'error', title: 'Não foi possível atualizar o banco', description: error instanceof Error ? error.message : 'Tenta mais tarde.' });
    } finally {
      reload();
      setSyncing(false);
    }
  }, [reload, toast]);
  const syncBank = useCallback(() => { if (mode === 'bank') refreshFromBank(); else void readBank(); }, [mode, refreshFromBank, readBank]);
  const importStatement = useCallback(() => setImportOpen(true), []);

  const canCapture = mode === 'live' && !ledger.readOnlyReason;
  const capture = useMemo(() => (canCapture ? () => setCaptureList(movements.filter(needsInvoiceFile)) : undefined), [canCapture, movements]);

  const shared = useMemo<Shared>(() => ({
    ledger, query, setQuery, filter, setFilter, selectedId, openMovement, adding, added, capture, syncing, syncBank, importStatement, href,
  }), [ledger, query, filter, selectedId, openMovement, adding, added, capture, syncing, syncBank, importStatement, href]);

  return (
    <LedgerContext.Provider value={shared}>
      <Suspense fallback={null}><OpenFromNotice onOpen={openFromNotice} /></Suspense>
      <div className="mx-auto max-w-[1240px] pb-16">
        {mode === 'demo' && <p className="mb-2 text-zinc-500">Exemplo, nada é guardado.</p>}
        {mode === 'preview' && <p className="mb-2 text-zinc-500">Pré-visualização de {ledger.previewFileName}, ainda não guardada.</p>}

        <div className="z-20 flex flex-wrap items-center justify-between gap-x-8 border-b border-zinc-200 bg-white md:sticky md:top-0">
          <nav aria-label="Contabilidade" className="flex gap-5 max-w-full overflow-x-auto [scrollbar-width:none] sm:gap-7">
            {PAGES.map(page => {
              const active = page.path === HOME ? !documents && !settings && !salaries : pathname.startsWith(page.path);
              return (
                <Link
                  key={page.path} href={`${page.path}${suffix}`} aria-current={active ? 'page' : undefined}
                  className={cx('-mb-px flex h-[60px] items-center border-b-2 max-sm:h-13 text-[17px] font-bold tracking-[-0.015em] no-underline outline-none transition-colors focus-visible:bg-zinc-50',
                    active ? 'border-zinc-900 text-zinc-900' : 'border-transparent text-zinc-500 hover:text-zinc-900')}
                >
                  {page.label}
                </Link>
              );
            })}
          </nav>
          {!settings && !salaries && (
            <div className="flex w-full items-center gap-2 py-2 md:w-auto md:flex-1 md:justify-end">
              <input
                type="search" aria-label="Pesquisar" placeholder={documents ? 'Procurar em todas as pastas' : 'Nome, valor ou fatura'} value={query}
                onChange={event => setQuery(event.target.value)}
                className={`${FIELD} min-w-0 flex-1 placeholder:text-muted md:max-w-[280px]`}
              />
              {(mode === 'live' || mode === 'demo') && (
                <Button variant={documents ? 'primary' : 'secondary'} onClick={() => { setAdding(true); if (!documents) router.push(href('documentos')); }}>
                  <span className="sm:hidden">Juntar</span><span className="max-sm:hidden">Juntar documentos</span>
                </Button>
              )}
            </div>
          )}
        </div>

        <div className="pt-6">{children}</div>
      </div>

      <QuickCapture open={!!captureList} movements={captureList || []} onClose={() => setCaptureList(null)} onChanged={reload} />
      <MovementDrawer
        movement={selected}
        readOnlyReason={ledger.readOnlyReason}
        onClose={() => setSelectedId(null)}
        onChanged={reload}
        onLocalChange={ledger.isLocal ? ledger.updateLocal : undefined}
      />
      <ImportDialog
        open={importOpen} onClose={() => setImportOpen(false)} onImported={reload}
        onPreview={() => { ledger.showStoredPreview(); router.push(HOME); }}
      />
    </LedgerContext.Provider>
  );
}

/** "?mes=2026-12&movimento=…", the address of a notice: opens that movement and leaves the address clean. */
function OpenFromNotice({ onOpen }: { onOpen: (id: string, period: string) => void }) {
  const params = useSearchParams();
  const id = params?.get('movimento');
  const period = params?.get('mes');
  useEffect(() => {
    if (!id || !period || !/^\d{4}-\d{2}$/.test(period)) return;
    onOpen(id, period);
    const url = new URL(window.location.href);
    url.searchParams.delete('movimento');
    url.searchParams.delete('mes');
    window.history.replaceState(null, '', url.toString());
    // Once per address: the callback changes with the month on screen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, period]);
  return null;
}
