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
import { FilterMenu, OrderMenu } from './FilterMenu';
import { applyFilters, fromQuery, inTab, isFiltered, NO_FILTERS, ORDERS, TABS, toQuery, type Filters, type Tab } from './filters';
import { RemindForm, type RemindResult } from './RemindDialog';
import { Season } from './Season';
import { longDay, needsYou } from './text';
import s from './members.module.css';

export type MembersActions = {
  register: (id: string, values: QuotaValues) => Promise<string>;
  create: (values: NewMember) => Promise<{ id: string; temporaryPassword: string | null }>;
  act: (action: CardAction, id: string, reason: string) => Promise<string>;
  save: (id: string, changes: Record<string, string>) => Promise<void>;
  addNote: (id: string, text: string) => Promise<void>;
  removeNote: (id: string, noteId: string) => Promise<void>;
  previewReminder: (id: string) => Promise<{ subject: string; html: string }>;
  remind: (ids: string[], onProgress: (done: number) => void) => Promise<RemindResult[]>;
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
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [query, setQuery] = useState('');
  const [chosen, setChosen] = useState<Set<string>>(new Set());
  const [paying, setPaying] = useState<{ id: string; password?: string | null } | null>(null);
  const [adding, setAdding] = useState(false);
  const [reminding, setReminding] = useState<MemberRow[] | null>(null);
  const [asked, setAsked] = useState<{ action: CardAction; row: MemberRow } | null>(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ text: string } | null>(null);

  const rows = useMemo(() => overview?.rows || [], [overview]);
  const year = overview?.year ?? 0;
  const today = civilDay(new Date());
  const tab: Tab = filters.tab ?? (overview && !overview.inSeason ? 'all' : 'due');
  const count = useMemo(() => Object.fromEntries((Object.keys(inTab) as Tab[]).map((key) => [key, rows.filter(inTab[key]).length])) as Record<Tab, number>, [rows]);
  const paid = useMemo(() => rows.filter((row) => row.kind === 'ok').length, [rows]);
  const searching = !!query.trim();

  // O endereço só se lê depois de a página abrir: no servidor ainda não existe.
  useEffect(() => setFilters(fromQuery(window.location.search)), []);
  const listTop = useRef<HTMLDivElement>(null);
  const filter = (changes: Partial<Filters>) => {
    // A meio da lista, mudar um filtro mostra a nova lista desde o princípio.
    if (listTop.current && listTop.current.getBoundingClientRect().top < 0) listTop.current.scrollIntoView({ behavior: 'instant' });
    const next = { ...filters, ...changes };
    setFilters(next);
    setChosen(new Set());
    window.history.replaceState(null, '', `${window.location.pathname}${toQuery(next)}`);
  };
  const result = useMemo(() => applyFilters(rows, tab, filters, year), [rows, tab, filters, year]);
  // A pesquisa procura em toda a gente, seja qual for a lista aberta.
  const shown = useMemo(() => (searching ? searchMembers(rows, query) : result.list), [rows, searching, query, result]);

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

  const clear = () => { setQuery(''); filter({ situation: '', countries: [], years: [] }); };
  const choose = useCallback((id: string) => setChosen((current) => {
    const next = new Set(current);
    if (!next.delete(id)) next.add(id);
    return next;
  }), []);
  const chooseAll = (list: MemberRow[]) => setChosen((current) => {
    const next = new Set(current);
    const all = list.every((row) => next.has(row.id));
    for (const row of list) if (all) next.delete(row.id); else next.add(row.id);
    return next;
  });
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
            <div ref={listTop} />
            {!searching && (
              <div className={s.controls}>
                <div>
                  <nav className={s.tabs} aria-label="Listas de membros">
                    {TABS.map(([key, label]) => (
                      <button key={key} type="button" aria-pressed={tab === key} onClick={() => filter({ tab: key, situation: '' })}>{label}<span>{numberLabel(count[key])}</span></button>
                    ))}
                  </nav>
                  <div className={s.menus}>
                    <FilterMenu label="País" options={result.countries} value={filters.countries} onChange={(countries) => filter({ countries })} />
                    <FilterMenu label={tab === 'account' ? 'Ano' : 'Entrada'} options={result.years} value={filters.years} onChange={(years) => filter({ years })} />
                    <OrderMenu options={ORDERS} value={filters.order} onChange={(order) => filter({ order })} />
                  </div>
                </div>
                {(result.situations.length > 1 || isFiltered(filters)) && (
                  <div className={s.chips} role="group" aria-label="Situação">
                    {result.situations.length > 1 && result.situations.map((option) => (
                      <button key={option.value} type="button" aria-pressed={filters.situation === option.value}
                        onClick={() => filter({ situation: filters.situation === option.value ? '' : option.value })}>
                        {option.label}{option.value && <span>{numberLabel(option.count)}</span>}
                      </button>
                    ))}
                    {isFiltered(filters) && <button type="button" className={s.clear} onClick={clear}><X size={16} />Limpar filtros</button>}
                  </div>
                )}
              </div>
            )}
            {!visible.length && (
              <div role="status" className={s.empty}>
                <p>{searching ? `Ninguém com «${query.trim()}».` : isFiltered(filters) ? 'Ninguém com estes filtros.' : tab === 'due' ? 'Está tudo pago.' : 'Não há ninguém nesta lista.'}</p>
                {(searching || isFiltered(filters)) && <button type="button" className={s.pill} onClick={clear}>{searching ? 'Limpar' : 'Limpar filtros'}</button>}
              </div>
            )}
            {visible.length > 0 && groups.map((group) => (
              <section key={group.title} className={s.group}>
                <header><h2>{group.title}{tab === 'due' && !searching && <span>{numberLabel(group.rows.length)}</span>}</h2>{group.hint && <p>{group.hint}</p>}
                  <button type="button" className={s.link} onClick={() => chooseAll(group.rows)}>{group.rows.every((row) => chosen.has(row.id)) ? 'Limpar escolha' : 'Escolher todos'}</button>
                </header>
                <ul>
                  {group.rows.map((row) => <MemberListRow key={row.id} row={row} overview={overview} dueList={tab === 'due' && !searching} chosen={chosen.has(row.id)} onChoose={choose} onOpen={onOpen} onPay={pay} />)}
                </ul>
              </section>
            ))}
          </>
        )}
      </div>

      {people.length > 0 && (
        <div className={s.bar} role="region" aria-label="Pessoas escolhidas">
          <b>{people.length === 1 ? '1 pessoa' : `${people.length} pessoas`}</b>
          {people.some((row) => row.kind === 'due') && <button type="button" data-main onClick={() => setReminding(people)}>Enviar lembrete</button>}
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
            onPay={() => pay(open.id)} onRemind={() => setReminding([open])}
            onNote={(text) => actions.addNote(open.id, text)} onRemoveNote={(note) => actions.removeNote(open.id, note)}
            onAction={(action) => setAsked({ action, row: open })}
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
      <Dialog open={!!reminding} onClose={() => setReminding(null)} title="Enviar lembrete" hint={reminding?.length === 1 ? reminding[0].name : undefined} busy={busy}>
        {reminding && overview && (
          <RemindForm
            rows={reminding} overview={overview} onBusy={setBusy} onPreview={actions.previewReminder} onSend={actions.remind}
            onDone={(text) => { setReminding(null); setChosen(new Set()); say(text); }}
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
