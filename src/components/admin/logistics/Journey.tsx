"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Check, Plus, X } from "lucide-react";
import { toast } from "sonner";
import type { LogisticsAccounts } from "../../../lib/logistics-accounts";
import { euros } from "../dashboard/format";
import t from "../trip/trip.module.css";
import { Choose, QuickCost, QuickStay, type Start } from "./AddPop";
import { logisticsApi } from "./api";
import { Days } from "./Days";
import { Settlement, write } from "./FixPop";
import type { Opened } from "./LinePanel";
import { ICONS, Mark } from "./Mark";
import { Pop } from "./Pop";
import { Prices } from "./PricesPop";
import { Widgets } from "./Overview";
import {
  KINDS,
  day,
  nightsLabel,
  quotesFor,
  range,
  stagesOf,
  stepOf,
  weekday,
  type Fix,
  type Kind,
  type Line,
  type Stage,
  type Todo,
} from "./model";
import { calendar, deadlinesOf, lineSource, SOURCES, unitsOf, type Source } from "./widgets";
import s from "./logistics.module.css";

type Popped =
  | { name: "add"; start: Start; fromMenu?: boolean }
  | { name: "prices" }
  | { name: "fix"; todo: Todo };

/** One sentence says where it stands. */
function State({ line }: { line: Line }) {
  const { next, overdue } = line.plan;
  if (line.outside)
    return (
      <p className={s.state}>
        <span>Fora das contas, cada um paga o seu</span>
      </p>
    );
  if (line.total > 0 && line.left < 0.5)
    return (
      <p className={s.state} data-done>
        <Check size={17} /> <b>Tudo pago</b>
      </p>
    );
  return (
    <p className={s.state} data-late={overdue.length > 0 || undefined}>
      <b>{stepOf(line.status).label}</b>
      {next && (
        <span>
          {euros(next.left)}{" "}
          {next.daysLeft < 0 ? `em atraso desde ${day(next.dueDate)}` : `até ${day(next.dueDate)}`}
        </span>
      )}
    </p>
  );
}

function Row({ line, source, i, onOpen }: { line: Line; source: Source; i: number; onOpen: () => void }) {
  const about =
    line.kind === "hotel"
      ? [nightsLabel(line.nights), [...new Set(line.stays.map((stay) => stay.board).filter(Boolean))].join(" e ")]
      : [
          line.from && weekday(line.from),
          line.place || (line.kind === "restaurant" ? "Restaurante por escolher" : ""),
        ];
  return (
    <li style={{ "--i": i } as React.CSSProperties}>
      <div className={s.line}>
        <button type="button" className={t.open} onClick={onOpen}>
          <span className="sr-only">Abrir {line.name}</span>
        </button>
        <Mark line={line} />
        <div className={s.who}>
          <h4>{line.name}</h4>
          <p>{about.filter(Boolean).join(" · ")}</p>
        </div>
        <State line={line} />
        <p className={s.sum}>
          {line.outside ? null : line.total > 0 ? (
            <>
              <b>{euros(line.total)}</b>
              {line.paid > 0 && line.left >= 0.5 ? (
                <span>faltam {euros(line.left)}</span>
              ) : (
                line.left >= 0.5 && SOURCES[source].short && <span>{SOURCES[source].short}</span>
              )}
            </>
          ) : (
            <span>Sem preço</span>
          )}
        </p>
      </div>
    </li>
  );
}

function Todos({
  id,
  todos,
  empty,
  onGo,
}: {
  id: string;
  todos: Todo[];
  empty: boolean;
  onGo: (todo: Todo) => void;
}) {
  const still = useReducedMotion();
  const store = `logistica-visto:${id}`;
  const [seen, setSeen] = useState<string[]>([]);
  const [all, setAll] = useState(false);
  useEffect(() => {
    try {
      setSeen(JSON.parse(localStorage.getItem(store) || "[]"));
    } catch {
      // Without storage everything simply stays on the list.
    }
  }, [store]);
  const hide = (key: string) => {
    const next = [...seen, key];
    setSeen(next);
    try {
      localStorage.setItem(store, JSON.stringify(next));
    } catch {
      // It still goes away until the page is opened again.
    }
  };
  // Late payments cannot be put aside.
  const left = todos.filter((todo) => todo.level === "alert" || !seen.includes(todo.key));
  const shown = all ? left : left.slice(0, 4);
  return (
    <section className={s.todos}>
      <h2>Por tratar</h2>
      {!left.length && (
        <p className={s.calm}>
          {empty ? "Nada por agora." : <><Check size={19} /> Está tudo em ordem.</>}
        </p>
      )}
      <ul>
        <AnimatePresence initial={false}>
          {shown.map((todo) => {
            const Icon = ICONS[todo.kind];
            return (
              <motion.li
                key={todo.key}
                layout={!still}
                exit={still ? undefined : { opacity: 0, x: 24 }}
                transition={{ type: "spring", stiffness: 420, damping: 36 }}
              >
                <button
                  type="button"
                  className={s.todo}
                  data-level={todo.level}
                  onClick={() => onGo(todo)}
                >
                  <Icon size={20} />
                  <span>
                    <b>{todo.title}</b>
                    <small>{todo.detail}</small>
                  </span>
                  {(todo.fixes || "add" in todo.to) && <em>{todo.fixes ? "Resolver" : "Adicionar"}</em>}
                </button>
                {todo.level !== "alert" && (
                  <button
                    type="button"
                    className={s.hide}
                    aria-label={`Já vi: ${todo.title}`}
                    title="Já vi, tirar da lista"
                    onClick={() => hide(todo.key)}
                  >
                    <X size={16} />
                  </button>
                )}
              </motion.li>
            );
          })}
        </AnimatePresence>
      </ul>
      {left.length > 4 && (
        <button type="button" className={s.more} onClick={() => setAll(!all)}>
          {all ? "Ver menos" : `Ver mais ${left.length - 4}`}
        </button>
      )}
    </section>
  );
}

export function Journey({
  id,
  accounts,
  lines,
  todos,
  today,
  filter,
  onFilter,
  onOpen,
  onRooms,
  onAccounts,
  onChange,
}: {
  id: string;
  accounts: LogisticsAccounts;
  lines: Line[];
  todos: Todo[];
  today: string;
  filter: Kind | "all";
  onFilter: (kind: Kind | "all") => void;
  onOpen: (opened: Opened) => void;
  onRooms: () => void;
  onAccounts: () => void;
  onChange: () => Promise<unknown>;
}) {
  const list = useRef<HTMLDivElement>(null);
  const { startDate: start, endDate: end } = accounts.pilgrimage;
  const [popped, setPopped] = useState<Popped | null>(null);
  const [busy, setBusy] = useState(false);
  const api = useMemo(() => logisticsApi(id), [id]);
  const units = useMemo(() => unitsOf(lines, accounts.roomMix), [lines, accounts.roomMix]);
  const { days, bands } = useMemo(() => calendar(accounts, lines), [accounts, lines]);
  const close = () => setPopped(null);
  const stages = stagesOf(lines, { start, end });
  const belongs = (line: Line) =>
    filter === "all" ||
    line.kind === filter ||
    (filter === "transport" && line.kind === "flight");
  const shown = stages
    .map((stage) => ({ ...stage, lines: stage.lines.filter(belongs) }))
    .filter((stage) => stage.lines.length || (stage.gap && (filter === "all" || filter === "hotel")));
  const pills = (["hotel", "restaurant", "transport", "museum", "other"] as const)
    .map((kind) => ({
      kind,
      count: lines.filter(
        (line) => line.kind === kind || (kind === "transport" && line.kind === "flight"),
      ).length,
    }))
    .filter(({ count, kind }) => count || kind === filter);
  const towns = accounts.stays.map((stay) => stay.city);
  const loose = accounts.quotes.filter(
    (quote) => !towns.some((town) => quotesFor([quote], town).length),
  );
  const add = (start: Start) => setPopped({ name: "add", start });
  /** A hotel starts on the first night that has none. */
  const pick = (chosen: Start, fromMenu = false) => {
    const gap = stages.find((stage) => stage.gap);
    const free = chosen.kind === "hotel" && !chosen.from;
    setPopped({
      name: "add",
      fromMenu,
      start: free
        ? { ...chosen, from: gap?.from ?? start ?? today, to: gap?.to ?? undefined }
        : chosen,
    });
  };
  const open = (key: string) => {
    close();
    onOpen({ line: key });
  };
  const added = (message: string, key: string) => {
    close();
    void onChange();
    toast(message, { action: { label: "Ver", onClick: () => open(key) } });
  };
  const solved = (fix: Fix) => {
    close();
    void onChange();
    toast("Resolvido", {
      duration: 8000,
      action: {
        label: "Anular",
        onClick: () =>
          void write(api, fix, true)
            .then(() => toast("Ficou como estava"))
            .catch(() => toast.error("Não foi possível anular."))
            .finally(() => void onChange()),
      },
    });
  };
  const go = (todo: Todo) => {
    if (todo.fixes) setPopped({ name: "fix", todo });
    else if ("add" in todo.to) add({});
    else if ("line" in todo.to) onOpen({ line: todo.to.line });
    else if ("area" in todo.to) onRooms();
    else if ("gap" in todo.to) {
      const { gap } = todo.to;
      const stage = stages.find((item) => item.gap && item.from === gap);
      add({ kind: "hotel", from: gap, to: stage?.to || undefined });
    } else {
      onFilter(todo.to.filter);
      list.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };
  let row = 0;
  return (
    <>
      <Widgets
        accounts={accounts}
        lines={lines}
        units={units}
        deadlines={deadlinesOf(accounts, lines, today)}
        onAccounts={onAccounts}
        onPrices={() => setPopped({ name: "prices" })}
        onGo={(to) => ("line" in to ? onOpen({ line: to.line }) : onRooms())}
      />
      <Todos id={id} todos={todos} empty={!lines.length} onGo={go} />
      {lines.length > 0 && days.length > 0 && (
        <Days
          days={days}
          bands={bands}
          today={today}
          onOpen={(key) => onOpen({ line: key })}
          onAdd={(from) => add({ from })}
          onHotel={(from, to) => add({ kind: "hotel", from, to })}
        />
      )}

      <div className={`${t.bar} ${s.bar}`} ref={list}>
        <div className={t.pills} role="group" aria-label="Mostrar">
          <button type="button" aria-pressed={filter === "all"} onClick={() => onFilter("all")}>
            Tudo
          </button>
          {pills.map(({ kind, count }) => (
            <button
              key={kind}
              type="button"
              aria-pressed={filter === kind}
              onClick={() => onFilter(kind)}
            >
              {KINDS[kind].many} <span>{count}</span>
            </button>
          ))}
        </div>
        <button type="button" className={s.add} onClick={() => add({})}>
          <Plus size={18} />
          Adicionar
        </button>
      </div>

      {!lines.length && (
        <div className={t.empty}>
          <p>Ainda não há hotéis nem serviços. Comece pelo primeiro hotel.</p>
          <button type="button" onClick={() => pick({ kind: "hotel" })}>
            Adicionar hotel
          </button>
        </div>
      )}
      {shown.map((stage: Stage) => (
        <section key={stage.key} className={s.stage}>
          <h3>
            {stage.title}
            {stage.from && (
              <span>
                {range(stage.from, stage.to)}
                {stage.nights > 0 && ` · ${nightsLabel(stage.nights)}`}
              </span>
            )}
          </h3>
          {stage.gap && (
            <button
              type="button"
              className={s.gap}
              onClick={() => add({ kind: "hotel", from: stage.from!, to: stage.to! })}
            >
              <Plus size={18} />
              Escolher hotel para {stage.nights === 1 ? "esta noite" : "estas noites"}
            </button>
          )}
          <ul>
            {stage.lines.map((line) => (
              <Row
                key={line.key}
                line={line}
                source={lineSource(line, units)}
                i={Math.min(row++, 14)}
                onOpen={() => onOpen({ line: line.key })}
              />
            ))}
          </ul>
        </section>
      ))}
      {loose.length > 0 && (filter === "all" || filter === "hotel") && (
        <section className={s.stage}>
          <h3>Outras propostas de hotel</h3>
          <ul>
            {loose.map((quote) => (
              <li key={quote.id}>
                <button
                  type="button"
                  className={s.loose}
                  onClick={() => onOpen({ quote: quote.id })}
                >
                  <span>
                    <b>{quote.hotel || "Sem nome"}</b>
                    <small>{quote.city || "Sem cidade"}</small>
                  </span>
                  {euros(quote.sharedPricePerPerson)}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <Pop
        open={!!popped}
        busy={busy}
        label={popped?.name === "prices" ? "Preços da viagem" : popped?.name === "fix" ? popped.todo.title : "Adicionar"}
        step={popped?.name === "add" ? `add:${popped.start.kind || ""}:${popped.start.preset || ""}` : (popped?.name ?? "")}
        onBack={
          popped?.name === "add" && popped.fromMenu
            ? () => add({ from: popped.start.kind === "hotel" ? undefined : popped.start.from })
            : undefined
        }
        onClose={close}
      >
        {popped?.name === "prices" && (
          <Prices accounts={accounts} units={units} api={api} onBusy={setBusy} onChange={onChange} onOpen={open} />
        )}
        {popped?.name === "fix" && (
          <Settlement
            todo={popped.todo}
            total={accounts.expenses.total}
            api={api}
            onBusy={setBusy}
            onCancel={close}
            onOpen={() => ("line" in popped.todo.to ? open(popped.todo.to.line) : close())}
            onDone={solved}
          />
        )}
        {popped?.name === "add" &&
          (!popped.start.kind ? (
            <Choose
              accounts={accounts}
              from={popped.start.from}
              onPick={(chosen) => pick({ from: popped.start.from, ...chosen }, true)}
            />
          ) : popped.start.kind === "hotel" ? (
            <QuickStay
              accounts={accounts}
              api={api}
              from={popped.start.from || today}
              to={popped.start.to}
              onBusy={setBusy}
              onCancel={close}
              onDone={added}
            />
          ) : (
            <QuickCost
              accounts={accounts}
              api={api}
              kind={popped.start.kind}
              preset={popped.start.preset}
              from={popped.start.from}
              days={days}
              onBusy={setBusy}
              onCancel={close}
              onDone={added}
              onPart={() => void onChange()}
            />
          ))}
      </Pop>
    </>
  );
}
