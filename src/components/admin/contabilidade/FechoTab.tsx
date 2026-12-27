"use client";

import { useCallback, useEffect, useMemo, useState } from 'react';
import { LoaderCircle } from 'lucide-react';

import { isBankDebit } from '../../../lib/ledger/categories';
import { formatDay, formatEur, formatPeriod, sumAmounts } from '../../../lib/ledger/format';
import { monthBalances } from './month-balances';
import { monthName } from './MonthSummary';
import { useToast } from './Toasts';
import type { LedgerMovement } from './types';
import { adminFetch, downloadAdminFile } from './useLedger';
import { ActionButton, Button, EmptyState, Tick, cx, isOpen, missingDocument, missingInvoice } from './ui';

type CheckItem = {
  key: string;
  label: string;
  state: 'ok' | 'fail' | 'warn' | 'info';
  detail: string;
  goTo?: 'por-tratar' | 'movimentos';
};

type CloseState = {
  checks: CheckItem[];
  ready: boolean;
  closed: { closed_by: string; closed_at: string } | null;
  history: { action: 'closed' | 'reopened'; actor: string; reason: string | null; created_at: string }[];
};

/** Example data only: the same questions, answered in the browser. */
function localChecks(movements: LedgerMovement[], monthBalance?: { opening: number; closing: number } | null): CheckItem[] {
  const open = movements.filter(isOpen).length;
  const noInvoice = movements.filter(missingInvoice).length;
  const noDocument = movements.filter(missingDocument).length;
  const balances = monthBalances(movements, monthBalance);
  const bank = movements.filter(movement => movement.status !== 'ignored' && isBankDebit(movement.amount, movement.categoryCode));
  return [
    { key: 'open', label: 'Movimentos confirmados', state: open ? 'fail' : 'ok', detail: open ? `${open} por confirmar` : 'Todos', goTo: 'por-tratar' },
    { key: 'invoice', label: 'Entradas com fatura', state: noInvoice ? 'fail' : 'ok', detail: noInvoice ? noInvoice === 1 ? 'Falta 1' : `Faltam ${noInvoice}` : 'Todas', goTo: 'movimentos' },
    { key: 'document', label: 'Despesas com documento', state: noDocument ? 'fail' : 'ok', detail: noDocument ? noDocument === 1 ? 'Falta 1' : `Faltam ${noDocument}` : 'Todas', goTo: 'por-tratar' },
    { key: 'balance', label: 'Saldo igual ao do banco', state: balances?.matches ? 'ok' : 'fail', detail: balances ? `Saldo final ${formatEur(balances.closing)}` : 'Sem saldo' },
    ...(bank.length ? [{ key: 'bank', label: 'Débitos do banco', state: 'info' as const, detail: `${bank.length} comissões e impostos, ${formatEur(-sumAmounts(bank.map(row => row.amount)))}. Não precisam de documento` }] : []),
  ];
}

export default function FechoTab({
  period,
  movements,
  readOnlyReason,
  closedBy,
  onGo,
  monthBalance,
  live,
  onChanged,
  viewOnly = false,
}: {
  period: string | null;
  movements: LedgerMovement[];
  readOnlyReason: string | null;
  closedBy: { closed_by: string; closed_at: string } | null;
  /** Goes to what is missing. */
  onGo: (tab: 'por-tratar' | 'movimentos') => void;
  monthBalance?: { opening: number; closing: number } | null;
  live: boolean;
  onChanged: () => void;
  /** The accountant: sees the checks and downloads the Excel, never closes or reopens. */
  viewOnly?: boolean;
}) {
  const toast = useToast();
  const [server, setServer] = useState<CloseState | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [reopening, setReopening] = useState(false);
  const [reason, setReason] = useState('');

  const load = useCallback(async () => {
    if (!live || !period) return;
    setLoadError(null);
    try {
      setServer(await adminFetch(`/api/admin/contabilidade/fecho?period=${period}`));
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Não foi possível verificar o mês.');
    }
  }, [live, period]);

  useEffect(() => {
    setServer(null);
    setFailure(null);
    setReopening(false);
    setReason('');
    void load();
  }, [load, movements]);

  const checks = useMemo<CheckItem[]>(() => (live ? server?.checks || [] : localChecks(movements, monthBalance)), [live, server, movements, monthBalance]);
  const closed = live ? server?.closed ?? null : closedBy;
  const ready = live ? !!server?.ready : checks.every(check => check.state !== 'fail');

  if (!period || movements.length === 0) return <EmptyState title="Sem movimentos para fechar" />;

  const name = monthName(period);
  const fails = checks.filter(check => check.state === 'fail');
  const loading = live && !server && !loadError;

  /** Errors stay written in the panel: a notice would go away. */
  const attempt = async (work: () => Promise<unknown>) => {
    setFailure(null);
    try {
      await work();
      return true;
    } catch (error) {
      setFailure(error instanceof Error ? error.message : 'Não foi possível concluir.');
      return false;
    }
  };
  const act = (body: Record<string, string>) => attempt(() => adminFetch('/api/admin/contabilidade/fecho', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ period, ...body }),
  }));
  const settled = (title: string, description: string) => { toast({ title, description }); onChanged(); void load(); };

  return (
    <div>
      <p className="mt-2 text-zinc-500">
        {closed ? `Fechado por ${closed.closed_by}, a ${formatDay(closed.closed_at.slice(0, 10), true)}.`
          : loading ? 'A verificar o mês.' : ready ? 'Está tudo certo.' : 'Ainda não dá para fechar.'}
      </p>

      {loading && <p className="mt-7 flex items-center gap-2 border-t border-zinc-200/70 py-5 text-zinc-500"><LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> A ler o banco e as faturas</p>}
      {loadError && <p role="alert" className="mt-7 border-t border-zinc-200/70 py-5 font-medium text-rose-700">{loadError}</p>}
      {checks.length > 0 && (
        <ul className="mt-7 border-t border-zinc-200/70">
          {checks.map(check => (
            <li key={check.key} className="flex items-start gap-3.5 border-b border-zinc-200/70 py-4">
              <span
                className={cx('flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 text-[13px] font-bold',
                  check.state === 'ok' ? 'border-zinc-900 bg-zinc-900 text-white' : check.state === 'fail' ? 'border-rose-700' : 'border-zinc-300 text-zinc-500')}
                aria-hidden
              >
                {check.state === 'ok' ? <Tick className="h-3 w-3" /> : check.state === 'warn' ? '!' : check.state === 'info' ? 'i' : null}
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-zinc-900">{check.label}</p>
                <p className={cx('text-sm', check.state === 'fail' ? 'text-rose-700' : check.state === 'warn' ? 'text-orange-700' : 'text-zinc-500')}>{check.detail}</p>
              </div>
              {check.state === 'fail' && check.goTo && !closed && (
                <button type="button" onClick={() => onGo(check.goTo!)} className="-my-1.5 h-9 shrink-0 rounded-sm px-1 font-semibold! text-brand-700 underline-offset-[3px] outline-none hover:underline focus-visible:ring-2 focus-visible:ring-brand">Ver</button>
              )}
            </li>
          ))}
        </ul>
      )}

      {failure && <p role="alert" className="mt-5 font-medium text-rose-700">{failure}</p>}

      <div className="mt-7 flex flex-col gap-2">
        {!viewOnly && !closed && !loading && (ready ? (
          <ActionButton
            variant="primary" className="w-full" disabled={!live || !!readOnlyReason} title={live ? undefined : 'Só com os movimentos reais.'}
            action={() => act({ action: 'close' })} onDone={() => settled(`${formatPeriod(period)} fechado`, 'O Excel para a contabilista ficou guardado.')}
            label={`Fechar ${name}`} saving="A fechar e a guardar o Excel" done="Fechado"
          />
        ) : (
          <Button variant="primary" className="w-full" onClick={() => onGo(fails.find(check => check.goTo)?.goTo || 'por-tratar')}>Resolver o que falta</Button>
        ))}
        {live && (
          <ActionButton
            variant="secondary" className="w-full" label={closed ? 'Descarregar Excel' : 'Descarregar rascunho em Excel'} saving="A preparar o Excel" done="Descarregado"
            action={() => attempt(() => downloadAdminFile(`/api/admin/contabilidade/fecho/excel?period=${period}`, `contabilidade-${period}.xlsx`))}
          />
        )}
      </div>

      <p className="mt-5 text-zinc-500">
        {viewOnly ? (closed ? 'É o Excel guardado quando o mês fechou.' : 'O mês ainda está aberto: o rascunho pode mudar.')
          : closed ? 'O mês está bloqueado e a contabilista vê o Excel e os documentos.'
            : 'Depois de fechado, o mês fica bloqueado e a contabilista vê o Excel e os documentos. Para o reabrir é preciso dar um motivo.'}
      </p>

      {!viewOnly && closed && live && (reopening ? (
        <div className="mt-6">
          <label className="block">
            <span className="font-semibold text-zinc-900">Porque é preciso reabrir?</span>
            <textarea
              autoFocus value={reason} onChange={event => setReason(event.target.value)} rows={3}
              className="mt-2 w-full resize-none rounded-[10px] bg-zinc-50 px-4 py-3 text-zinc-900 outline-none focus-visible:ring-2 focus-visible:ring-brand"
            />
          </label>
          <div className="mt-2 flex gap-2">
            <Button className="flex-1" onClick={() => setReopening(false)}>Cancelar</Button>
            <ActionButton
              variant="primary" className="flex-1" disabled={reason.trim().length < 5} label="Reabrir" saving="A reabrir" done="Reaberto"
              action={() => act({ action: 'reopen', reason })} onDone={() => settled(`${formatPeriod(period)} reaberto`, 'Já podes alterar este mês.')}
            />
          </div>
        </div>
      ) : <Button variant="ghost" className="mt-3 w-full" onClick={() => setReopening(true)}>Reabrir {name}</Button>)}

      {live && !!server?.history.length && (
        <section className="mt-9">
          <h3 className="font-bold text-zinc-900">Histórico</h3>
          <ul className="mt-2">
            {server.history.map(event => (
              <li key={`${event.action}-${event.created_at}`} className="border-b border-zinc-200/70 py-3 last:border-0">
                <p className="text-zinc-900">{event.action === 'closed' ? 'Fechado' : 'Reaberto'} por {event.actor}, a {formatDay(event.created_at.slice(0, 10), true)}</p>
                {event.reason && <p className="text-sm text-zinc-500">{event.reason}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
