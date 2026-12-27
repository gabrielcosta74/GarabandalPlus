"use client";

import { useEffect, useMemo, useState } from 'react';
import { FileText, Image as ImageIcon, LoaderCircle } from 'lucide-react';

import { formatDay } from '../../../../lib/ledger/format';
import { useToast } from '../Toasts';
import { ActionButton, Button, Card, EmptyState } from '../ui';
import { ConfirmDialog } from './FileDialogs';
import GroupBar, { PickBox } from './GroupBar';
import { countOf, errorText, isImage, type FilesApi, type TrashedRow } from './shared';
import type { useGroupActions } from './useGroupActions';
import { usePicked } from './usePicked';

const leaves = (days: number) => (days === 0 ? 'Sai hoje' : days === 1 ? 'Sai amanhã' : `Sai em ${days} dias`);

/** What was deleted in the last 30 days. Bringing a file back also brings its payments back. */
export default function TrashView({ api, reload, query, actions }: { api: FilesApi; reload: number; query: string; actions: ReturnType<typeof useGroupActions> }) {
  const [files, setFiles] = useState<TrashedRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const [purging, setPurging] = useState<string[] | null>(null);
  const toast = useToast();

  useEffect(() => {
    let active = true;
    api('/api/admin/contabilidade/ficheiros/lixo')
      .then(result => { if (active) { setFiles((result as { files: TrashedRow[] }).files); setError(null); } })
      .catch(loadError => { if (active) setError(errorText(loadError, 'Não foi possível ler o lixo.')); });
    return () => { active = false; };
  }, [api, reload, retry]);

  const shown = useMemo(() => (files || []).filter(file => file.fileName.toLowerCase().includes(query.trim().toLowerCase())), [files, query]);
  const order = useMemo(() => shown.map(file => file.id), [shown]);
  const picked = usePicked('trash', order);
  const ids = [...picked.ids];

  const open = async (file: TrashedRow) => {
    // The tab opens with the click; a browser blocks one opened later.
    const tab = window.open('', '_blank');
    try {
      const { url } = await api(`/api/admin/contabilidade/ficheiros/lixo?open=${file.id}`) as { url: string };
      if (tab) { tab.opener = null; tab.location.href = url; } else window.location.href = url;
    } catch (openError) {
      tab?.close();
      toast({ tone: 'error', title: 'Não foi possível abrir', description: errorText(openError, 'Tenta de novo.') });
    }
  };

  if (error) return <EmptyState title="Não foi possível ler o lixo" action={<Button onClick={() => setRetry(value => value + 1)}>Tentar de novo</Button>}>{error}</EmptyState>;
  if (!files) return <p className="flex items-center gap-2 py-6 text-zinc-500"><LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> A ler o lixo</p>;
  if (!shown.length) return <EmptyState title={files.length ? 'Nada corresponde ao que procuras' : 'O lixo está vazio'}>{files.length ? null : 'O que apagares fica aqui 30 dias.'}</EmptyState>;

  return (
    <>
      <Card>
        <ul>
          {shown.map(file => {
            const Icon = isImage(file) ? ImageIcon : FileText;
            return (
              <li key={file.id} className="group/line flex items-center gap-1 border-b border-zinc-200/70 py-2.5 pl-3 transition-colors last:border-0 hover:bg-zinc-50/70">
                <PickBox picked={picked.ids.has(file.id)} showing={picked.picking} name={file.fileName} icon={<Icon className="h-5 w-5" strokeWidth={1.7} />} onPick={range => picked.toggle(file.id, range)} />
                <button type="button" onClick={() => void open(file)} title="Ver o ficheiro" className="min-h-11 min-w-0 flex-1 rounded-[10px] text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand">
                  <span className="block truncate font-semibold text-zinc-900">{file.fileName}</span>
                  <span className="block truncate text-sm text-zinc-500">
                    <span className="sm:hidden">{leaves(file.daysLeft)}. </span>
                    {[`Apagado a ${formatDay(file.trashedAt.slice(0, 10))}`, file.links ? (file.links === 1 ? 'tinha um pagamento' : `tinha ${file.links} ligações`) : '', file.folderPath.filter(name => !/^\d{4}$/.test(name)).join(' / ')].filter(Boolean).join(', ')}
                  </span>
                </button>
                <span className="shrink-0 px-3 text-sm text-zinc-500 max-sm:hidden">{leaves(file.daysLeft)}</span>
                {!picked.picking && <ActionButton label="Repor" saving="A repor" done="Reposto" action={async () => (await actions.restore([file.id])).length > 0} />}
              </li>
            );
          })}
        </ul>
      </Card>
      {picked.picking && (
        <GroupBar count={ids.length} total={shown.length} onAll={picked.all} onClear={picked.clear}>
          <Button className="px-3!" disabled={!ids.length} onClick={() => void actions.restore(ids)}>Repor</Button>
          <Button variant="ghost" className="px-3! text-rose-700!" disabled={!ids.length} onClick={() => setPurging(ids)}>Apagar de vez</Button>
        </GroupBar>
      )}
      <ConfirmDialog
        open={!!purging} title={`Apagar ${countOf(purging?.length || 0)} de vez?`} text="Deixa de existir em todo o lado. Isto não se pode desfazer." confirm="Apagar de vez"
        onClose={() => setPurging(null)} onConfirm={async () => { if (purging) await actions.purge(purging); setPurging(null); }}
      />
    </>
  );
}
