"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';

import { categoryLabel } from '../../../lib/ledger/categories';
import { formatDay, formatEur, sumAmounts } from '../../../lib/ledger/format';
import { SALARY, monthWord, shiftPeriod, type LoosePapers, type Payment, type SalaryMonth, type SalaryOverview, type SalaryPerson } from '../../../lib/ledger/salary';
import { FIELD } from '../transaction-style';
import { demoSalaries } from './demo-data';
import { json } from './files/shared';
import { useToast } from './Toasts';
import { adminFetch } from './useLedger';
import { ActionButton, Button, EmptyState, ErrorState, LoadingRows, cx } from './ui';

const URL_ = '/api/admin/contabilidade/salarios';
const PAPERS = { salary: 'Recibo do salário', social: 'Documento da Segurança Social', tax: 'Documento do IRS' } as const;
const monthTitle = (month: string) => { const word = monthWord(month); return word[0].toUpperCase() + word.slice(1); };

/** Salaries month by month, with what the State got because of them. The accountant sees the same, with nothing to press. */
export default function SalariesView({ viewOnly = false, example, version, onOpen, onChanged }: {
  viewOnly?: boolean;
  example: boolean;
  /** Read again when this changes: a movement was filed in the panel. */
  version?: unknown;
  onOpen: (id: string, period: string) => void;
  onChanged?: () => void;
}) {
  const [data, setData] = useState<SalaryOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [year, setYear] = useState<string | null>(null);
  const toast = useToast();

  const read = useCallback(async () => {
    try {
      setData(example ? demoSalaries() : await adminFetch(URL_) as SalaryOverview);
      setError(null);
    } catch (readError) {
      setError(readError instanceof Error ? readError.message : 'Não foi possível ler os salários.');
    }
  }, [example]);
  useEffect(() => { void read(); }, [read, version]);

  const years = useMemo(() => [...new Set((data?.months || []).map(item => item.month.slice(0, 4)))], [data]);
  if (error && !data) return <ErrorState message={error} onRetry={() => void read()} />;
  if (!data) return <LoadingRows />;
  if (!data.months.length) return <EmptyState title="Ainda não há salários" />;

  const shown = year && years.includes(year) ? year : years[0];
  const months = data.months.filter(item => item.month.startsWith(shown));
  const total = (pick: (month: SalaryMonth) => Payment[]) => formatEur(sumAmounts(months.flatMap(pick).map(item => item.amount)));
  const fixes = viewOnly ? 0 : data.misfiled.length + data.loose.length;
  const open = (payment: Payment) => onOpen(payment.id, payment.date.slice(0, 7));

  /** Saves and says whether it worked; the page is read again by `settle`. */
  const attempt = async (work: () => Promise<unknown>, title: string) => {
    if (example) return true;
    try { await work(); return true; } catch (saveError) {
      toast({ tone: 'error', title, description: saveError instanceof Error ? saveError.message : undefined });
      return false;
    }
  };
  const settle = () => { if (!example) { void read(); onChanged?.(); } };

  const refile = (payment: Payment, categoryCode: string) => attempt(async () => {
    const path = `/api/admin/contabilidade/movimentos/${payment.id}`;
    await adminFetch(path, json('PATCH', { action: 'reopen' }));
    try { await adminFetch(path, json('PATCH', { action: 'approve', categoryCode })); } catch (approveError) {
      settle();
      throw new Error(`${approveError instanceof Error ? approveError.message : ''} O movimento ficou aberto em Movimentos.`.trim());
    }
  }, 'Não foi possível corrigir');

  return (
    <div>
      {years.length > 1 && (
        <div role="group" aria-label="Anos" className="-ml-3 mb-4 flex gap-0.5">
          {years.map(item => (
            <button
              key={item} type="button" onClick={() => setYear(item)} aria-current={item === shown ? 'true' : undefined}
              className={cx('h-11 rounded-[10px] px-3 font-semibold! outline-none transition-colors focus-visible:ring-2 focus-visible:ring-brand', item === shown ? 'bg-zinc-100 text-zinc-900' : 'text-zinc-600 hover:bg-zinc-50 hover:text-zinc-900')}
            >{item}</button>
          ))}
        </div>
      )}
      <div className="flex flex-wrap items-end justify-between gap-x-12 gap-y-5">
        <div className="min-w-0">
          <h2 className="text-[21px] font-bold leading-tight tracking-[-0.03em] text-zinc-900 sm:text-[32px]">Salários de {shown}</h2>
          {data.people.map(person => (
            <PersonName key={person.key} person={person} editable={!viewOnly && !example} onSaved={settle} />
          ))}
        </div>
        <dl className="flex flex-wrap gap-x-9 gap-y-3 max-sm:grid max-sm:w-full max-sm:grid-cols-2">
          <Figure label="Pago em salários" value={total(month => month.salaries)} />
          <Figure label="Segurança Social" value={total(month => month.socialSecurity)} />
          <Figure label="IRS retido" value={total(month => month.tax)} />
          <Figure label="Custo total" value={formatEur(sumAmounts(months.map(month => month.total)))} />
        </dl>
      </div>

      {fixes > 0 && (
        <section aria-label="Por corrigir" className="mt-9">
          <h3 className="mb-2 text-xl font-bold tracking-[-0.02em] text-zinc-900">Por corrigir <span className="font-medium text-zinc-500">{fixes}</span></h3>
          <div className="border-t border-zinc-200/70">
            {data.misfiled.map(payment => (
              <div key={payment.id} className="flex flex-wrap items-center gap-x-4 gap-y-3 border-b border-zinc-200/70 py-3.5">
                <button type="button" onClick={() => open(payment)} className="min-w-0 flex-1 basis-64 rounded-md text-left outline-none focus-visible:ring-2 focus-visible:ring-brand">
                  <span className="block font-semibold text-zinc-900">{formatEur(payment.amount)} a {payment.person}</span>
                  <span className="block text-sm text-zinc-500">{formatDay(payment.date)}, guardado como {categoryLabel('outra_despesa')}</span>
                </button>
                <div className="flex gap-2 max-sm:w-full max-sm:[&>*]:flex-1">
                  <ActionButton label="Recibos verdes" done="Corrigido" action={() => refile(payment, 'recibos_verdes')} onDone={settle} />
                  <ActionButton label="É salário" done="Corrigido" action={() => refile(payment, SALARY)} onDone={settle} />
                </div>
              </div>
            ))}
            {data.loose.map(item => (
              <LooseRow
                key={`${item.month}-${item.kind}`} item={item} onDone={settle}
                link={target => attempt(async () => {
                  for (const file of item.files) await adminFetch(`/api/admin/contabilidade/ficheiros/${file.id}/ligacoes`, json('POST', { type: 'bank_transaction', targetId: target }));
                }, 'Não foi possível juntar')}
              />
            ))}
          </div>
        </section>
      )}

      <section aria-label="Meses" className="mt-9">
        <div className={cx(GRID, 'hidden border-b border-zinc-200 pb-2 text-sm text-zinc-500 md:grid')} aria-hidden>
          <span>Mês</span><span>Salário</span><span>Segurança Social</span><span>IRS retido</span><span className="text-right">Custo total</span>
        </div>
        {months.map(month => (
          <div key={month.month} className={cx(GRID, 'grid gap-y-1 border-b border-zinc-200/70 py-4')}>
            <h3 className="font-bold text-zinc-900 max-md:text-lg">{monthTitle(month.month)}</h3>
            <Cell label="Salário" kind="salary" month={month.month} payments={month.salaries} many={data.people.length > 1} onOpen={open} />
            <Cell label="Segurança Social" kind="social" month={month.month} payments={month.socialSecurity} onOpen={open} />
            <Cell label="IRS retido" kind="tax" month={month.month} payments={month.tax} onOpen={open} />
            <p className="flex items-start justify-between gap-4 md:block md:text-right">
              <span className="text-zinc-900 md:hidden">Custo total</span>
              <span className="text-right">
                <span className="block font-bold tabular-nums text-zinc-900">{formatEur(month.total)}</span>
                {!month.whole && <span className="block text-sm text-zinc-500">Até agora</span>}
              </span>
            </p>
          </div>
        ))}
      </section>
    </div>
  );
}

const GRID = 'md:grid-cols-[minmax(6.5rem,0.8fr)_1.2fr_1.2fr_1.2fr_1fr] md:gap-x-6';

function Figure({ label, value }: { label: string; value: string }) {
  return <div><dt className="text-sm text-zinc-500">{label}</dt><dd className="whitespace-nowrap font-semibold tabular-nums tracking-[-0.01em] text-zinc-900">{value}</dd></div>;
}

function missingPaper(payment: Payment, kind: LoosePapers['kind']): string | null {
  if (!payment.confirmed) return 'Por confirmar';
  if (payment.paper === 'proof') return 'Só tem comprovativo';
  if (payment.paper === 'missing') return kind === 'salary' ? 'Falta o recibo' : 'Falta o documento';
  return null;
}

function Cell({ label, kind, month, payments, many = false, onOpen }: {
  label: string; kind: LoosePapers['kind']; month: string; payments: Payment[]; many?: boolean; onOpen: (payment: Payment) => void;
}) {
  // The State is paid in the month after. Until that month ends, it is only waiting.
  const waiting = shiftPeriod(month, 1) >= new Date().toISOString().slice(0, 7);
  return (
    <div className="flex items-start justify-between gap-4 md:block">
      <span className="py-1 text-zinc-900 md:hidden">{label}</span>
      <div className="min-w-0 space-y-1.5 max-md:text-right">
        {payments.length === 0 && <p className="py-1 text-sm text-zinc-500 md:py-0">{waiting ? 'Ainda não saiu do banco' : 'Pagamento não encontrado'}</p>}
        {payments.map(payment => {
          const missing = missingPaper(payment, kind);
          return (
            <button
              key={payment.id} type="button" onClick={() => onOpen(payment)} aria-label={`${label} de ${monthWord(month)}, ${formatEur(payment.amount)}, abrir`}
              className="block cursor-pointer rounded-lg px-2 py-1 outline-none transition-colors hover:bg-zinc-50 focus-visible:ring-2 focus-visible:ring-brand max-md:-mr-2 max-md:ml-auto max-md:text-right md:-ml-2 md:-mt-1 md:text-left"
            >
              <span className="block font-semibold tabular-nums text-zinc-900">{formatEur(payment.amount)}</span>
              <span className="block text-sm text-zinc-500">{many && payment.person ? `${payment.person}, ` : ''}{formatDay(payment.date)}</span>
              {missing && <span className="block text-sm font-medium text-amber-800">{missing}</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function LooseRow({ item, link, onDone }: { item: LoosePapers; link: (target: string) => Promise<boolean>; onDone: () => void }) {
  const [target, setTarget] = useState(item.options.length === 1 ? item.options[0].id : '');
  const names = item.files.map(file => file.fileName).join(', ');
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-3 border-b border-zinc-200/70 py-3.5">
      <div className="min-w-0 flex-1 basis-64">
        <p className="font-semibold text-zinc-900">{PAPERS[item.kind]} de {monthWord(item.month)}</p>
        <p className="break-words text-sm text-zinc-500">Já está nas pastas: {names}</p>
      </div>
      <div className="flex gap-2 max-sm:w-full max-sm:[&>*]:flex-1">
        {item.options.length > 1 && (
          <select aria-label="Pagamento" value={target} onChange={event => setTarget(event.target.value)} className={`${FIELD} min-w-0`}>
            <option value="">Escolher pagamento</option>
            {item.options.map(option => <option key={option.id} value={option.id}>{formatEur(option.amount)}, {formatDay(option.date)}</option>)}
          </select>
        )}
        <ActionButton label="Juntar ao pagamento" saving="A juntar" done="Junto" disabled={!target} action={() => link(target)} onDone={onDone} />
      </div>
    </div>
  );
}

/** The bank cuts long names: the admin writes the right one once. */
function PersonName({ person, editable, onSaved }: { person: SalaryPerson; editable: boolean; onSaved: () => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!draft?.trim()) return;
    setBusy(true);
    try {
      await adminFetch(URL_, json('PATCH', { key: person.key, name: draft }));
      setDraft(null);
      onSaved();
    } catch (saveError) {
      toast({ tone: 'error', title: 'Não foi possível guardar o nome', description: saveError instanceof Error ? saveError.message : undefined });
    } finally { setBusy(false); }
  };
  if (draft !== null) return (
    <form onSubmit={save} className="mt-2 flex flex-wrap items-center gap-2">
      <input autoFocus aria-label="Nome da pessoa" value={draft} maxLength={80} onChange={event => setDraft(event.target.value)} className={`${FIELD} w-60`} />
      <Button type="submit" variant="primary" disabled={busy || !draft.trim()}>{busy ? 'A guardar' : 'Guardar'}</Button>
      <Button variant="ghost" disabled={busy} onClick={() => setDraft(null)}>Cancelar</Button>
    </form>
  );
  return (
    <p className="mt-1 text-zinc-500">
      <span className="font-semibold text-zinc-900">{person.name}</span>{person.name !== person.bankName && <>, no banco {person.bankName}</>}
      {editable && <button type="button" onClick={() => setDraft(person.name)} className="ml-2 cursor-pointer rounded font-semibold! text-zinc-600 underline underline-offset-4 outline-none hover:text-zinc-900 focus-visible:ring-2 focus-visible:ring-brand">Mudar nome</button>}
    </p>
  );
}
