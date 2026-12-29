"use client";

import Link from 'next/link';
import { useEffect, useState, type ReactNode } from 'react';
import { CalendarClock, FileUp, LoaderCircle, RefreshCw, TriangleAlert } from 'lucide-react';

import type { BankInfo } from './useLedger';
import { formatDay, formatEur } from '../../../lib/ledger/format';
import { Button, IconButton, cx } from './ui';

/**
 * Automatic reads (Railway cron "0 7,12,17 * * *", which runs in UTC):
 * 07:00, 12:00 and 17:00 in Lisbon in winter, one hour later in summer.
 * Keep in sync with the cron schedule of the "contabilidade-sync" service.
 */
export const AUTOMATIC_SYNC_HOURS_UTC = [7, 12, 17];

const LISBON = 'Europe/Lisbon';

function lisbonParts(date: Date) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: LISBON, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(date);
  const get = (type: string) => Number(parts.find(part => part.type === type)?.value);
  return { year: get('year'), month: get('month'), day: get('day'), hour: get('hour'), minute: get('minute') };
}

/** The next automatic read at or after `from`. */
export function nextAutomaticSync(from: Date): Date {
  for (let dayShift = 0; dayShift < 3; dayShift += 1) {
    for (const hour of AUTOMATIC_SYNC_HOURS_UTC) {
      const candidate = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate() + dayShift, hour, 0));
      if (candidate.getTime() >= from.getTime()) return candidate;
    }
  }
  return new Date(from.getTime() + 86400000);
}

function relative(iso: string, now: number): string {
  const minutes = Math.round((now - Date.parse(iso)) / 60000);
  if (minutes < 1) return 'agora mesmo';
  if (minutes < 60) return `há ${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `há ${hours} h`;
  const days = Math.round(hours / 24);
  return `há ${days} ${days === 1 ? 'dia' : 'dias'}`;
}

function clock(date: Date, now: number): string {
  const time = date.toLocaleTimeString('pt-PT', { timeZone: LISBON, hour: '2-digit', minute: '2-digit' });
  const today = lisbonParts(new Date(now));
  const target = lisbonParts(date);
  if (target.day === today.day && target.month === today.month) return `às ${time}`;
  const tomorrow = lisbonParts(new Date(now + 86400000));
  if (target.day === tomorrow.day && target.month === tomorrow.month) return `amanhã às ${time}`;
  return date.toLocaleString('pt-PT', { timeZone: LISBON, day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);
  return now;
}

function derive(bank: BankInfo | null, now: number) {
  const scheduledAfter = bank?.nextRefreshAt && Date.parse(bank.nextRefreshAt) > now ? new Date(bank.nextRefreshAt) : new Date(now);
  return {
    nextAutomatic: nextAutomaticSync(scheduledAfter),
    limited: !!bank?.manualBlockedUntil,
    recentlyTried: !!bank?.lastAttemptAt && now - Date.parse(bank.lastAttemptAt) < 60000,
    failed: !!bank?.lastErrorCode && !bank.rateLimited,
    expiresInDays: bank?.validUntil ? Math.floor((Date.parse(bank.validUntil) - now) / 86400000) : null,
  };
}

const syncProblem = ({ limited, recentlyTried }: ReturnType<typeof derive>) =>
  (limited ? 'O banco limitou as consultas de hoje.' : recentlyTried ? 'Espera um minuto entre consultas.' : null);

/** How fresh the movements are, with the button used every day. The rest is in Definições. */
export function BankLine({ bank, connected, syncing, onSync, settingsHref }: {
  bank: BankInfo | null; connected: boolean; syncing: boolean; onSync: () => void; settingsHref: string;
}) {
  const now = useNow();
  const problem = syncProblem(derive(bank, now));
  return (
    <div className="flex items-center text-zinc-500 max-md:hidden">
      <Link href={settingsHref} title="Ver o banco em Definições" className="rounded-sm py-2.5 text-inherit no-underline underline-offset-[3px] outline-none hover:underline focus-visible:ring-2 focus-visible:ring-brand" aria-live="polite">
        Montepio, {syncing ? 'a atualizar' : !connected ? 'por ligar' : bank?.fetchedAt ? `atualizado ${relative(bank.fetchedAt, now)}` : 'por atualizar'}
      </Link>
      <IconButton label={problem || 'Atualizar agora'} disabled={syncing || !!problem} onClick={onSync}>
        <RefreshCw className={cx('h-4 w-4', syncing && 'animate-spin')} aria-hidden />
      </IconButton>
    </div>
  );
}

/** The bank in full: when it was read, until when it is allowed, and the two ways to bring movements in. */
export function BankPanel({ bank, connected, canSync, loading, syncing, onSync, onImport }: {
  bank: BankInfo | null;
  connected: boolean;
  /** Whether "Atualizar agora" applies in this mode. */
  canSync: boolean;
  loading: boolean;
  syncing: boolean;
  onSync: () => void;
  onImport: () => void;
}) {
  const now = useNow();
  const state = derive(bank, now);
  const problem = syncProblem(state);
  if (loading) return <p className="flex items-center gap-2 text-zinc-500"><LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> A ler o banco</p>;
  return (
    <div>
      <dl className="border-t border-zinc-200/70">
        <Detail label="Montepio">{connected ? bank?.validUntil ? `Ligado até ${formatDay(bank.validUntil.slice(0, 10), true)}` : 'Ligado' : 'Por ligar'}</Detail>
        {connected && <Detail label="Última atualização">{bank?.fetchedAt ? relative(bank.fetchedAt, now) : 'Ainda nenhuma'}</Detail>}
        {connected && <Detail label="Próxima automática">{clock(state.nextAutomatic, now)}</Detail>}
        {bank?.balance !== null && bank?.balance !== undefined && <Detail label="Saldo">{formatEur(bank.balance)}</Detail>}
      </dl>
      <BankAlerts bank={bank} />
      <div className="mt-5 flex flex-wrap gap-2">
        {canSync && (
          <Button variant="primary" disabled={syncing || !!problem} title={problem || undefined} onClick={onSync}>
            <RefreshCw className={cx('h-4 w-4', syncing && 'animate-spin')} aria-hidden /> {syncing ? 'A atualizar' : 'Atualizar agora'}
          </Button>
        )}
        <Button onClick={onImport}><FileUp className="h-4 w-4" aria-hidden /> Importar extrato</Button>
      </div>
      {problem && !state.limited && <p className="mt-2 text-sm text-zinc-500">{problem}</p>}
    </div>
  );
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-zinc-200/70 py-3">
      <dt className="text-zinc-500">{label}</dt>
      <dd className="text-right font-semibold text-zinc-900">{children}</dd>
    </div>
  );
}

/** Only speaks up when the bank needs attention; one line each. */
export function BankAlerts({ bank, onImport }: { bank: BankInfo | null; /** Absent where the button is already on the page. */ onImport?: () => void }) {
  const now = useNow();
  const { limited, failed, expiresInDays } = derive(bank, now);
  const alerts: { key: string; icon: ReactNode; text: string; action?: ReactNode }[] = [];
  if (limited && bank?.manualBlockedUntil) {
    alerts.push({
      key: 'limited',
      icon: <TriangleAlert className="h-4 w-4" />,
      text: `O Montepio limitou as consultas de hoje. Próxima tentativa ${clock(new Date(bank.manualBlockedUntil), now)}.`,
      action: onImport && <Button size="sm" onClick={onImport}><FileUp className="h-3.5 w-3.5" aria-hidden />Importar extrato</Button>,
    });
  }
  if (failed && !limited) {
    alerts.push({ key: 'failed', icon: <TriangleAlert className="h-4 w-4" />, text: 'A última leitura do banco falhou. O sistema tenta de novo dentro de 1 hora.' });
  }
  if (expiresInDays !== null && expiresInDays <= 14) {
    alerts.push({
      key: 'expiry',
      icon: <CalendarClock className="h-4 w-4" />,
      text: expiresInDays < 0
        ? 'A autorização do Montepio expirou. Os movimentos novos só entram depois de a renovar.'
        : `A autorização do Montepio expira dentro de ${expiresInDays} ${expiresInDays === 1 ? 'dia' : 'dias'}. Renova-a para os movimentos continuarem a entrar.`,
    });
  }
  if (alerts.length === 0) return null;
  return (
    <ul className="mb-6 border-t border-zinc-200/70 empty:hidden">
      {alerts.map(alert => (
        <li key={alert.key} className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200/70 py-3">
          <p className="flex items-center gap-2.5 font-medium text-orange-700"><span className="shrink-0" aria-hidden>{alert.icon}</span>{alert.text}</p>
          {alert.action}
        </li>
      ))}
    </ul>
  );
}
