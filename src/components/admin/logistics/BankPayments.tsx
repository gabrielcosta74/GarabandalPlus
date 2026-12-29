"use client";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowDown,
  ArrowLeftRight,
  Check,
  CircleCheck,
  CircleHelp,
  CircleX,
  FileText,
  Landmark,
  Link2,
  LoaderCircle,
  Plus,
  Search,
} from "lucide-react";
import { toast } from "sonner";
import useSWR from "swr";
import { adminFetch } from "../../../lib/admin-fetch";
import { proformaOf } from "../../../lib/logistics-accounts";
import {
  matchPayments,
  saidOf,
  type BankOut,
  type LinkedPayment,
  type Match,
  type TripDates,
} from "../../../lib/logistics/bank-match";
import { euros, price } from "../dashboard/format";
import { normalize } from "../pilgrimages/list";
import { Actions, useSend } from "../trip/PaymentForms";
import t from "../trip/trip.module.css";
import { logisticsApi, type LogisticsApi } from "./api";
import { Num, Picks, Problem, Words } from "./fields";
import { ICONS, Mark } from "./Mark";
import { KINDS, day, range, type Line } from "./model";
import { Pop } from "./Pop";
import s from "./logistics.module.css";

type Bank = { ready: boolean; open: BankOut[]; linked: LinkedPayment[]; trips: TripDates[] };
const cents = (value: number) => Math.round(value * 100) / 100;

/** The bank as seen from one trip. Null until it is known, or while it is not active. */
export function useBank(id: string, trip: TripDates, lines: Line[]) {
  const { data, error, mutate } = useSWR<Bank>(`/api/admin/logistics/${id}/bank`, adminFetch, {
    shouldRetryOnError: false,
    revalidateOnFocus: false,
  });
  const { title, start } = trip;
  const matches = useMemo(
    () => (data?.ready ? matchPayments(data.open, lines.filter((line) => !line.outside).map(hintOf), { title, start }, data.trips) : []),
    [data, lines, title, start],
  );
  return { ready: !!data?.ready, failed: !!error && !data, matches, linked: data?.linked ?? [], reload: mutate };
}
export type TripBank = ReturnType<typeof useBank>;

const hintOf = (line: Line) => ({
  key: line.key,
  text: [line.name, line.place, line.cost?.supplier, line.agreement?.supplier, ...line.stays.flatMap((stay) => [stay.hotel, stay.city])]
    .filter(Boolean)
    .join(" "),
  left: line.left,
});
/** A hotel split in two bookings keeps all its payments on the same one. */
const stayOf = (line: Line) => line.stays.find((stay) => stay.agreement) ?? line.stays[0];
const targetOf = (line: Line) => (line.cost ? { costId: line.cost.id } : { stayId: stayOf(line).id });
export const linkedTo = (line: Line, linked: LinkedPayment[]) =>
  linked
    .filter((item) => (line.cost ? item.costId === line.cost.id : line.stays.some((stay) => stay.id === item.stayId)))
    .sort((a, b) => a.date.localeCompare(b.date));
/** What someone typed as paid, which the bank does not know about. */
const typedOn = (line: Line) => (line.agreement ? 0 : (line.cost ?? stayOf(line)).paidAmount);
const over = (line: Line, amount: number) => !!proformaOf(line) && amount > line.left + 0.01;

/** Stands for a cost the trip does not have yet. */
const NEW = "new";
const startOf = (match: Match) => match.line ?? (match.doubt === "new" ? NEW : null);
type Pair = { match: Match; to: string | null };
/** The pair being looked at, or choosing one of its sides. */
type Popped = ({ name: "pair" | "cost"; /** Came from a "no": there is nothing behind it. */ asked?: boolean } & Pair) | { name: "payment"; pair?: Pair };

/** Payments someone said are not for this trip. Kept in this browser only. */
function useNotOurs(id: string) {
  const key = `logistica-outra-viagem:${id}`;
  const [ids, setIds] = useState<string[]>([]);
  useEffect(() => {
    try {
      const kept: unknown = JSON.parse(localStorage.getItem(key) || "[]");
      setIds(Array.isArray(kept) ? kept.filter((item): item is string => typeof item === "string") : []);
    } catch {
      setIds([]);
    }
  }, [key]);
  const set = (payment: string, away: boolean) =>
    setIds((before) => {
      const next = [...before.filter((item) => item !== payment), ...(away ? [payment] : [])];
      try {
        localStorage.setItem(key, JSON.stringify(next));
      } catch {
        // Without storage it still holds until the page is closed.
      }
      return next;
    });
  return { ids, set };
}

/** Money that left the bank for this trip, and which cost each payment pays. */
export function BankPayments({
  id,
  bank,
  lines,
  onChange,
}: {
  id: string;
  bank: TripBank;
  lines: Line[];
  onChange: () => Promise<unknown>;
}) {
  const still = useReducedMotion();
  const api = useMemo(() => logisticsApi(id), [id]);
  const [popped, setPopped] = useState<Popped | null>(null);
  const [busy, setBusy] = useState(false);
  const [doing, setDoing] = useState(false);
  /** Ready ones that were unticked. */
  const [off, setOff] = useState<string[]>([]);
  const away = useNotOurs(id);
  if (!bank.ready || !bank.matches.length)
    return bank.failed ? (
      <section className={s.stage}>
        <h3>Pagamentos no banco</h3>
        <p className={t.note} role="alert">
          Não foi possível ler o banco.
        </p>
        <button type="button" className={s.more} onClick={() => void bank.reload()}>
          Tentar outra vez
        </button>
      </section>
    ) : null;

  const ours = bank.matches.filter((match) => match.level !== "none" && !away.ids.includes(match.payment.id));
  const ready = ours.flatMap((match) => {
    const line = match.level === "sure" ? lines.find(({ key }) => key === match.line) : undefined;
    return line && !typedOn(line) && !over(line, match.payment.amount) ? [{ match, line }] : [];
  });
  const asks = ours.filter((match) => !ready.some((item) => item.match === match));
  const others = bank.matches.filter((match) => !ours.includes(match));
  const picked = ready.filter(({ match }) => !off.includes(match.payment.id));
  const refresh = () => Promise.all([bank.reload(), onChange()]);
  const all = async () => {
    setDoing(true);
    let done = 0;
    try {
      for (const { match, line } of picked) {
        await api.bank.link({ paymentId: match.payment.id, ...targetOf(line), estimate: line.total });
        done += 1;
      }
      toast(done === 1 ? "1 pagamento ligado" : `${done} pagamentos ligados`);
    } catch (problem) {
      const why = problem instanceof Error ? problem.message : "Tente outra vez.";
      toast(done ? `Só ${done} de ${picked.length} ficaram ligados. ${why}` : why);
    } finally {
      await refresh().catch(() => undefined);
      setDoing(false);
    }
  };
  const look = (match: Match, to = startOf(match)) => setPopped({ name: to ? "pair" : "cost", match, to });
  const back =
    popped?.name === "payment"
      ? popped.pair && (() => setPopped({ name: "pair", ...popped.pair! }))
      : popped?.name === "cost"
        ? popped.asked
          ? undefined
          : () => setPopped(popped.to ? { ...popped, name: "pair" } : { name: "payment" })
        : undefined;
  const sum = picked.reduce((total, { match }) => total + match.payment.amount, 0);
  const notOurs = (match: Match) => {
    setPopped(null);
    away.set(match.payment.id, true);
    toast(`${price(match.payment.amount)} saiu da lista`, {
      action: { label: "Desfazer", onClick: () => away.set(match.payment.id, false) },
    });
  };
  const move = {
    layout: still ? (false as const) : ("position" as const),
    exit: { opacity: 0, x: still ? 0 : 24, transition: { duration: 0.16 } },
    transition: { type: "spring" as const, stiffness: 420, damping: 36 },
  };
  return (
    <>
      <section className={s.stage}>
        <h3>Pagamentos no banco</h3>
        <p className={t.note}>
          {ours.length
            ? "Dinheiro que já saiu da conta e ainda não está nesta viagem."
            : "Tudo o que reconhecemos como desta viagem já está ligado."}
        </p>

        {ready.length > 0 && (
          <div className={s.group} data-tone="good">
            <Head icon={<CircleCheck size={22} />} title="Prontos a ligar" count={ready.length}>
              Sabemos o que pagaram. Só são ligados os que têm visto.
            </Head>
            <ul>
              <AnimatePresence initial={false} mode="popLayout">
                {ready.map(({ match, line }) => {
                  const { payment } = match;
                  const on = !off.includes(payment.id);
                  return (
                    <motion.li key={payment.id} {...move} data-off={!on || undefined}>
                      <label>
                        <input
                          type="checkbox"
                          checked={on}
                          disabled={doing}
                          aria-label={`Ligar ${price(payment.amount)} a ${line.name}`}
                          onChange={() =>
                            setOff(on ? [...off, payment.id] : off.filter((item) => item !== payment.id))
                          }
                        />
                        <span className={s.box} aria-hidden>
                          <Check size={15} strokeWidth={3} />
                        </span>
                        <Tile kind={line.kind} />
                        <span className={s.what}>
                          <b>{line.name}</b>
                          <small>
                            <Landmark size={14} aria-hidden />
                            {saidOf(payment)}
                          </small>
                        </span>
                        <span className={s.money}>
                          <b>{price(payment.amount)}</b>
                          <small>{day(payment.date)}</small>
                        </span>
                      </label>
                      <button
                        type="button"
                        className={s.pill}
                        disabled={doing}
                        aria-label={`Ver ou mudar ${price(payment.amount)}, ${line.name}`}
                        onClick={() => look(match)}
                      >
                        Ver ou mudar
                      </button>
                    </motion.li>
                  );
                })}
              </AnimatePresence>
            </ul>
            <button type="button" className={s.linkAll} disabled={doing || !picked.length} onClick={() => void all()}>
              {doing ? <LoaderCircle size={19} className={s.spin} /> : <Link2 size={19} />}
              {doing
                ? "A ligar…"
                : picked.length
                  ? `Ligar ${picked.length === 1 ? "1 pagamento" : `${picked.length} pagamentos`} · ${price(cents(sum))}`
                  : "Escolha pelo menos um"}
            </button>
          </div>
        )}

        {asks.length > 0 && (
          <div className={s.group} data-tone="ask">
            <Head icon={<CircleHelp size={22} />} title="Precisam da sua resposta" count={asks.length}>
              Não temos a certeza. Nada é ligado sem confirmar.
            </Head>
            <ul>
              <AnimatePresence initial={false} mode="popLayout">
                {asks.map((match) => {
                  const { payment } = match;
                  const line = lines.find(({ key }) => key === match.line);
                  return (
                    <motion.li key={payment.id} {...move}>
                      <Tile kind={line?.kind} />
                      <span className={s.what}>
                        <b>{line ? `Pagou ${line.name}?` : "É um custo novo desta viagem?"}</b>
                        <small>
                          <Landmark size={14} aria-hidden />
                          {saidOf(payment)}
                        </small>
                        <em>{doubtOf(match, line)}</em>
                      </span>
                      <span className={s.money}>
                        <b>{price(payment.amount)}</b>
                        <small>{day(payment.date)}</small>
                      </span>
                      <span className={s.yesNo}>
                        <button
                          type="button"
                          disabled={doing}
                          aria-label={`Sim, ${price(payment.amount)} ${line ? `pagou ${line.name}` : "é um custo novo"}`}
                          onClick={() => look(match)}
                        >
                          Sim
                        </button>
                        <button
                          type="button"
                          disabled={doing}
                          aria-label={`Não, ${price(payment.amount)} é outra coisa`}
                          onClick={() => setPopped({ name: "cost", match, to: null, asked: true })}
                        >
                          Não
                        </button>
                      </span>
                    </motion.li>
                  );
                })}
              </AnimatePresence>
            </ul>
          </div>
        )}
        {others.length > 0 && (
          <button type="button" className={s.more} onClick={() => setPopped({ name: "payment" })}>
            Falta algum? Procurar noutras saídas do banco
          </button>
        )}
      </section>

      <Pop
        open={!!popped}
        label="Pagamentos do banco"
        step={popped ? `${popped.name}${"match" in popped ? `${popped.match.payment.id}${popped.to}` : ""}` : ""}
        busy={busy}
        onBack={back}
        onClose={() => setPopped(null)}
      >
        {popped?.name === "payment" && (
          <>
            <h2 tabIndex={-1}>Qual foi o pagamento?</h2>
            <p>
              {popped.pair && nameOf(lines, popped.pair.to)
                ? `Escolha o que pagou ${nameOf(lines, popped.pair.to)}.`
                : "Saídas do banco que ainda não estão ligadas a nenhuma viagem."}
            </p>
            <Choose
              matches={popped.pair ? bank.matches : others}
              lines={lines}
              line={popped.pair?.to}
              now={popped.pair?.match.payment.id}
              // The other side stays as it was: only the payment changes.
              onPick={(match) => look(match, popped.pair?.to ?? startOf(match))}
            />
          </>
        )}
        {popped?.name === "cost" && (
          <>
            <h2 tabIndex={-1}>{popped.asked ? "Então, o que é que pagou?" : "O que é que pagou?"}</h2>
            <div className={s.said}>
              <Tile kind="bank" />
              <span className={s.what}>
                <b>{price(popped.match.payment.amount)}</b>
                <small>
                  {day(popped.match.payment.date)} · {saidOf(popped.match.payment)}
                </small>
              </span>
            </div>
            <Costs
              match={popped.match}
              lines={lines}
              now={popped.to}
              onPick={(to) => look(popped.match, to)}
              onAway={() => notOurs(popped.match)}
            />
          </>
        )}
        {popped?.name === "pair" && (
          <LinkForm
            match={popped.match}
            to={popped.to!}
            lines={lines}
            api={api}
            onPayment={() => setPopped({ name: "payment", pair: popped })}
            onCost={() => setPopped({ ...popped, name: "cost" })}
            onAway={() => notOurs(popped.match)}
            onBusy={setBusy}
            onCancel={() => setPopped(null)}
            onDone={(message) => {
              setPopped(null);
              toast(message);
              void refresh();
            }}
          />
        )}
      </Pop>
    </>
  );
}

/** What each supplier already got, and whether the bank confirms it. */
export function Paid({
  lines,
  linked,
  onOpen,
}: {
  lines: Line[];
  linked: LinkedPayment[];
  onOpen: (key: string) => void;
}) {
  const paid = lines.filter((line) => line.paid > 0);
  if (!paid.length) return null;
  return (
    <section className={s.stage}>
      <h3>
        Já pago <span>{euros(paid.reduce((total, line) => total + line.paid, 0))}</span>
      </h3>
      <ul>
        {paid.map((line) => {
          const items = linkedTo(line, linked);
          const byHand = cents(line.paid - items.reduce((total, item) => total + item.amount, 0));
          return (
            <li key={line.key}>
              <div className={s.line}>
                <button type="button" className={t.open} onClick={() => onOpen(line.key)}>
                  <span className="sr-only">Abrir {line.name}</span>
                </button>
                <Mark line={line} />
                <div className={s.who}>
                  <h4>{line.name}</h4>
                  <p>{line.place || KINDS[line.kind].one}</p>
                </div>
                <p className={s.state}>
                  <span>
                    {items.length === 1 && `Banco, ${day(items[0].date)}`}
                    {items.length > 1 && `${items.length} no banco, o último a ${day(items[items.length - 1].date)}`}
                    {byHand > 0 && (items.length ? ` e ${price(byHand)} à mão` : "Escrito à mão")}
                  </span>
                </p>
                <p className={s.sum}>
                  <b>{price(line.paid)}</b>
                  <span>{line.left > 0.5 ? `faltam ${euros(line.left)}` : "tudo pago"}</span>
                </p>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

const nameOf = (lines: Line[], key?: string | null) => lines.find((line) => line.key === key)?.name;
/** What it is, by colour and icon. */
function Tile({ kind }: { kind?: Line["kind"] | "bank" | "away" }) {
  const Icon = kind === "bank" ? Landmark : kind === "away" ? CircleX : kind ? ICONS[kind] : Plus;
  return (
    <span className={s.tint} data-kind={kind || "new"} aria-hidden>
      <Icon size={21} />
    </span>
  );
}
const Head = ({ icon, title, count, children }: { icon: ReactNode; title: string; count: number; children: ReactNode }) => (
  <header>
    {icon}
    <span>
      <h4>
        {title} <i>{count}</i>
      </h4>
      <p>{children}</p>
    </span>
  </header>
);
/** Why it is asked instead of ready. */
const doubtOf = (match: Match, line?: Line) =>
  match.reason ||
  (line && over(line, match.payment.amount)
    ? "Passa do que falta na proforma"
    : line && typedOn(line)
      ? `Já tem ${price(typedOn(line))} escritos à mão`
      : null);

/** Payments to choose from, the likeliest for this cost first. */
export function Choose({
  matches,
  lines,
  line,
  now,
  onPick,
}: {
  matches: Match[];
  lines: Line[];
  /** The cost it is for, when there is one already. */
  line?: string | null;
  now?: string;
  onPick: (match: Match) => void;
}) {
  const [search, setSearch] = useState("");
  const [more, setMore] = useState(false);
  const wanted = normalize(search);
  const digits = search.replace(/\D/g, "");
  const found = matches.filter(
    ({ payment }) =>
      !wanted ||
      normalize(`${saidOf(payment)} ${payment.who || ""} ${payment.raw}`).includes(wanted) ||
      (!!digits && price(payment.amount).replace(/\D/g, "").includes(digits)),
  );
  const likely = found.filter((match) => line && (match.line === line || match.also.includes(line)));
  const rest = found.filter((match) => !likely.includes(match));
  const shown = more || wanted ? rest : rest.slice(0, 8);
  const list = (items: Match[]) => (
    <ul className={s.found}>
      {items.map((match) => {
        const other = match.line !== line && nameOf(lines, match.line);
        return (
          <li key={match.payment.id}>
            <button type="button" aria-current={match.payment.id === now || undefined} onClick={() => onPick(match)}>
              <span>
                <b>{saidOf(match.payment)}</b>
                <small>
                  {[day(match.payment.date), other ? `Parece ser ${other}` : match.doubt === "trip" && match.reason]
                    .filter(Boolean)
                    .join(" · ")}
                </small>
              </span>
              <strong>{price(match.payment.amount)}</strong>
              {match.payment.id === now && <Check size={19} aria-label="Escolhido" />}
            </button>
          </li>
        );
      })}
    </ul>
  );
  return (
    <>
      {matches.length > 8 && (
        <label className={s.search}>
          <Search size={18} aria-hidden />
          <input
            type="search"
            value={search}
            placeholder="Procurar por nome ou valor"
            aria-label="Procurar um pagamento"
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
      )}
      {likely.length > 0 && (
        <section className={s.guess}>
          <h3>Mais prováveis</h3>
          {list(likely)}
        </section>
      )}
      {shown.length > 0 && (
        <section className={likely.length ? s.guess : undefined}>
          {likely.length > 0 && <h3>Outros pagamentos</h3>}
          {list(shown)}
        </section>
      )}
      {!found.length && <p className={s.hint}>Não há pagamentos por ligar com esse nome ou valor.</p>}
      {shown.length < rest.length && (
        <button type="button" className={s.more} onClick={() => setMore(true)}>
          Ver mais {rest.length - shown.length}
        </button>
      )}
    </>
  );
}

/** What the trip has to pay, with what is left on each. */
function Costs({
  match,
  lines,
  now,
  onPick,
  onAway,
}: {
  match: Match;
  lines: Line[];
  now: string | null;
  onPick: (key: string) => void;
  onAway: () => void;
}) {
  const costs = lines.filter((line) => !line.outside);
  const likely = [match.line, ...match.also].flatMap((key) => costs.find((line) => line.key === key) ?? []);
  const rest = costs.filter((line) => !likely.includes(line));
  const chosen = (key: string) => key === now && <Check size={19} aria-label="Escolhido" />;
  const list = (items: Line[]) =>
    items.map((line) => (
      <li key={line.key}>
        <button type="button" aria-current={line.key === now || undefined} onClick={() => onPick(line.key)}>
          <Tile kind={line.kind} />
          <span>
            <b>{line.name}</b>
            <small>{aboutOf(line)}</small>
          </span>
          <em>{!line.total ? "Sem preço" : line.left > 0.5 ? `faltam ${euros(line.left)}` : "tudo pago"}</em>
          {chosen(line.key)}
        </button>
      </li>
    ));
  return (
    <>
      {likely.length > 0 && (
        <section className={s.guess}>
          <h3>Mais prováveis</h3>
          <ul className={`${s.found} ${s.costs}`}>{list(likely)}</ul>
        </section>
      )}
      <section className={likely.length ? s.guess : undefined}>
        {likely.length > 0 && <h3>Ou então</h3>}
        <ul className={`${s.found} ${s.costs}`}>
          <li>
            <button type="button" onClick={onAway}>
              <Tile kind="away" />
              <span>
                <b>Não é desta viagem</b>
                <small>Sai desta lista e não conta aqui</small>
              </span>
            </button>
          </li>
          <li>
            <button type="button" aria-current={now === NEW || undefined} onClick={() => onPick(NEW)}>
              <Tile />
              <span>
                <b>Custo novo</b>
                <small>Não está na lista? Junta-se à viagem</small>
              </span>
              {chosen(NEW)}
            </button>
          </li>
        </ul>
      </section>
      {rest.length > 0 && (
        <section className={s.guess}>
          <h3>Outros custos desta viagem</h3>
          <ul className={`${s.found} ${s.costs}`}>{list(rest)}</ul>
        </section>
      )}
    </>
  );
}
const aboutOf = (line: Line) =>
  [line.place && line.place !== line.name ? line.place : KINDS[line.kind].one, range(line.from, line.to)].filter(Boolean).join(" · ");

/** One side of the pair, and the way to change it. */
function Side({
  title,
  tile,
  name,
  about,
  change,
  busy,
  onChange,
  children,
}: {
  title: string;
  tile: ReactNode;
  name: string;
  about: string;
  change: string;
  busy: boolean;
  onChange?: () => void;
  children?: ReactNode;
}) {
  return (
    <div>
      {tile}
      <span className={s.what}>
        <small>{title}</small>
        <b>{name}</b>
        <small>{about}</small>
        {children}
      </span>
      {onChange && (
        <button type="button" disabled={busy} aria-label={change} onClick={onChange}>
          <ArrowLeftRight size={16} aria-hidden />
          Trocar
        </button>
      )}
    </div>
  );
}

/** Opens the receipt kept in the accounting, in another tab. */
function Receipt({ id }: { id: string }) {
  const [failed, setFailed] = useState(false);
  const open = async () => {
    setFailed(false);
    // Opened at once: after waiting, the browser would block it.
    const tab = window.open("", "_blank");
    try {
      const { url } = await adminFetch<{ url: string }>(`/api/admin/contabilidade/documentos/${id}`);
      if (tab) tab.location.href = url;
      else window.location.assign(url);
    } catch {
      tab?.close();
      setFailed(true);
    }
  };
  return (
    <button type="button" className={s.receipt} onClick={() => void open()}>
      <FileText size={16} />
      {failed ? "Não abriu, tentar outra vez" : "Ver comprovativo"}
    </button>
  );
}

/** Says which cost a payment paid. Nothing changes in the bank or in the invoices. */
export function LinkForm({
  match,
  to,
  lines,
  api,
  onPayment,
  onCost,
  onAway,
  className,
  onBusy,
  onCancel,
  onDone,
}: {
  match: Match;
  /** The cost it pays, or a new one. */
  to: string;
  lines: Line[];
  api: LogisticsApi;
  onPayment: () => void;
  /** Left out when opened from a cost: it is always that one. */
  onCost?: () => void;
  onAway?: () => void;
  className?: string;
  onBusy: (busy: boolean) => void;
  onCancel: () => void;
  onDone: (message: string) => void;
}) {
  const { payment } = match;
  const [name, setName] = useState(saidOf(payment).slice(0, 80));
  const [kind, setKind] = useState<"transport" | "restaurant" | "museum" | "other">("other");
  const [repeated, setRepeated] = useState<"yes" | "no" | null>(null);
  const [withProforma, setWithProforma] = useState(false);
  const [proforma, setProforma] = useState<number | null>(null);
  const { busy, error, setError, send } = useSend(onBusy);
  const line = lines.find((item) => item.key === to);
  // The reasons are about the cost we thought of, not about another one chosen here.
  const ours = to === startOf(match);
  const doubt = match.reason && (match.doubt === "trip" || (match.doubt === "amount" && ours)) ? match.reason : null;
  const typed = line ? typedOn(line) : 0;
  // The same amount typed before is, almost always, this very payment.
  const same = repeated ?? (Math.abs(typed - payment.amount) < 0.01 ? "yes" : "no");
  const outside = same === "yes" ? Math.max(0, cents(typed - payment.amount)) : typed;
  const paid = line ? cents(line.paid - typed + (typed ? outside : 0) + payment.amount) : payment.amount;
  const total = line ? (proforma ?? line.total) : payment.amount;
  const blocked = !!line && over(line, payment.amount);
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!line && !name.trim()) return setError("Escreva o nome do custo.");
    if (withProforma && !proforma) return setError("Escreva o total da proforma, ou retire-a.");
    if (proforma && paid > proforma + 0.01) return setError("O que já foi pago passa do total da proforma.");
    void send(
      () =>
        api.bank.link({
          paymentId: payment.id,
          ...(line
            ? { ...targetOf(line), estimate: line.total, outside: typed ? outside : 0, proforma }
            : { name: name.trim(), kind, supplier: payment.who || "" }),
        }),
      () => onDone(`${price(payment.amount)} ligados a ${line?.name || name.trim()}`),
    );
  };
  return (
    <form className={`${s.form} ${className || ""}`} onSubmit={submit}>
      <h2 tabIndex={-1}>Ligar este pagamento?</h2>
      <div className={s.sides}>
        <Side
          title="Saiu do banco"
          tile={<Tile kind="bank" />}
          name={price(payment.amount)}
          about={`${day(payment.date)} · ${saidOf(payment)}`}
          change="Trocar o pagamento"
          busy={busy}
          onChange={onPayment}
        >
          {payment.fileIds?.[0] && <Receipt id={payment.fileIds[0]} />}
        </Side>
        <i aria-hidden>
          <ArrowDown size={18} />
        </i>
        <Side
          title="Para pagar"
          tile={<Tile kind={line?.kind} />}
          name={line?.name || "Custo novo"}
          about={line ? aboutOf(line) : "Vai ser juntado aos custos desta viagem"}
          change="Trocar o custo"
          busy={busy}
          onChange={onCost}
        />
      </div>
      <section className={s.verdict} data-tone={doubt ? "ask" : ours ? "good" : undefined}>
        {doubt ? <CircleHelp size={21} aria-hidden /> : <CircleCheck size={21} aria-hidden />}
        <div>
          <h3>{doubt ? "Não temos a certeza" : !ours ? "Escolhido por si" : line ? "Parece certo" : "Parece desta viagem"}</h3>
          {doubt && <p>{doubt}.</p>}
          {ours && match.why.map((text) => <p key={text}>{text}.</p>)}
          {doubt && onAway && (
            <button type="button" disabled={busy} onClick={onAway}>
              Não é desta viagem
            </button>
          )}
        </div>
      </section>
      <fieldset disabled={busy}>
        {!line && (
          <>
            <Words label="Nome do custo" value={name} onChange={setName} />
            <Picks
              label="Tipo"
              value={kind}
              options={[
                { value: "transport", label: "Transporte" },
                { value: "restaurant", label: "Refeição" },
                { value: "museum", label: "Visita" },
                { value: "other", label: "Outro" },
              ]}
              onChange={setKind}
            />
          </>
        )}
        {typed > 0 && (
          <Picks
            label={`Já estavam escritos à mão ${price(typed)}. É este pagamento?`}
            value={same}
            options={[
              { value: "yes", label: "Sim, é o mesmo" },
              { value: "no", label: "Não, é outro" },
            ]}
            onChange={setRepeated}
          />
        )}
        {line && !line.agreement && line.stays.length < 2 && withProforma && (
          <Num
            label="Total da proforma"
            unit="€"
            value={proforma}
            onChange={setProforma}
            hint="Passa a ser este o custo, em vez da nossa conta."
          />
        )}
      </fieldset>
      {line && (
        <div className={s.after}>
          <p>
            <span>Depois de ligar</span>
            <b>
              {price(paid)} {total > 0 && <small>de {price(total)}</small>}
            </b>
          </p>
          {total > 0 && (
            <div aria-hidden>
              <i style={{ width: `${Math.min(100, (Math.max(0, paid - payment.amount) / total) * 100)}%` }} />
              <i data-new style={{ width: `${Math.min(100, (Math.min(paid, payment.amount) / total) * 100)}%` }} />
            </div>
          )}
          <small>
            {!total ? "Este custo ainda não tem preço" : total - paid > 0.5 ? `Ficam a faltar ${price(cents(total - paid))}` : "Fica tudo pago"}
          </small>
        </div>
      )}
      {blocked ? (
        <Problem>
          Passa do que falta na proforma, {price(line!.left)}. Corrija primeiro o total da proforma.
        </Problem>
      ) : (
        line &&
        total > 0 &&
        paid > total + 0.5 && <p className={s.hint}>Passa do nosso preço em {price(cents(paid - total))}. Veja se o preço está atualizado.</p>
      )}
      {line && !line.agreement && line.stays.length < 2 && (
        <button
          type="button"
          className={s.quiet}
          disabled={busy}
          onClick={() => {
            setWithProforma(!withProforma);
            setProforma(null);
          }}
        >
          {withProforma ? "Ainda não tenho a proforma" : "Já tenho o total da proforma"}
        </button>
      )}
      <Problem>{error}</Problem>
      <Actions busy={busy} disabled={blocked} onCancel={onCancel}>
        {line ? `Ligar ${price(payment.amount)}` : "Juntar e ligar"}
      </Actions>
    </form>
  );
}
