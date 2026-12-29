"use client";
import { useState } from "react";
import Link from "next/link";
import { ArrowDownLeft, ArrowUpRight, ArrowRight, ChevronRight } from "lucide-react";
import {
  money,
  type AccountingData,
  type OperationsData,
} from "../../../lib/admin-dashboard/model";
import { Cases } from "./Attention";
import { Drawer } from "./Drawer";
import { dayLabel, euros, monthName, numberLabel } from "./format";
import s from "./dashboard.module.css";

const sum = (months: Record<string, number>) =>
  Object.values(months).reduce((a, b) => a + b, 0);
/** "4 em dez, 19 em nov, 14 antes" */
function months(counts: Record<string, number>) {
  const list = Object.entries(counts).sort(([a], [b]) => b.localeCompare(a));
  const before = list.slice(2).reduce((total, [, n]) => total + n, 0);
  return [
    ...list.slice(0, 2).map(([m, n]) => `${n} em ${monthName(m, "short")}`),
    ...(before ? [`${before} antes`] : []),
  ].join(", ");
}

export function Accounting({
  data,
  failed,
  operations,
}: {
  data?: AccountingData;
  failed: boolean;
  operations?: OperationsData;
}) {
  const [open, setOpen] = useState(false);
  const invoices =
    operations?.tasks.filter((task) => task.group === "invoices") || [];
  const broken = operations?.counts.invoices ?? 0;
  const confirm = data ? sum(data.toConfirm) : 0;
  const missing = data ? sum(data.noInvoice) : 0;
  // The balance is read every few hours. Its age only matters when it is old.
  const old =
    data?.balanceAt && Date.now() - Date.parse(data.balanceAt) > 86400000;
  return (
    <section className={s.panel} aria-labelledby="accounting">
      <div className={s.heading}>
        <h2 id="accounting">Contabilidade</h2>
        <Link href="/admin/contabilidade" className={s.more}>
          Abrir <ArrowRight size={16} />
        </Link>
      </div>
      {failed && !data ? (
        <p className={s.empty}>Não foi possível carregar a contabilidade.</p>
      ) : !data ? (
        <div role="status" aria-label="A carregar" className={s.loading}>
          <span />
          <span />
        </div>
      ) : (
        <>
          <p className={s.label}>
            Saldo no Montepio{old && ` a ${dayLabel(data.balanceAt!)}`}
          </p>
          <p className={s.figure}>
            {data.balance == null ? "—" : money(data.balance)}
          </p>
          {data.period && (
            <dl className={s.flow}>
              <div>
                <dt>
                  <ArrowDownLeft size={16} /> Entrou em {monthName(data.period)}
                </dt>
                <dd>{euros(data.income)}</dd>
              </div>
              <div>
                <dt>
                  <ArrowUpRight size={16} /> Saiu em {monthName(data.period)}
                </dt>
                <dd>{euros(data.expenses)}</dd>
              </div>
            </dl>
          )}
        </>
      )}
      <div className={s.rows}>
        {confirm > 0 && (
          <Link href="/admin/contabilidade?tab=por-tratar" prefetch={false}>
            <span>
              Movimentos por confirmar
              <small>{months(data!.toConfirm)}</small>
            </span>
            <strong>{numberLabel(confirm)}</strong>
            <ChevronRight size={16} />
          </Link>
        )}
        {missing > 0 && (
          <Link href="/admin/contabilidade?tab=por-tratar" prefetch={false}>
            <span>
              Despesas sem fatura
              <small>{months(data!.noInvoice)}</small>
            </span>
            <strong>{numberLabel(missing)}</strong>
            <ChevronRight size={16} />
          </Link>
        )}
        {broken > 0 && (
          <button type="button" onClick={() => setOpen(true)}>
            <span>
              Faturas com problema
              <small>Vê o motivo antes de repetir</small>
            </span>
            <strong>{numberLabel(broken)}</strong>
            <ChevronRight size={16} />
          </button>
        )}
        {data && !confirm && !missing && !broken && operations && (
          <div>
            <span>
              {operations.counts.invoices == null
                ? "Não foi possível confirmar as faturas"
                : "Nada por tratar"}
            </span>
          </div>
        )}
      </div>
      <Drawer
        open={open}
        onClose={() => setOpen(false)}
        title="Faturas com problema"
      >
        <Cases
          items={invoices}
          count={broken}
          hint="Vê o motivo antes de repetir a emissão."
          href="/admin/faturacao"
          all="Abrir faturação"
        />
      </Drawer>
    </section>
  );
}
