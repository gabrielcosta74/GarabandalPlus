"use client";
import { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Check, LoaderCircle } from "lucide-react";
import { costTotalOf, stayCostOf, type LogisticsAccounts } from "../../../lib/logistics-accounts";
import { euros, price } from "../dashboard/format";
import { useSend } from "../trip/PaymentForms";
import type { LogisticsApi } from "./api";
import { Num, Pair, Problem } from "./fields";
import { Mark } from "./Mark";
import { nightsLabel, range, weekday } from "./model";
import { certainty, type Source, type Unit } from "./widgets";
import s from "./logistics.module.css";

const GROUPS: { source: Source; title: string }[] = [
  { source: "none", title: "Sem preço" },
  { source: "estimate", title: "Estimativa nossa" },
  { source: "supplier", title: "Dado pelo fornecedor" },
  { source: "proforma", title: "Com proforma" },
];

/** Every price of the trip, the ones still to be sure of first. */
export function Prices({
  accounts,
  units,
  api,
  onBusy,
  onChange,
  onOpen,
}: {
  accounts: LogisticsAccounts;
  units: Unit[];
  api: LogisticsApi;
  onBusy: (busy: boolean) => void;
  onChange: () => Promise<unknown>;
  onOpen: (key: string) => void;
}) {
  const still = useReducedMotion();
  const [open, setOpen] = useState<string | null>(null);
  const sure = certainty(units);
  return (
    <div className={s.prices}>
      <h2 tabIndex={-1}>Preços da viagem</h2>
      <p>
        {sure.estimate > 0.5
          ? `Faltam confirmar ${euros(sure.estimate)} com os fornecedores.`
          : sure.missing
            ? "Ainda há linhas sem preço."
            : "Todos os preços vieram dos fornecedores."}
      </p>
      <Certainty sure={sure} />
      {GROUPS.map(({ source, title }) => {
        const mine = units.filter((unit) => unit.source === source);
        if (!mine.length) return null;
        return (
          <section key={source}>
            <h3>
              {title}
              {source !== "none" && <span>{euros(mine.reduce((sum, unit) => sum + unit.total, 0))}</span>}
            </h3>
            <ul>
              <AnimatePresence initial={false} mode="popLayout">
                {mine.map((unit) => (
                  <motion.li
                    key={unit.key}
                    layout={still ? false : "position"}
                    initial={still ? false : { opacity: 0, y: -10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, transition: { duration: 0.12 } }}
                    transition={{ type: "spring", stiffness: 420, damping: 36 }}
                  >
                    <div className={s.priced}>
                      <button type="button" onClick={() => onOpen(unit.line.key)}>
                        <Mark line={unit.line} />
                        <span>
                          <b>{unit.line.name}</b>
                          <small>{about(unit)}</small>
                        </span>
                      </button>
                      <strong>{unit.total > 0 ? euros(unit.total) : ""}</strong>
                      {accounts.pricing && source !== "proforma" && (
                        <button
                          type="button"
                          className={s.pill}
                          aria-expanded={source === "supplier" ? undefined : open === unit.key}
                          aria-label={`${source === "supplier" ? "Corrigir" : source === "none" ? "Pôr preço" : "Confirmar"}: ${unit.line.name}`}
                          onClick={() => setOpen(open === unit.key ? null : unit.key)}
                        >
                          {source === "supplier" ? "Corrigir" : source === "none" ? "Pôr preço" : "Confirmar"}
                        </button>
                      )}
                    </div>
                    {open === unit.key && (
                      <Settle
                        unit={unit}
                        accounts={accounts}
                        api={api}
                        onBusy={onBusy}
                        onDone={async () => {
                          await onChange();
                          setOpen(null);
                        }}
                      />
                    )}
                  </motion.li>
                ))}
              </AnimatePresence>
            </ul>
          </section>
        );
      })}
    </div>
  );
}
const about = ({ stay, cost }: Unit) =>
  stay
    ? `${range(stay.checkIn, stay.checkOut)}, ${price(stay.sharedPricePerNight)} por pessoa e noite`
    : cost
      ? [
          cost.date && weekday(cost.date),
          `${price(cost.unitPrice)}${cost.pax === null ? " por pessoa" : cost.pax > 1 ? ` × ${cost.pax}` : ""}`,
        ]
          .filter(Boolean)
          .join(", ")
      : "";

export function Certainty({ sure }: { sure: ReturnType<typeof certainty> }) {
  const parts = (["proforma", "supplier", "estimate"] as const).filter((key) => sure[key] > 0);
  return (
    <div className={s.certain} aria-hidden>
      {parts.map((key) => (
        <i key={key} data-source={key} style={{ flexGrow: sure[key] }} />
      ))}
    </div>
  );
}

/** The price as the supplier gave it, starting from ours. */
function Settle({
  unit: { stay, cost },
  accounts,
  api,
  onBusy,
  onDone,
}: {
  unit: Unit;
  accounts: LogisticsAccounts;
  api: LogisticsApi;
  onBusy: (busy: boolean) => void;
  onDone: () => Promise<void>;
}) {
  const [each, setEach] = useState(stay ? stay.sharedPricePerNight : cost!.unitPrice);
  const [alone, setAlone] = useState(stay?.singleSupplementPerNight ?? 0);
  const { busy, error, setError, send } = useSend(onBusy);
  // With the lines of the proforma written down, the total comes from them.
  const byLines = !!stay?.lines.length;
  const total = stay
    ? stayCostOf({ ...stay, sharedPricePerNight: each, singleSupplementPerNight: alone }, accounts.roomMix).total
    : costTotalOf({ ...cost!, unitPrice: each }, accounts.revenue.beds);
  const save = (price_source: "supplier" | "estimate") => {
    if (!byLines && !each) return setError("Escreva o preço.");
    void send(
      async () => {
        if (stay)
          await api.stays.change(stay.id, {
            price_source,
            ...(byLines ? {} : { shared_price_per_night: each, single_supplement_per_night: alone }),
          });
        else await api.costs.change(cost!.id, { price_source, unit_price: each });
        await onDone();
      },
      () => undefined,
    );
  };
  return (
    <form
      className={s.settle}
      onSubmit={(e) => {
        e.preventDefault();
        save("supplier");
      }}
    >
      <fieldset disabled={busy}>
        {!byLines && (
          <Pair>
            <Num
              label={stay ? "Pessoa por noite" : cost!.pax === null ? "Por pessoa" : cost!.pax > 1 ? "Cada um" : "Preço"}
              unit="€"
              value={each}
              onChange={(value) => setEach(value ?? 0)}
            />
            {stay && <Num label="Mais, se individual" unit="€" value={alone} onChange={(value) => setAlone(value ?? 0)} />}
          </Pair>
        )}
        <div className={s.settled}>
          <p>
            <b>{price(total)}</b>
            <small>{stay ? nightsLabel(stayCostOf(stay, accounts.roomMix).nights) : "no total"}</small>
          </p>
          <button type="button" onClick={() => save("estimate")}>
            Ainda é estimativa
          </button>
          <button type="submit" data-main>
            {busy ? <LoaderCircle size={17} className={s.spin} /> : <Check size={17} />}
            É este o preço
          </button>
        </div>
      </fieldset>
      <Problem>{error}</Problem>
    </form>
  );
}
