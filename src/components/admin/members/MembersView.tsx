'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Menu as MenuIcon, Plus, Search, X } from 'lucide-react';
import { civilDay } from '../../../lib/admin-dashboard/model';
import { searchMembers, type MemberDetail, type MemberRow, type MembersOverview } from '../../../lib/admin-members/model';
import { useAdminMenu } from '../AdminLayout';
import { numberLabel } from '../dashboard/format';
import { Confirm } from './Confirm';
import { Dialog } from './Dialog';
import { MemberCard, type CardAction } from './MemberCard';
import { MemberListRow } from './MemberListRow';
import { NewMemberForm, type NewMember } from './NewMemberForm';
import { QuotaForm, type QuotaValues } from './QuotaForm';
import { Season } from './Season';
import { firstRenewal, joinedInDecember, longDay, needsYou } from './text';
import s from './members.module.css';

type Tab = 'due' | 'all' | 'left' | 'account';
const isActive = (row: MemberRow) => row.kind === 'ok' || row.kind === 'exempt' || (row.kind === 'due' && !row.lapsed);
const inTab: Record<Tab, (row: MemberRow) => boolean> = {
  due: (row) => row.kind === 'due',
  all: isActive,
  left: (row) => row.kind === 'left',
  account: (row) => row.kind === 'account',
};
const FILTERS: Partial<Record<Tab, [string, string, (row: MemberRow, year: number) => boolean][]>> = {
  due: [
    ['first', 'Primeira renovação', firstRenewal],
    ['december', 'Entrou em dezembro', joinedInDecember],
    ['billing', 'Dados da fatura em falta', (row) => row.needsBilling],
  ],
  all: [
    ['ok', 'Quota paga', (row) => row.kind === 'ok'],
    ['due', 'Falta pagar', (row) => row.kind === 'due'],
    ['auto', 'Renova sozinho', (row) => row.autopay],
    ['exempt', 'Não paga quota', (row) => row.kind === 'exempt'],
  ],
};
const ORDERS = {
  number: ['Por número', null],
  name: ['Por nome', (a: MemberRow, b: MemberRow) => a.name.localeCompare(b.name, 'pt')],
  recent: ['Mais recentes', (a: MemberRow, b: MemberRow) => (b.joinedOn || '').localeCompare(a.joinedOn || '')],
} as const;
type Order = keyof typeof ORDERS;

export type MembersActions = {
  register: (id: string, values: QuotaValues) => Promise<string>;
  create: (values: NewMember) => Promise<{ id: string; temporaryPassword: string | null }>;
  act: (action: CardAction, id: string, reason: string) => Promise<string>;
  save: (id: string, changes: Record<string, string>) => Promise<void>;
};

export function MembersView({ overview, failed, onRetry, openId, onOpen, detail, detailFailed, onRetryDetail, actions }: {
  overview?: MembersOverview;
  failed: boolean;
  onRetry: () => void;
  openId: string | null;
  onOpen: (id: string | null) => void;
  detail?: MemberDetail;
  detailFailed: boolean;
  onRetryDetail: () => void;
  actions: MembersActions;
}) {
  const openMenu = useAdminMenu();
  const [picked, setPicked] = useState<Tab | null>(null);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('');
  const [country, setCountry] = useState('');
  const [order, setOrder] = useState<Order>('number');
  const [chosen, setChosen] = useState<Set<string>>(new Set());
  const [paying, setPaying] = useState<{ id: string; password?: string | null } | null>(null);
  const [adding, setAdding] = useState(false);
  const [asked, setAsked] = useState<{ action: CardAction; row: MemberRow } | null>(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ text: string } | null>(null);

  const rows = useMemo(() => overview?.rows || [], [overview]);
  const year = overview?.year ?? 0;
  const today = civilDay(new Date());
  const tab: Tab = picked ?? (overview && !overview.inSeason ? 'all' : 'due');
  const count = useMemo(() => Object.fromEntries((Object.keys(inTab) as Tab[]).map((key) => [key, rows.filter(inTab[key]).length])) as Record<Tab, number>, [rows]);
  const paid = useMemo(() => rows.filter((row) => row.kind === 'ok').length, [rows]);
  const searching = !!query.trim();

  const scope = useMemo(() => rows.filter(inTab[tab]), [rows, tab]);
  const countries = useMemo(() => {
    const totals = new Map<string, number>();
    for (const row of scope) if (row.country) totals.set(row.country, (totals.get(row.country) || 0) + 1);
    return [...totals].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'pt'));
  }, [scope]);
  const shown = useMemo(() => {
    // A pesquisa procura em toda a gente, seja qual for a lista aberta.
    if (searching) return searchMembers(rows, query);
    const test = FILTERS[tab]?.find(([key]) => key === filter)?.[2];
    const list = scope.filter((row) => (!country || row.country === country) && (!test || test(row, year)));
    const sort = ORDERS[order][1];
    return sort ? [...list].sort(sort) : list;
  }, [rows, scope, searching, query, tab, filter, country, order, year]);

  const groups = useMemo((): { title: string; hint?: string; rows: MemberRow[] }[] => {
    if (searching) return [{ title: shown.length === 1 ? '1 pessoa' : `${numberLabel(shown.length)} pessoas`, rows: shown }];
    if (tab !== 'due') {
      const noun = tab === 'all' ? ['membro', 'membros'] : ['pessoa', 'pessoas'];
      return [{ title: `${numberLabel(shown.length)} ${noun[shown.length === 1 ? 0 : 1]}`, rows: shown }];
    }
    const next = overview?.steps.find((step) => step.on > today && step.kind !== 'end');
    return [
      { title: 'Precisam de ti', hint: 'O lembrete automático não resolve', rows: shown.filter(needsYou) },
      { title: 'Recebem os avisos por email', hint: next && `O próximo sai a ${longDay(next.on)}`, rows: shown.filter((row) => !needsYou(row) && !row.lapsed) },
      { title: 'Perderam o acesso', hint: `Voltam quando pagarem a quota de ${year}`, rows: shown.filter((row) => !needsYou(row) && row.lapsed) },
    ].filter((group) => group.rows.length);
  }, [searching, shown, tab, overview, today, year]);
  const visible = useMemo(() => groups.flatMap((group) => group.rows), [groups]);

  const change = (next: Tab) => { setPicked(next); setQuery(''); setFilter(''); setCountry(''); setChosen(new Set()); };
  const choose = useCallback((id: string) => setChosen((current) => {
    const next = new Set(current);
    if (!next.delete(id)) next.add(id);
    return next;
  }), []);
  const pay = useCallback((id: string) => setPaying({ id }), []);
  const say = (text: string) => setToast({ text });

  const open = rows.find((row) => row.id === openId);
  const payer = rows.find((row) => row.id === paying?.id);
  // Quem acaba de pagar sai da lista: a ordem guardada deixa seguir para a pessoa seguinte.
  const trail = useRef<string[]>([]);
  if (!openId || visible.some((row) => row.id === openId)) trail.current = visible.map((row) => row.id);
  const at = trail.current.indexOf(openId || '');
  const step = (index: number) => (at >= 0 && trail.current[index] ? () => onOpen(trail.current[index]) : undefined);
  const people = visible.filter((row) => chosen.has(row.id));
  const emails = people.flatMap((row) => row.email ?? []);
  const phones = people.flatMap((row) => row.phone ?? []);
  const copy = async (list: string[], what: [string, string]) => {
    try {
      await navigator.clipboard.writeText(list.join(', '));
      say(`${list.length} ${what[list.length === 1 ? 0 : 1]}`);
    } catch {
      say('O browser não deixou copiar.');
    }
  };

  const TABS: [Tab, string][] = [['due', 'Por pagar'], ['all', 'Todos os membros'], ['left', 'Saíram'], ['account', 'Só têm conta']];
  return (
    <div className={s.root}>
      <div className={s.page}>
        <header className={s.top}>
          <button type="button" className={`${s.round} ${s.burger}`} aria-label="Abrir menu" onClick={openMenu}><MenuIcon size={20} /></button>
          <h1>Membros</h1>
          <label className={s.find}>
            <Search size={19} />
            <input type="search" value={query} placeholder="Nome, email ou número" aria-label="Procurar membro" onChange={(event) => { setQuery(event.target.value); setChosen(new Set()); }} />
            {query && <button type="button" aria-label="Limpar" onClick={() => setQuery('')}><X size={17} /></button>}
          </label>
          <button type="button" className={`${s.pill} ${s.solid} ${s.create}`} aria-label="Novo membro" disabled={!overview} onClick={() => setAdding(true)}><Plus size={19} /><span>Novo membro</span></button>
        </header>

        {!overview ? (
          failed ? (
            <div role="alert" className={s.empty}>
              <p>Não foi possível carregar os membros.</p>
              <button type="button" className={s.pill} onClick={onRetry}>Tentar outra vez</button>
            </div>
          ) : <div role="status" aria-label="A carregar" className={s.loading}><span /><span /><span /><span /></div>
        ) : (
          <>
            {!searching && <Season overview={overview} members={count.all} due={count.due} paid={paid} today={today} />}
            {!searching && (
              <nav className={s.tabs} aria-label="Listas de membros">
                {TABS.map(([key, label]) => (
                  <button key={key} type="button" aria-pressed={tab === key} onClick={() => change(key)}>{label}<span>{numberLabel(count[key])}</span></button>
                ))}
              </nav>
            )}
            {!searching && (
              <div className={s.filters}>
                {FILTERS[tab] && (
                  <select aria-label="Situação" value={filter} data-on={!!filter || undefined} onChange={(event) => setFilter(event.target.value)}>
                    <option value="">Todas as situações</option>
                    {FILTERS[tab]!.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                  </select>
                )}
                <select aria-label="País" value={country} data-on={!!country || undefined} onChange={(event) => setCountry(event.target.value)}>
                  <option value="">Todos os países</option>
                  {countries.map(([name, total]) => <option key={name} value={name}>{name} ({total})</option>)}
                </select>
                <select aria-label="Ordem" value={order} onChange={(event) => setOrder(event.target.value as Order)}>
                  {(Object.keys(ORDERS) as Order[]).map((key) => <option key={key} value={key}>{ORDERS[key][0]}</option>)}
                </select>
                {visible.length > 0 && (
                  <button type="button" className={s.link} onClick={() => setChosen(people.length === visible.length ? new Set() : new Set(visible.map((row) => row.id)))}>
                    {people.length === visible.length ? 'Limpar escolha' : 'Escolher todos'}
                  </button>
                )}
              </div>
            )}
            {!visible.length && (
              <div role="status" className={s.empty}>
                <p>{searching ? `Ninguém com «${query.trim()}».` : filter || country ? 'Ninguém com estes filtros.' : tab === 'due' ? 'Está tudo pago.' : 'Não há ninguém nesta lista.'}</p>
                {(searching || filter || country) && <button type="button" className={s.pill} onClick={() => { setQuery(''); setFilter(''); setCountry(''); }}>Limpar</button>}
              </div>
            )}
            {visible.length > 0 && groups.map((group) => (
              <section key={group.title} className={s.group}>
                <header><h2>{group.title}{tab === 'due' && !searching && <span>{numberLabel(group.rows.length)}</span>}</h2>{group.hint && <p>{group.hint}</p>}</header>
                <ul>
                  {group.rows.map((row) => <MemberListRow key={row.id} row={row} year={year} dueList={tab === 'due' && !searching} chosen={chosen.has(row.id)} onChoose={choose} onOpen={onOpen} onPay={pay} />)}
                </ul>
              </section>
            ))}
          </>
        )}
      </div>

      {people.length > 0 && (
        <div className={s.bar} role="region" aria-label="Pessoas escolhidas">
          <b>{people.length === 1 ? '1 pessoa' : `${people.length} pessoas`}</b>
          <button type="button" disabled={!emails.length} onClick={() => copy(emails, ['email copiado', 'emails copiados'])}>Copiar emails</button>
          <button type="button" disabled={!phones.length} onClick={() => copy(phones, ['telefone copiado', 'telefones copiados'])}>Copiar telefones</button>
          <button type="button" aria-label="Limpar escolha" onClick={() => setChosen(new Set())}><X size={18} /></button>
        </div>
      )}

      <Dialog side open={!!openId && !!overview} onClose={() => onOpen(null)} title={open?.name || 'Ficha'}>
        {open && overview ? (
          <MemberCard
            key={open.id} row={open} overview={overview} detail={detail} failed={detailFailed} onRetry={onRetryDetail}
            onClose={() => onOpen(null)} onStep={{ previous: step(at - 1), next: step(at + 1) }}
            onPay={() => pay(open.id)} onAction={(action) => setAsked({ action, row: open })}
            onSave={async (changes) => { await actions.save(open.id, changes); say('Dados guardados'); }}
          />
        ) : (
          <div className={s.card}>
            <div className={s.cardTop}><button type="button" className={s.round} aria-label="Fechar" onClick={() => onOpen(null)}><X size={19} /></button></div>
            <p>Esta ficha já não existe.</p>
          </div>
        )}
      </Dialog>
      <Dialog open={adding} onClose={() => setAdding(false)} title="Novo membro" busy={busy}>
        {adding && (
          <NewMemberForm
            rows={rows} onBusy={setBusy}
            onOpen={(id) => { setAdding(false); onOpen(id); }}
            onSubmit={async (values) => {
              const made = await actions.create(values);
              setAdding(false);
              setPaying({ id: made.id, password: made.temporaryPassword });
            }}
          />
        )}
      </Dialog>
      <Dialog open={!!payer} onClose={() => setPaying(null)} title="Registar pagamento" hint={payer && `${payer.name}${payer.number ? `, n.º ${payer.number}` : ''}`} busy={busy}>
        {payer && (
          <QuotaForm
            key={payer.id} row={payer} password={paying?.password} onBusy={setBusy}
            onSubmit={async (values) => { const text = await actions.register(payer.id, values); setPaying(null); say(text); }}
          />
        )}
      </Dialog>
      <Confirm asked={asked} onClose={() => setAsked(null)} onConfirm={async (action, row, reason) => {
        say(await actions.act(action, row.id, reason));
        if (action === 'delete') onOpen(null);
      }} />
      {toast && <Toast key={toast.text + chosen.size} text={toast.text} onDone={() => setToast(null)} />}
    </div>
  );
}

/** Fica por cima das janelas abertas. */
function Toast({ text, onDone }: { text: string; onDone: () => void }) {
  const element = useRef<HTMLDivElement>(null);
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    const node = element.current;
    if (node?.showPopover) {
      node.popover = 'manual';
      node.showPopover();
    }
    const timer = window.setTimeout(() => done.current(), 4500);
    return () => window.clearTimeout(timer);
  }, [text]);
  return <div ref={element} role="status" className={s.toast}>{text}</div>;
}
