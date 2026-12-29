"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import {
  civilDay,
  lisbonMidnight,
  money,
  type FinanceData,
  type Source,
  type Transaction,
} from "../../../lib/admin-dashboard/model";
import PaymentMark from "../PaymentMark";
import { Drawer } from "./Drawer";
import { dateLabel, dayTitle, tripName } from "./format";
import s from "./dashboard.module.css";

const filters: [Source | null, string][] = [
  [null, "Tudo"],
  ["pilgrimages", "Peregrinações"],
  ["donations", "Donativos"],
  ["quotas", "Quotas"],
  ["store", "Loja"],
];
const openLabel: Record<Source, string> = {
  pilgrimages: "Abrir reserva",
  store: "Abrir encomenda",
  donations: "Abrir donativos",
  quotas: "Abrir membro",
};
const what = (tx: Transaction) =>
  tx.source === "pilgrimages" ? tripName(tx.detail) : tx.detail;
/** Fees are stored with a date only: midnight is not when they were paid. */
const clock = (tx: Transaction) =>
  Date.parse(tx.date) === lisbonMidnight(civilDay(new Date(tx.date))).getTime()
    ? null
    : dateLabel(tx.date, { hour: "2-digit", minute: "2-digit" });
const PAGE = 10;

/** Payments of the last 30 days as they arrive, whatever period the total shows. */
export function Payments({
  data,
  error,
}: {
  data?: FinanceData;
  error?: string;
}) {
  const [filter, setFilter] = useState<Source | null>(null);
  const [limit, setLimit] = useState(PAGE);
  const [openId, setOpenId] = useState<string | null>(null);
  const still = useReducedMotion();
  const all = data?.transactions || [];
  // The first list is just there; what appears later has just been paid.
  const known = useRef<Set<string>>();
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  useEffect(() => {
    if (!data) return;
    const ids = data.transactions.map((tx) => tx.id);
    if (known.current) {
      const added = ids.filter((id) => !known.current!.has(id));
      if (added.length) setFresh(new Set(added));
    }
    known.current = new Set([...(known.current || []), ...ids]);
  }, [data]);
  const matching = all.filter((tx) => !filter || tx.source === filter);
  const rows = matching.slice(0, limit);
  const open = all.find((tx) => tx.id === openId);
  const today = civilDay(new Date());
  const days = new Map<string, Transaction[]>();
  for (const tx of rows) {
    const day = civilDay(new Date(tx.date));
    days.set(day, [...(days.get(day) || []), tx]);
  }
  return (
    <section aria-labelledby="payments" className={s.payments}>
      <div className={s.heading}>
        <h2 id="payments">Pagamentos</h2>
        <Link href="/admin/transacoes" className={s.more}>
          Transações <ArrowRight size={16} />
        </Link>
      </div>
      <div className={s.filters} role="group" aria-label="Filtrar pagamentos">
        {filters.map(([key, label]) => (
          <button
            key={label}
            type="button"
            aria-pressed={filter === key}
            onClick={() => {
              setFilter(key);
              setLimit(PAGE);
            }}
          >
            {label}
          </button>
        ))}
      </div>
      {!data &&
        (error ? (
          <p className={s.empty}>Não foi possível carregar os pagamentos.</p>
        ) : (
          <div role="status" aria-label="A carregar" className={s.loading}>
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <span key={i} />
            ))}
          </div>
        ))}
      {data && !rows.length && (
        <p className={s.empty}>Sem pagamentos nos últimos 30 dias.</p>
      )}
      {[...days].map(([day, list]) => (
        <div key={day} className={s.day}>
          <h3>{dayTitle(day, today)}</h3>
          <ul>
            <AnimatePresence initial={false}>
              {list.map((tx) => (
                <motion.li
                  key={tx.id}
                  layout={still ? false : "position"}
                  initial={
                    still || !fresh.has(tx.id)
                      ? false
                      : { opacity: 0, height: 0 }
                  }
                  animate={{ opacity: 1, height: "auto" }}
                  transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                  data-new={fresh.has(tx.id)}
                >
                  <button
                    type="button"
                    className={s.payment}
                    onClick={() => setOpenId(tx.id)}
                  >
                    <PaymentMark method={tx.method?.key || "other"} />
                    <span className={s.who}>
                      <strong>{tx.name}</strong>
                      <span>{what(tx)}</span>
                    </span>
                    <span className={s.sum}>
                      <strong>+{money(tx.amount)}</strong>
                      <span>
                        {[
                          tx.method && tx.method.key !== "other"
                            ? tx.method.label
                            : null,
                          clock(tx),
                        ]
                          .filter(Boolean)
                          .join(", ")}
                      </span>
                    </span>
                  </button>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        </div>
      ))}
      {matching.length > limit && (
        <button
          type="button"
          className={s.showMore}
          onClick={() => setLimit(limit + 20)}
        >
          Mostrar mais
        </button>
      )}
      <Drawer
        open={!!open}
        onClose={() => setOpenId(null)}
        title={open?.name || ""}
      >
        {open && (
          <>
            <p className={s.hint}>{what(open)}</p>
            <p className={s.amount}>{money(open.amount)}</p>
            <dl className={s.facts}>
              <div>
                <dt>Quando</dt>
                <dd>
                  {[
                    dateLabel(open.date, {
                      day: "numeric",
                      month: "long",
                      year: "numeric",
                    }),
                    clock(open),
                  ]
                    .filter(Boolean)
                    .join(", ")}
                </dd>
              </div>
              <div>
                <dt>Método</dt>
                <dd>
                  {open.method && <PaymentMark method={open.method.key} />}
                  {open.method?.label || "Por identificar"}
                </dd>
              </div>
              <div>
                <dt>Origem</dt>
                <dd>{filters.find(([key]) => key === open.source)![1]}</dd>
              </div>
            </dl>
            <Link href={open.href} prefetch={false} className={s.primary}>
              {openLabel[open.source]}
            </Link>
          </>
        )}
      </Drawer>
    </section>
  );
}
