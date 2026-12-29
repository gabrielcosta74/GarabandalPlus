"use client";
import { useMemo, useState } from "react";
import { Minus, Plus } from "lucide-react";
import type { LogisticsAccounts } from "../../../lib/logistics-accounts";
import { Count } from "../dashboard/Count";
import { euros } from "../dashboard/format";
import t from "../trip/trip.module.css";
import { BankPayments, Paid, useBank } from "./BankPayments";
import { ICONS, Mark } from "./Mark";
import { KINDS, day, paymentsOf, simulator, type Kind, type Line } from "./model";
import { Withdrawals } from "./Withdrawals";
import s from "./logistics.module.css";

const signed = (value: number) => `${value < 0 ? "−" : ""}${euros(Math.abs(value))}`;

export function Accounts({
  id,
  accounts,
  lines,
  today,
  onOpen,
  onKind,
  onChange,
}: {
  id: string;
  accounts: LogisticsAccounts;
  lines: Line[];
  today: string;
  onOpen: (key: string) => void;
  onKind: (kind: Kind) => void;
  onChange: () => Promise<unknown>;
}) {
  const { revenue, expenses, balance, withdrawals } = accounts;
  const kept = revenue.kept || 0;
  const payments = useMemo(() => paymentsOf(lines), [lines]);
  const bank = useBank(id, { title: accounts.pilgrimage.title, start: accounts.pilgrimage.startDate }, lines);
  const parts = (
    [
      ["hotel", expenses.hotels],
      ["restaurant", expenses.restaurants],
      ["transport", expenses.transport],
      ["museum", expenses.museum],
      ["other", expenses.other],
    ] as const
  )
    .filter(([, amount]) => amount > 0)
    .sort((a, b) => b[1] - a[1]);
  const loss = balance.result < 0;
  const most = Math.max(balance.revenue, balance.expense, 1);
  const unpriced = lines.filter((line) => !line.outside && !line.total).length;
  return (
    <>
      <div className={`${s.overview} ${s.result}`}>
        <section>
          <h2>{loss ? "Falta para cobrir os custos" : "O que sobra no fim"}</h2>
          <p className={t.money} data-loss={loss || undefined}>
            <Count value={Math.abs(balance.result)} format={euros} />
          </p>
          <p className={t.note}>
            {revenue.beds ? `Com as ${revenue.beds} pessoas de hoje.` : "Ainda sem inscritos."}
            {kept > 0 && ` Já conta ${euros(kept)} de quem desistiu.`}
            {revenue.held > 0 &&
              ` Mais ${euros(revenue.heldValue)} se ${revenue.held === 1 ? "o lugar guardado confirmar" : "os lugares guardados confirmarem"}.`}
            {unpriced > 0 &&
              ` ${unpriced === 1 ? "Há 1 custo" : `Há ${unpriced} custos`} ainda sem preço.`}
          </p>
        </section>
        <section className={s.flows}>
          <Flow
            name="Dos peregrinos"
            total={revenue.expected}
            done={revenue.received}
            most={most}
            said={`Entraram ${euros(revenue.received)}, faltam ${euros(Math.max(0, revenue.outstanding))}`}
          />
          {kept > 0 && (
            <Flow name="De quem desistiu" total={kept} done={kept} most={most} said="Já está recebido e fica" />
          )}
          <Flow
            name="Para os fornecedores"
            total={balance.expense}
            done={expenses.paid}
            most={most}
            said={`Pagos ${euros(expenses.paid)}, faltam ${euros(Math.max(0, expenses.due))}`}
          />
        </section>
      </div>

      <BankPayments id={id} bank={bank} lines={lines} onChange={onChange} />

      <div className={s.columns}>
        <section className={s.stage}>
          <h3>Para onde vai o dinheiro</h3>
          {!parts.length && <p className={t.note}>Ainda não há custos com preço.</p>}
          <ul>
            {parts.map(([kind, amount]) => {
              const Icon = ICONS[kind];
              const share = (amount * 100) / expenses.total;
              return (
                <li key={kind}>
                  <button type="button" className={s.part} onClick={() => onKind(kind)}>
                    <Icon size={20} />
                    <span>
                      <b>{KINDS[kind].many}</b>
                      <i aria-hidden>
                        <i style={{ width: `${share}%` }} />
                      </i>
                    </span>
                    <strong>
                      {euros(amount)}
                      <small>{Math.round(share)} %</small>
                    </strong>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
        <Simulator accounts={accounts} />
      </div>

      {withdrawals && <Withdrawals id={id} rows={withdrawals} onChange={onChange} />}

      <Paid lines={lines} linked={bank.linked} onOpen={onOpen} />

      {(payments.dated.length > 0 || payments.undated.length > 0) && (
        <section className={s.stage}>
          <h3>
            Próximos pagamentos{" "}
            {payments.dated.length > 0 && <span>{payments.dated.length}</span>}
          </h3>
          <ul>
            {payments.dated.map((item) => (
              <Due
                key={`${item.line.key}:${item.id}`}
                line={item.line}
                note={item.label}
                when={
                  item.daysLeft < 0
                    ? `Em atraso desde ${day(item.dueDate)}`
                    : item.dueDate === today
                      ? "Hoje"
                      : `Até ${day(item.dueDate)}`
                }
                late={item.daysLeft < 0}
                amount={item.left}
                onOpen={() => onOpen(item.line.key)}
              />
            ))}
            {payments.undated.map(({ line, amount }) => (
              <Due
                key={line.key}
                line={line}
                when="Sem data"
                amount={amount}
                onOpen={() => onOpen(line.key)}
              />
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

/** Bars on the same scale: what comes in against what goes out. */
function Flow({
  name,
  total,
  done,
  most,
  said,
}: {
  name: string;
  total: number;
  done: number;
  most: number;
  said: string;
}) {
  return (
    <div>
      <p>
        <span>{name}</span>
        <b>{euros(total)}</b>
      </p>
      <i style={{ width: `${Math.max(1, (total * 100) / most)}%` }} aria-hidden>
        <i style={{ width: `${total > 0 ? Math.min(100, (done * 100) / total) : 0}%` }} />
      </i>
      <small>{said}</small>
    </div>
  );
}

function Due({
  line,
  note,
  when,
  late,
  amount,
  onOpen,
}: {
  line: Line;
  note?: string | null;
  when: string;
  late?: boolean;
  amount: number;
  onOpen: () => void;
}) {
  return (
    <li>
      <div className={s.line} data-short>
        <button type="button" className={t.open} onClick={onOpen}>
          <span className="sr-only">Abrir {line.name}</span>
        </button>
        <Mark line={line} />
        <div className={s.who}>
          <h4>{line.name}</h4>
          <p>{note || KINDS[line.kind].one}</p>
        </div>
        <p className={s.state} data-late={late || undefined}>
          <span>{when}</span>
        </p>
        <p className={s.sum}>
          <b>{euros(amount)}</b>
        </p>
      </div>
    </li>
  );
}

function Simulator({ accounts }: { accounts: LogisticsAccounts }) {
  const sim = useMemo(() => simulator(accounts), [accounts]);
  const { beds } = accounts.revenue;
  const now = beds || accounts.pilgrimage.totalVacancies || 40;
  const [pax, setPax] = useState(now);
  const max = Math.max(now, accounts.pilgrimage.totalVacancies, 50, sim.even || 0) + 20;
  const result = sim.at(pax);
  const set = (value: number) => setPax(Math.min(max, Math.max(1, value)));
  return (
    <section className={`${s.stage} ${s.simulator}`}>
      <h3>E se forem mais, ou menos?</h3>
      <div className={s.pax}>
        <button type="button" aria-label="Menos uma pessoa" disabled={pax <= 1} onClick={() => set(pax - 1)}>
          <Minus size={20} />
        </button>
        <p>
          <b>{pax}</b> {pax === 1 ? "pessoa" : "pessoas"}
        </p>
        <button type="button" aria-label="Mais uma pessoa" disabled={pax >= max} onClick={() => set(pax + 1)}>
          <Plus size={20} />
        </button>
      </div>
      <input
        type="range"
        min={1}
        max={max}
        value={pax}
        aria-label="Número de pessoas"
        aria-valuetext={`${pax} pessoas, ${result.result < 0 ? "faltam" : "sobram"} ${euros(Math.abs(result.result))}`}
        style={{ "--at": `${((pax - 1) * 100) / (max - 1)}%` } as React.CSSProperties}
        onChange={(e) => set(Number(e.target.value))}
      />
      <dl className={s.bill}>
        <div>
          <dt>Entra</dt>
          <dd>{euros(result.revenue)}</dd>
        </div>
        <div>
          <dt>Sai{result.buses > 0 && `, com ${result.buses === 1 ? "1 autocarro" : `${result.buses} autocarros`}`}</dt>
          <dd>{euros(result.expense)}</dd>
        </div>
        <div>
          <dt>Custo por pessoa</dt>
          <dd>{euros(result.each)}</dd>
        </div>
        <div data-total data-loss={result.result < 0 || undefined}>
          <dt>{result.result < 0 ? "Falta" : "Sobra"}</dt>
          <dd>{signed(Math.abs(result.result))}</dd>
        </div>
      </dl>
      <p className={t.note}>
        {result.expense <= 0
          ? "Junte os custos na Viagem para o resultado ser certo."
          : sim.even
            ? `A partir de ${sim.even} pessoas a viagem paga-se.`
            : "Com estes preços a viagem não se paga."}
      </p>
      {pax !== now && (
        <button type="button" className={s.more} onClick={() => setPax(now)}>
          {beds ? `Voltar às ${beds} de hoje` : `Voltar a ${now}`}
        </button>
      )}
    </section>
  );
}
