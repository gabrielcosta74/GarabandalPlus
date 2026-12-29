"use client";

import { useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, FileText, Image as ImageIcon, LoaderCircle } from 'lucide-react';

import { formatDay, formatEur, formatPeriod } from '../../../lib/ledger/format';
import DocumentPreview, { type PreviewDoc } from './DocumentPreview';
import { demoFilesApi } from './demo-files';
import FilesBrowser from './FilesBrowser';
import MailInvoicesCard from './MailInvoicesCard';
import MovementRow from './MovementRow';
import NavItem from './files/NavItem';
import SelectField from '../SelectField';
import { useToast } from './Toasts';
import type { LedgerMovement } from './types';
import { adminFetch, downloadAdminFile } from './useLedger';
import { ActionButton, Button, Card, EmptyState, IconButton, cx } from './ui';

type Doc = PreviewDoc & {
  kind: string;
  sizeBytes: number | null;
  createdAt: string;
  movement: PreviewDoc['movement'] & { description: string };
};

const KIND_ORDER = ['fatura', 'recibo', 'comprovativo', 'proforma', 'outro'];
const KIND_PLURAL: Record<string, string> = {
  fatura: 'Faturas', recibo: 'Recibos', comprovativo: 'Comprovativos', proforma: 'Proformas', outro: 'Outros',
};

/** Remembers whether the admin last looked at folders or months. */
const MODE_KEY = 'ledger:documents-mode:v1';

const normalize = (value: string) => value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/**
 * Every file that justifies an expense, organised like the accountant's ZIP:
 * month → category. What still needs the admin (expenses without a file)
 * comes first; a click on a file previews it without leaving the page.
 */
export default function DocumentosTab({
  period,
  periods,
  missing,
  query,
  onQuery,
  place,
  onPlace,
  adding = false,
  onAdded,
  onPeriod,
  onOpenMovement,
  onCapture,
  onChanged,
  viewOnly = false,
  example = false,
}: {
  /** Month loaded in the page; `missing` belongs to it. */
  period: string | null;
  periods: string[];
  missing: LedgerMovement[];
  query: string;
  onQuery: (query: string) => void;
  /** The folder in the address of the page, when it has one. */
  place?: string | null;
  onPlace?: (place: string | null) => void;
  /** "Juntar documentos" was pressed: the folders ask where. */
  adding?: boolean;
  onAdded?: () => void;
  onPeriod: (period: string) => void;
  onOpenMovement: (movementId: string, period: string) => void;
  onCapture?: () => void;
  /** Files were added, deleted or linked: what is missing may have changed. */
  onChanged?: () => void;
  /** The accountant: the same folders and months, nothing to attach or organise. */
  viewOnly?: boolean;
  /** Example page: invented files, folders only. */
  example?: boolean;
}) {
  const year = (period || new Date().toISOString()).slice(0, 4);
  const [documents, setDocuments] = useState<Doc[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [month, setMonth] = useState<string | null>(period);
  const [kind, setKind] = useState<string | null>(null);
  const [previewIndex, setPreviewIndex] = useState<number | null>(null);
  const [reload, setReload] = useState(0);
  const [mode, setMode] = useState<'pastas' | 'meses'>(viewOnly && !example ? 'meses' : 'pastas');
  useEffect(() => {
    if (example) return;
    try {
      const stored = window.localStorage.getItem(MODE_KEY);
      if (stored === 'meses' || stored === 'pastas') setMode(stored);
    } catch { /* storage blocked */ }
  }, [example]);
  const toast = useToast();
  // Files are added in the folders.
  useEffect(() => { if (adding) setMode('pastas'); }, [adding]);

  useEffect(() => { setDocuments(null); }, [year]);
  useEffect(() => {
    if (mode !== 'meses') return;
    setError(null);
    adminFetch(`/api/admin/contabilidade/documentos?year=${year}`)
      .then((result: { documents: Doc[] }) => setDocuments(result.documents))
      .catch(loadError => setError(loadError instanceof Error ? loadError.message : 'Não foi possível ler os documentos.'));
  }, [year, reload, mode]);

  // The page's month moves (another tab, a movement opened elsewhere): follow it.
  useEffect(() => { setMonth(period); }, [period]);
  // A file attached in the drawer shortens `missing` for the same month: read the list again.
  const missingKey = `${period}|${missing.map(movement => movement.id).join(',')}`;
  const [lastMissingKey, setLastMissingKey] = useState(missingKey);
  useEffect(() => {
    if (missingKey === lastMissingKey) return;
    const samePeriod = missingKey.split('|')[0] === lastMissingKey.split('|')[0];
    setLastMissingKey(missingKey);
    if (samePeriod) setReload(value => value + 1);
  }, [missingKey, lastMissingKey]);

  const months = useMemo(() => {
    const counts = new Map<string, number>();
    periods.filter(item => item.startsWith(year)).forEach(item => counts.set(item, 0));
    (documents || []).forEach(doc => counts.set(doc.movement.period, (counts.get(doc.movement.period) || 0) + 1));
    return [...counts.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  }, [documents, periods, year]);

  const inMonth = useMemo(() => (documents || []).filter(doc => !month || doc.movement.period === month), [documents, month]);

  const kinds = useMemo(() => {
    const counts = new Map<string, number>();
    inMonth.forEach(doc => counts.set(doc.kind, (counts.get(doc.kind) || 0) + 1));
    return KIND_ORDER.filter(item => counts.has(item)).map(item => ({ key: item, count: counts.get(item)! }));
  }, [inMonth]);
  useEffect(() => { if (kind && !kinds.some(item => item.key === kind)) setKind(null); }, [kind, kinds]);

  const shown = useMemo(() => {
    const words = normalize(query.trim()).split(/\s+/).filter(Boolean);
    return inMonth.filter(doc => {
      if (kind && doc.kind !== kind) return false;
      if (!words.length) return true;
      const haystack = normalize([
        doc.movement.who, doc.movement.description, doc.movement.category, doc.fileName, doc.docNumber,
        doc.kindLabel, formatEur(doc.movement.amount), doc.source === 'email' ? 'email' : '',
      ].filter(Boolean).join(' '));
      return words.every(word => haystack.includes(word));
    });
  }, [inMonth, kind, query]);

  // Same order as on screen, so ← → in the preview walks the list as seen.
  const groups = useMemo(() => {
    const map = new Map<string, Doc[]>();
    shown.forEach(doc => map.set(doc.movement.category, [...(map.get(doc.movement.category) || []), doc]));
    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0], 'pt'));
  }, [shown]);
  const ordered = useMemo(() => groups.flatMap(([, list]) => list), [groups]);

  const pickMonth = (next: string | null) => {
    setMonth(next);
    setPreviewIndex(null);
    if (next && next !== period) onPeriod(next);
  };

  const downloadMonth = async () => {
    try {
      await downloadAdminFile(`/api/admin/contabilidade/documentos/zip?period=${month}`, `documentos-${month}.zip`);
      return true;
    } catch (zipError) {
      toast({ tone: 'error', title: 'Não foi possível descarregar', description: zipError instanceof Error ? zipError.message : undefined });
      return false;
    }
  };

  const chooseMode = (next: 'pastas' | 'meses') => {
    setMode(next);
    try { window.localStorage.setItem(MODE_KEY, next); } catch { /* private window: keep it for this visit only */ }
  };
  const switcher = (
    <div role="group" aria-label="Organizar por" className="flex rounded-[10px] bg-zinc-50 p-1">
      {([['pastas', 'Pastas'], ['meses', 'Meses']] as const).map(([key, label]) => (
        <button
          key={key} type="button" onClick={() => chooseMode(key)} aria-pressed={mode === key}
          className={cx('h-10 flex-1 rounded-[7px] font-semibold! outline-none transition-colors focus-visible:ring-2 focus-visible:ring-brand', mode === key ? 'bg-white text-zinc-900 shadow-sm' : 'text-zinc-500 hover:text-zinc-900')}
        >
          {label}
        </button>
      ))}
    </div>
  );
  if (mode === 'pastas') {
    return (
      <FilesBrowser
        missing={missing} period={period} periods={periods} onPeriod={onPeriod} query={query} onQuery={onQuery}
        place={place} onPlace={onPlace} adding={adding} onAdded={onAdded} switcher={example ? undefined : switcher}
        onOpenMovement={onOpenMovement} onCapture={onCapture} onChanged={example ? undefined : onChanged} viewOnly={viewOnly}
        api={example ? demoFilesApi : adminFetch} example={example}
      />
    );
  }

  const missingHere = month && month === period ? missing : [];
  const filtering = !!kind || !!query.trim();

  return (
    <div className="grid gap-x-12 gap-y-5 lg:grid-cols-[264px_minmax(0,1fr)]">
      <nav className="hidden h-fit lg:block" aria-label="Meses">
        <div className="mb-3">{switcher}</div>
        <NavItem count={documents?.length} active={month === null} onClick={() => pickMonth(null)}>Todo o {year}</NavItem>
        {months.map(([item, count]) => <NavItem key={item} count={count} active={month === item} onClick={() => pickMonth(item)}>{formatPeriod(item)}</NavItem>)}
      </nav>
      <div className="space-y-2 lg:hidden">
        {switcher}
          <SelectField aria-label="Mês dos documentos" value={month || ''} onChange={event => pickMonth(event.target.value || null)} block className="font-semibold!">
            <option value="">Todo o {year}</option>
            {months.map(([item, count]) => <option key={item} value={item}>{formatPeriod(item)} ({count})</option>)}
          </SelectField>
      </div>

      <div className="flex min-w-0 flex-col gap-10">
        {error ? <EmptyState title="Não foi possível ler os documentos">{error}</EmptyState>
          : !documents ? <p className="flex items-center gap-2 py-6 text-zinc-500"><LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> A ler os documentos</p> : (
            <>
              {missingHere.length > 0 && (
                <section>
                  <header className="mb-3 flex min-h-11 flex-wrap items-center justify-between gap-3">
                    <h2 className="text-xl font-bold tracking-[-0.02em] text-zinc-900">Falta a fatura <span className="font-medium text-zinc-500">{missingHere.length}</span></h2>
                    {onCapture && <Button onClick={onCapture}>Fotografar uma a uma</Button>}
                  </header>
                  <Card>
                    {missingHere.map(movement => (
                      <MovementRow
                        key={movement.id}
                        movement={movement}
                        onOpen={target => onOpenMovement(target.id, target.period)}
                      />
                    ))}
                  </Card>
                </section>
              )}

              {!viewOnly && <MailInvoicesCard refreshKey={documents} />}

              <section>
                <header className="mb-4 flex min-h-11 flex-wrap items-center justify-between gap-3">
                  <h2 className="text-xl font-bold tracking-[-0.02em] text-zinc-900">{month ? formatPeriod(month) : `Todo o ${year}`} <span className="font-medium text-zinc-500">{shown.length}</span></h2>
                  <div className="flex flex-wrap items-center gap-2">
                    {kinds.length > 1 && (
                      <SelectField aria-label="Tipo de documento" value={kind || ''} onChange={event => setKind(event.target.value || null)}>
                        <option value="">Todos os tipos ({inMonth.length})</option>
                        {kinds.map(item => <option key={item.key} value={item.key}>{KIND_PLURAL[item.key] || item.key} ({item.count})</option>)}
                      </SelectField>
                    )}
                    {month && <ActionButton variant="secondary" disabled={!inMonth.length} action={downloadMonth} label="Descarregar ZIP" saving="A preparar" done="Descarregado" title="Todos os documentos do mês, em pastas por categoria" />}
                  </div>
                </header>

                {shown.length === 0 ? (
                  <EmptyState title={filtering ? 'Nada corresponde ao que procuras' : 'Sem documentos aqui'}>
                    {filtering ? 'Experimenta outra palavra ou outro tipo.' : 'Os ficheiros que juntares às despesas aparecem aqui.'}
                  </EmptyState>
                ) : (
                  <div className="flex flex-col gap-8">
                    {groups.map(([category, list]) => (
                      <div key={category}>
                        <h3 className="mb-2 font-semibold text-zinc-900">{category} <span className="font-medium text-zinc-500">{list.length}</span></h3>
                        <Card>
                          <ul>
                            {list.map(doc => (
                              <DocumentRow
                                key={doc.id}
                                doc={doc}
                                showMonth={!month}
                                onPreview={() => setPreviewIndex(ordered.indexOf(doc))}
                                onOpenMovement={() => onOpenMovement(doc.movement.id, doc.movement.period)}
                              />
                            ))}
                          </ul>
                        </Card>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </>
          )}
      </div>

      <DocumentPreview
        docs={ordered}
        index={previewIndex}
        onIndex={setPreviewIndex}
        onClose={() => setPreviewIndex(null)}
        onOpenMovement={doc => { setPreviewIndex(null); if (doc.movement) onOpenMovement(doc.movement.id, doc.movement.period); }}
      />
    </div>
  );
}

function DocumentRow({ doc, showMonth, onPreview, onOpenMovement }: { doc: Doc; showMonth: boolean; onPreview: () => void; onOpenMovement: () => void }) {
  const Icon = (doc.mimeType || '').startsWith('image/') ? ImageIcon : FileText;
  return (
    <li className="flex items-center gap-3 border-b border-zinc-200/70 py-3 transition-colors last:border-0 hover:bg-zinc-50/70">
      <button type="button" onClick={onPreview} className="flex min-w-0 flex-1 items-center gap-3.5 rounded-[10px] text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand" aria-label={`Ver ${doc.fileName || 'documento'} de ${doc.movement.who}`}>
        <Icon className="h-5 w-5 shrink-0 text-zinc-500" strokeWidth={1.7} aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold text-zinc-900">{doc.movement.who}</span>
          <span className="block truncate text-sm text-zinc-500">{[formatDay(doc.movement.date, showMonth), doc.kindLabel, doc.fileName || 'Documento', doc.source === 'email' ? 'veio por email' : ''].filter(Boolean).join(', ')}</span>
        </span>
        <span className="shrink-0 font-semibold text-zinc-900">{formatEur(doc.movement.amount)}</span>
      </button>
      <IconButton label="Ver movimento" onClick={onOpenMovement}><ArrowUpRight className="h-[18px] w-[18px]" aria-hidden /></IconButton>
    </li>
  );
}
