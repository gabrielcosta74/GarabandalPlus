"use client";
import type { LogisticsAccounts } from "../../../lib/logistics-accounts";
import { Count } from "../dashboard/Count";
import { euros } from "../dashboard/format";
import { day, paymentsOf, type Line } from "./model";
import { Certainty } from "./PricesPop";
import { certainty, type Deadline, type Unit } from "./widgets";
import s from "./logistics.module.css";

const LEGEND = [
  ["proforma", "Com proforma"],
  ["supplier", "Dado pelo fornecedor"],
  ["estimate", "Estimativa nossa"],
] as const;
const left = (days: number) =>
  days < 0 ? "Em atraso" : days === 0 ? "Hoje" : days === 1 ? "Amanhã" : `${days} dias`;

export function Widgets({
  accounts,
  lines,
  units,
  deadlines,
  onAccounts,
  onPrices,
  onGo,
}: {
  accounts: LogisticsAccounts;
  lines: Line[];
  units: Unit[];
  deadlines: Deadline[];
  onAccounts: () => void;
  onPrices: () => void;
  onGo: (to: Deadline["to"]) => void;
}) {
  const { total, paid, due } = accounts.expenses;
  const { withoutDate } = paymentsOf(lines);
  const sure = certainty(units);
  return (
    <div className={s.widgets}>
      <section className={s.widget}>
        <button type="button" onClick={onAccounts}>
          <span className="sr-only">Ver as contas da viagem</span>
        </button>
        <h2>Falta pagar aos fornecedores</h2>
        <p className={s.fact}>
          <Count value={Math.max(0, due)} format={euros} />
        </p>
        <div className={s.meter} aria-hidden>
          {paid > 0 && <i style={{ width: `${total > 0 ? Math.min(100, (paid * 100) / total) : 0}%` }} />}
        </div>
        {total > 0 ? (
          <dl>
            <div>
              <dt>Já pago</dt>
              <dd>{euros(paid)}</dd>
            </div>
            <div>
              <dt>Total da viagem</dt>
              <dd>{euros(total)}</dd>
            </div>
          </dl>
        ) : (
          <p className={s.none}>Ainda não há custos nesta peregrinação.</p>
        )}
      </section>

      <section className={s.widget}>
        <button type="button" onClick={onPrices}>
          <span className="sr-only">Ver de onde vem cada preço</span>
        </button>
        <h2>Preços certos</h2>
        <p className={s.fact}>
          <Count value={sure.share} format={(value) => `${Math.round(value)} %`} />
          <small>do total</small>
        </p>
        <Certainty sure={sure} />
        {sure.total > 0 || sure.missing ? (
          <dl>
            {LEGEND.filter(([key]) => sure[key] > 0).map(([key, label]) => (
              <div key={key} data-source={key}>
                <i aria-hidden />
                <dt>{label}</dt>
                <dd>{euros(sure[key])}</dd>
              </div>
            ))}
            {sure.missing > 0 && (
              <div>
                <i aria-hidden />
                <dt>Sem preço</dt>
                <dd>{sure.missing}</dd>
              </div>
            )}
          </dl>
        ) : (
          <p className={s.none}>Aqui vê quais os preços já dados pelos fornecedores.</p>
        )}
      </section>

      <section className={s.widget}>
        <h2>A seguir</h2>
        {deadlines.length ? (
          <ul className={s.soon}>
            {deadlines.slice(0, 3).map((item) => {
              const [number, month] = day(item.date).split(" ");
              return (
                <li key={item.key}>
                  <button type="button" data-late={item.daysLeft < 0 || undefined} onClick={() => onGo(item.to)}>
                    <time dateTime={item.date}>
                      <b>{number}</b>
                      <small>{month}</small>
                    </time>
                    <span>
                      <b>{item.title}</b>
                      <small>{item.note}</small>
                    </span>
                    <em>{left(item.daysLeft)}</em>
                  </button>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className={s.none}>Sem prazos marcados. As datas para pagar aparecem aqui.</p>
        )}
        {withoutDate > 0.5 && <p className={s.rest}>{euros(withoutDate)} ainda sem data para pagar</p>}
      </section>
    </div>
  );
}
