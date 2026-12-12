'use client';

import { useEffect, useState } from 'react';
import { getBrowserAccessToken } from '../../../lib/supabase-browser';
import type { AccountReport, PaywallReport, RetentionReport } from '../../../lib/app-decisions';
import { platformName, type Insights } from '../../../lib/app-usage-insights';
import { DataTable, Empty, Panel, Stat } from './app-dashboard-ui';
import { fmt, shortDay } from './primitives';
import styles from './app-analytics.module.css';

const ratio = (n: number, base: number) => (base ? fmt((100 * n) / base, 1) + '%' : '—');
const fraction = (n: number, base: number) =>
  base ? (
    <span className="whitespace-nowrap">
      <strong>{ratio(n, base)}</strong>{' '}
      <span className={styles.caption}>
        {fmt(n)}/{fmt(base)}
      </span>
    </span>
  ) : (
    '—'
  );
const date = (value: string) => new Date(value).toLocaleDateString('pt-PT', { timeZone: 'Europe/Lisbon' });

export function Activation({ data }: { data: RetentionReport }) {
  return (
    <>
      <Panel
        title="Primeira oração e regresso"
        detail={
          shortDay(data.start) +
          ' a ' +
          shortDay(data.end) +
          ' · Dias completos · Filtros aplicados no primeiro dia observado na app. O regresso conta em qualquer versão ou público.'
        }
      >
        <div className="mb-4 grid gap-3 md:grid-cols-2">
          <Stat
            label="Rezaram em pelo menos 3 dos últimos 7 dias"
            value={fmt(data.habit)}
            caption={
              fmt(data.active) +
              ' aparelhos ativos · Semana anterior, ' +
              fmt(data.previousHabit) +
              ' de ' +
              fmt(data.previousActive)
            }
          />
          <Stat
            label="Concluíram uma oração no primeiro dia"
            value={fraction(data.cohorts.find((c) => c.activated)?.devices ?? 0, data.cohorts[0]?.devices ?? 0)}
            caption="Exclui a oração guiada de introdução. A associação com o regresso não demonstra causalidade."
          />
        </div>
        <DataTable
          label="Regresso exato por primeira oração"
          headers={['Primeiro dia', 'Aparelhos', 'Dia 1', 'Dia 7', 'Dia 30']}
        >
          {data.cohorts.map((r) => (
            <tr key={String(r.activated)}>
              <td>{r.activated === null ? 'Todos' : r.activated ? 'Com conclusão' : 'Sem conclusão'}</td>
              <td>{fmt(r.devices)}</td>
              <td>{fraction(r.day1, r.base1)}</td>
              <td>{fraction(r.day7, r.base7)}</td>
              <td>{fraction(r.day30, r.base30)}</td>
            </tr>
          ))}
        </DataTable>
        <p className={styles.caption + ' mt-3'}>
          Cada coluna mede o regresso no dia exato. Só entram aparelhos com tempo de observação suficiente. Escolha 90
          dias ou mais para ver o dia 30.
        </p>
      </Panel>
      <Panel
        title="Pedidos para iniciar sessão"
        detail="Eventos no período selecionado, incluindo hoje. Os fechos e as entradas são independentes. Uma entrada pode usar uma conta antiga."
      >
        {data.gates?.length ? (
          <DataTable
            label="Pedidos de conta por motivo"
            headers={['Motivo', 'Aparelhos expostos', 'Pedidos', 'Fechos', 'Entradas']}
          >
            {data.gates.map((row) => (
              <tr key={row.reason}>
                <td>{row.reason}</td>
                <td>{fmt(row.devices)}</td>
                <td>{fmt(row.views)}</td>
                <td>{fmt(row.dismissed)}</td>
                <td>{fmt(row.signedIn)}</td>
              </tr>
            ))}
          </DataTable>
        ) : (
          <Empty>{data.gates ? 'Sem pedidos registados.' : 'Não foi possível carregar os pedidos.'}</Empty>
        )}
      </Panel>
    </>
  );
}

const sourceNames: Record<string, string> = {
  recovery: 'Oferta de recuperação',
  rosary: 'Terço',
  onboarding: 'Introdução',
  confession: 'Confissão',
  catechism: 'Catecismo',
  bible: 'Bíblia',
  onboarding_plan: 'Plano na introdução',
  plan_create: 'Criar plano',
  plan_continue: 'Continuar plano',
  other: 'Outra ou sem origem',
};
const outcomes: Record<string, string> = {
  cancelled: 'Cancelado',
  purchased: 'Compra comunicada',
  restored: 'Restauro comunicado',
  failed: 'Falhou',
  error: 'Erro',
  pending: 'Pendente',
};

export function Paywall({ data, insights }: { data: PaywallReport; insights: Insights }) {
  const funnel = insights.paywall.funnel;
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat
          label="Viram o Rezar+"
          value={fmt(funnel.viewed)}
          caption={fmt(insights.totals.current?.paywallViews) + ' visualizações'}
        />
        <Stat
          label="Ofertas de subscrição"
          value={data.firstOffer ? fmt(data.plansReady) : '—'}
          caption="Vezes em que os planos ficaram disponíveis"
        />
        <Stat label="Fechos registados" value={data.dismissed || '—'} caption="Apenas versões que comunicam a saída" />
        <Stat
          label="Falhas de oferta"
          value={data.firstOffer ? fmt(data.errors) : '—'}
          caption="Loja indisponível, erro ou falta de planos"
        />
      </div>
      <Panel
        title="Decisões por oferta"
        detail="Aparelhos distintos. Só contam passos por ordem na mesma sessão e origem. Um aparelho pode passar por mais de uma oferta."
      >
        {data.totals.length ? (
          <div className="grid gap-4 lg:grid-cols-2">
            {data.totals.map((r) => {
              const subscription = r.kind === 'ready';
              const steps: [string, number][] = subscription
                ? [
                    ['Oferta pronta', r.devices],
                    ['Tocaram em subscrever', r.tapped],
                    ['Iniciaram o pagamento', r.checkout],
                    ['Compra comunicada', r.purchased],
                    ['Acesso confirmado na app', r.confirmed],
                  ]
                : [
                    ['Viram a adesão', r.devices],
                    ['Tocaram em aderir', r.tapped],
                  ];
              return (
                <section className="rounded-xl bg-[#f4f6fc] p-4" key={r.kind + r.platform}>
                  <h3 className="mb-4 text-sm font-semibold">
                    {platformName[r.platform]} · {subscription ? 'Subscrição Rezar+' : 'Adesão de membro'}
                  </h3>
                  {steps.map(([label, n]) => (
                    <div key={label} className="mb-3">
                      <div className="mb-1 flex justify-between gap-2 text-xs">
                        <span>{label}</span>
                        <strong>
                          {fmt(n)} · {ratio(n, r.devices)}
                        </strong>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-[#dfe5f6]">
                        <div
                          className="h-full rounded-full bg-[#5161dd]"
                          style={{ width: (100 * n) / r.devices + '%' }}
                        />
                      </div>
                    </div>
                  ))}
                  <p className={styles.caption}>
                    {subscription
                      ? fmt(r.cancelled) + ' aparelhos com cancelamento. O acesso pode incluir um teste gratuito.'
                      : 'O clique abre o percurso de membro. A adesão paga ainda não é atribuída.'}
                  </p>
                </section>
              );
            })}
          </div>
        ) : (
          <Empty>Sem ofertas elegíveis registadas. Verifique a versão selecionada.</Empty>
        )}
        <p className={styles.caption + ' mt-3'}>
          {data.firstOffer ? 'Primeiro estado de oferta no período em ' + date(data.firstOffer) + '. ' : ''}
          {fmt(data.unlinked)} pagamentos iniciados sem sequência completa.{' '}
          {data.trials > 0 && fmt(data.trials) + ' testes comunicados pela loja.'}
        </p>
      </Panel>
      {!!data.sources.length && (
        <Panel
          title="Onde foi apresentada a oferta"
          detail="A taxa conta aparelhos que tocaram no botão. Uma nova oferta pode surgir na mesma sessão."
        >
          <DataTable
            label="Ofertas por origem"
            headers={['Origem', 'Plataforma', 'Oferta', 'Ofertas', 'Aparelhos', 'Toques', 'Pagamentos iniciados']}
          >
            {data.sources.map((r) => (
              <tr key={[r.platform, r.kind, r.source].join(':')}>
                <td>{sourceNames[r.source!] ?? r.source}</td>
                <td>{platformName[r.platform]}</td>
                <td>{r.kind === 'ready' ? 'Rezar+' : 'Membro'}</td>
                <td>{fmt(r.offers)}</td>
                <td>{fmt(r.devices)}</td>
                <td>{fraction(r.tapped, r.devices)}</td>
                <td>{r.kind === 'ready' ? fmt(r.checkout) : '—'}</td>
              </tr>
            ))}
          </DataTable>
        </Panel>
      )}
      <Panel
        title="Escolhas de plano"
        detail="Contagem de ações. O plano inicial pode ser subscrito sem mudar de opção. A oferta de teste no botão não confirma o início do teste."
      >
        {data.plans.length ? (
          <DataTable
            label="Decisões por plano"
            headers={['Plataforma', 'Plano', 'Mudanças de plano', 'Toques em subscrever', 'Com oferta de teste']}
          >
            {data.plans.map((r) => (
              <tr key={r.plan + r.platform}>
                <td>{platformName[r.platform]}</td>
                <td>{r.plan}</td>
                <td>{fmt(r.changes)}</td>
                <td>{fmt(r.taps)}</td>
                <td>{fmt(r.trial)}</td>
              </tr>
            ))}
          </DataTable>
        ) : (
          <Empty />
        )}
      </Panel>
      <Panel
        title="Resultados comunicados pela app"
        detail="Todos os eventos, incluindo versões sem informação de oferta. Os restauros e testes gratuitos não representam receita."
      >
        {insights.paywall.purchases.length ? (
          <DataTable label="Resultados da loja" headers={['Ação', 'Produto', 'Resultado', 'Eventos', 'Contas']}>
            {insights.paywall.purchases.map((r, i) => (
              <tr key={i}>
                <td>{r.action === 'restore' ? 'Restaurar' : 'Subscrever'}</td>
                <td>{r.product || '—'}</td>
                <td>{outcomes[r.outcome ?? ''] ?? r.outcome}</td>
                <td>{fmt(r.total)}</td>
                <td>{fmt(r.accounts)}</td>
              </tr>
            ))}
          </DataTable>
        ) : (
          <Empty />
        )}
      </Panel>
    </div>
  );
}

const consent = {
  explicit: 'Explícito · validar finalidade',
  suppressed: 'Suprimido',
  unknown: 'Sem prova',
  assumed: 'Presumido',
};
const evidence = { both: 'Evento e código', code: 'Código por email', event: 'Evento da app' };
const initial = { query: '', filter: '', page: 1, reveal: '' };

export function Accounts({ days }: { days: number }) {
  const [request, setRequest] = useState(initial);
  const [search, setSearch] = useState('');
  const [data, setData] = useState<AccountReport>();
  const [failed, setFailed] = useState(false);
  function update(patch: Partial<typeof initial>) {
    setData(undefined);
    setFailed(false);
    setRequest({ ...request, reveal: '', ...patch });
  }
  useEffect(() => {
    const controller = new AbortController();
    const signal = controller.signal;
    async function read() {
      const token = await getBrowserAccessToken();
      if (!token) throw new Error();
      const response = await fetch('/api/admin/app-usage?days=' + days, {
        method: 'POST',
        cache: 'no-store',
        signal,
        headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...request, report: 'contas' }),
      });
      if (!response.ok) throw new Error();
      const result = await response.json();
      if (!signal.aborted) setData(result);
    }
    void read().catch(() => {
      if (!signal.aborted) setFailed(true);
    });
    return () => controller.abort();
  }, [days, request]);
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Contas prováveis" value={fmt(data?.total)} caption="Criadas no período, sem duplicação" />
        <Stat label="Email confirmado" value={fmt(data?.verified)} caption="Confirmação atual da conta" />
        <Stat
          label="Consentimento a validar"
          value={fmt(data?.review)}
          caption="Email confirmado, consentimento explícito e sem supressão"
        />
        <Stat label="Suprimidas" value={fmt(data?.suppressed)} caption="Excluídas das campanhas" />
      </div>
      <Panel
        title="Contas com origem provável na app"
        detail="Todas as plataformas. Cruzamento do evento de registo identificado com a marca do fluxo de código por email. Uma entrada logo após o registo no site também pode gerar este evento."
      >
        <form
          className={styles.controls + ' mb-4'}
          onSubmit={(e) => {
            e.preventDefault();
            update({ query: search, page: 1 });
          }}
        >
          <input
            aria-label="Nome ou email"
            className={styles.control}
            placeholder="Nome ou email"
            type="search"
            autoComplete="off"
            maxLength={120}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select
            aria-label="Filtrar contas"
            className={styles.control}
            value={request.filter}
            onChange={(e) => update({ filter: e.target.value, query: search, page: 1 })}
          >
            <option value="">Todas as contas</option>
            <option value="both">Dois sinais de origem</option>
            <option value="pending">Email por confirmar</option>
            <option value="review">Consentimento a validar</option>
            <option value="suppressed">Suprimidas</option>
          </select>
          <button className={styles.control} type="submit">
            Pesquisar
          </button>
          <button
            className={styles.action}
            type="button"
            onClick={() => {
              setSearch('');
              update(initial);
            }}
          >
            Limpar
          </button>
        </form>
        {failed ? (
          <div role="alert">
            Não foi possível carregar as contas.{' '}
            <button className={styles.action} onClick={() => update({})}>
              Tentar novamente
            </button>
          </div>
        ) : !data ? (
          <Empty>A consultar contas…</Empty>
        ) : !data.accounts.length ? (
          <Empty>Sem contas para estes critérios.</Empty>
        ) : (
          <DataTable
            label="Contas com origem provável na app"
            headers={['Criação', 'Conta', 'Método', 'Origem provável', 'Email', 'Marketing']}
          >
            {data.accounts.map((a) => (
              <tr key={a.id}>
                <td>{date(a.created)}</td>
                <td>
                  <strong>{a.name || 'Sem nome'}</strong>
                  <div className="break-all">{a.email || 'Sem email'}</div>
                  {a.email && (
                    <button
                      className={styles.action}
                      type="button"
                      onClick={() => update({ reveal: data.revealed === a.id ? '' : a.id })}
                    >
                      {data.revealed === a.id ? 'Ocultar' : 'Ver email'}
                    </button>
                  )}
                </td>
                <td>{a.provider || '—'}</td>
                <td>{evidence[a.evidence]}</td>
                <td>{a.verified ? 'Confirmado' : 'Pendente'}</td>
                <td>{consent[a.consent]}</td>
              </tr>
            ))}
          </DataTable>
        )}
        {data && (
          <div className={styles.controls + ' mt-4'}>
            <span className={styles.caption}>
              {fmt(data.matches)} resultados · Página {data.page} de {data.pages}
            </span>
            {data.page > 1 && (
              <button className={styles.action} onClick={() => update({ page: data.page - 1 })}>
                Anterior
              </button>
            )}
            {data.page < data.pages && (
              <button className={styles.action} onClick={() => update({ page: data.page + 1 })}>
                Seguinte
              </button>
            )}
            <button className={styles.action} onClick={() => update({})}>
              Atualizar
            </button>
          </div>
        )}
        <p className={styles.caption + ' mt-4'}>
          {data && fmt(data.unidentified) + ' eventos de registo sem conta associada no período. '}A consulta do email é
          registada. Antes de qualquer campanha, valide a finalidade do consentimento e as supressões atuais no
          Marketing.
        </p>
      </Panel>
    </div>
  );
}
