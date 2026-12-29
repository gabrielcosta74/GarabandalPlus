"use client";
import { useState } from "react";
import { Check, ChevronRight } from "lucide-react";
import {
  civilDay,
  money,
  type AttentionItem,
  type OperationsData,
} from "../../../lib/admin-dashboard/model";
import { Cases } from "./Attention";
import { Drawer } from "./Drawer";
import { euros, numberLabel, tripName } from "./format";
import s from "./dashboard.module.css";

const trip = (item: AttentionItem) => tripName(item.detail.split(" · ")[0]);
function late(date: string) {
  const days = Math.round(
    (Date.parse(civilDay(new Date())) -
      Date.parse(civilDay(new Date(date)))) /
      86400000,
  );
  return `${days} ${days === 1 ? "dia" : "dias"}`;
}

/** Who should have paid by now, and what comes next. */
export function Owed({
  data,
  failed,
}: {
  data?: OperationsData;
  failed: boolean;
}) {
  const [open, setOpen] = useState<"late" | "soon" | null>(null);
  const rows = data?.tasks.filter((task) => task.group === "overdue") || [];
  const count = data?.counts.overdue ?? 0;
  const due = data?.due;
  const unknown = failed || (!!data && !due);
  return (
    <section className={s.panel} aria-labelledby="owed">
      <div className={s.heading}>
        <h2 id="owed">Reservas em atraso</h2>
        {count > 0 && <span className={s.badge}>{numberLabel(count)}</span>}
      </div>
      {unknown ? (
        <p className={s.empty}>Não foi possível confirmar os atrasos.</p>
      ) : !due ? (
        <div role="status" aria-label="A carregar" className={s.loading}>
          <span />
          <span />
        </div>
      ) : count ? (
        <>
          <p className={s.figure} data-late>
            {money(due.overdueAmount)}
          </p>
          <ul>
            {rows.slice(0, 4).map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  className={s.line}
                  onClick={() => setOpen("late")}
                >
                  <span className={s.who}>
                    <strong>{item.title}</strong>
                    <span>{trip(item)}</span>
                  </span>
                  <span className={s.sum}>
                    <strong>{money(item.amount!)}</strong>
                    <span data-late>{late(item.since)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {count > 4 && (
            <button
              type="button"
              className={s.showMore}
              onClick={() => setOpen("late")}
            >
              Ver as {numberLabel(count)}
            </button>
          )}
        </>
      ) : (
        <p className={s.clear}>
          <Check size={18} strokeWidth={2.4} />
          Ninguém em atraso
        </p>
      )}
      {due && (
        <div className={s.rows}>
          <button
            type="button"
            onClick={() => setOpen("soon")}
            disabled={!due.soonCount}
          >
            <span>
              A receber nos próximos 30 dias
              <small>
                {due.soonCount
                  ? `${numberLabel(due.soonCount)} ${due.soonCount === 1 ? "prestação" : "prestações"}`
                  : "Sem prestações marcadas"}
              </small>
            </span>
            <strong>{euros(due.soonAmount)}</strong>
            <ChevronRight size={16} />
          </button>
          <div>
            <span>Total por receber das viagens</span>
            <strong>{euros(data?.outstanding)}</strong>
          </div>
        </div>
      )}
      <Drawer
        open={!!open}
        onClose={() => setOpen(null)}
        title={open === "soon" ? "Próximas prestações" : "Reservas em atraso"}
      >
        {open === "soon" && due ? (
          <Cases
            items={due.soon}
            count={due.soonCount}
            hint={`${money(due.soonAmount)} até daqui a 30 dias.`}
            href="/admin/peregrinacoes"
            all="Abrir peregrinações"
          />
        ) : (
          <Cases
            items={rows}
            count={count}
            hint="O prazo para pagar já passou."
            href="/admin/peregrinacoes"
            all="Abrir peregrinações"
          />
        )}
      </Drawer>
    </section>
  );
}
