"use client";
import { useState, type FormEvent } from "react";
import { Plus, Trash2 } from "lucide-react";
import {
  BOARD_OPTIONS,
  costTotalOf,
  proformaOf,
  stayCostOf,
  type CostRow,
  type HotelStayRow,
  type LogisticsAccounts,
  type PriceSource,
  type QuoteRow,
} from "../../../lib/logistics-accounts";
import { daysUntil, splitInstallments } from "../../../lib/logistics/hotel-rules";
import { price } from "../dashboard/format";
import { Actions, Amount, readAmount, useSend, written } from "../trip/PaymentForms";
import { readFigure } from "../trip/site/fields";
import p from "../trip/panel.module.css";
import type { LogisticsApi } from "./api";
import { Num, Pair, Picks, Problem, Remove, Switch, When, Words } from "./fields";
import { quoteTotal, range, type Kind, type Line } from "./model";
import { INCLUDES, later, sourceOf } from "./widgets";
import s from "./logistics.module.css";

export type FormProps = {
  api: LogisticsApi;
  onBusy: (busy: boolean) => void;
  onCancel: () => void;
  onDone: (message: string, open?: string) => void;
};
export const boards = (now: string) =>
  [...new Set([...BOARD_OPTIONS, ...(now ? [now] : [])])].map((value) => ({ value, label: value }));

export const emptyStay = (from: string, to?: string): HotelStayRow => ({
  id: "",
  hotel: "",
  city: "",
  checkIn: from,
  checkOut: to || later(from, 1),
  board: "Meia pensão",
  status: "idea",
  sharedPricePerNight: 0,
  singleSupplementPerNight: 0,
  paxShared: null,
  paxSingle: null,
  cityTaxPerPersonNight: 0,
  freePerN: 0,
  paidAmount: 0,
  dueDate: null,
  notes: null,
  agreement: null,
  lines: [],
  installments: [],
  contactName: null,
  contactEmail: null,
  contactPhone: null,
  optionUntil: null,
  roomingListDue: null,
});
export const stayColumns = (stay: HotelStayRow) => ({
  hotel: stay.hotel.trim(),
  city: stay.city.trim(),
  check_in: stay.checkIn,
  check_out: stay.checkOut,
  board: stay.board,
  shared_price_per_night: stay.sharedPricePerNight,
  single_supplement_per_night: stay.singleSupplementPerNight,
  pax_shared: stay.paxShared,
  pax_single: stay.paxSingle,
  city_tax_per_person_night: stay.cityTaxPerPersonNight,
  free_per_n: stay.freePerN,
  due_date: stay.dueDate,
  notes: stay.notes?.trim() || null,
  contact_name: stay.contactName?.trim() || null,
  contact_email: stay.contactEmail?.trim() || null,
  contact_phone: stay.contactPhone?.trim() || null,
  option_until: stay.optionUntil,
  rooming_list_due: stay.roomingListDue,
});
/** Only what was changed goes to the server. */
const changed = <T extends Record<string, unknown>>(before: T, after: T) =>
  Object.fromEntries(Object.entries(after).filter(([key, value]) => before[key] !== value));

/** Only once the database can keep them. */
const priceColumns = (row: HotelStayRow | CostRow, on: boolean) =>
  on ? { price_source: row.priceSource ?? null, includes: row.includes ?? [] } : {};
export const SOURCE_PICKS: { value: PriceSource; label: string }[] = [
  { value: "estimate", label: "Estimativa nossa" },
  { value: "supplier", label: "Dado pelo fornecedor" },
];

/** Who gave the price, and what it already brings. */
function Origin({
  row,
  kind,
  total,
  onChange,
}: {
  row: HotelStayRow | CostRow;
  kind: Kind;
  total: number;
  onChange: (values: { priceSource?: PriceSource; includes?: string[] }) => void;
}) {
  const has = row.includes ?? [];
  const source = sourceOf(row, total);
  return (
    <>
      {(source === "estimate" || source === "supplier") && (
        <Picks label="Este preço é" value={source} options={SOURCE_PICKS} onChange={(priceSource) => onChange({ priceSource })} />
      )}
      {INCLUDES[kind].length > 0 && (
        <div className={s.picks} role="group" aria-label="O preço já inclui">
          <span>O preço já inclui</span>
          <div>
            {INCLUDES[kind].map(({ key, label }) => (
              <button
                key={key}
                type="button"
                aria-pressed={has.includes(key)}
                onClick={() => onChange({ includes: has.includes(key) ? has.filter((item) => item !== key) : [...has, key] })}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      )}
    </>
  );
}

export function StayForm({
  stay: saved,
  from,
  to,
  accounts,
  api,
  onBusy,
  onCancel,
  onDone,
}: FormProps & {
  stay?: HotelStayRow;
  from?: string;
  to?: string;
  accounts: LogisticsAccounts;
}) {
  const [first] = useState(() => saved ?? emptyStay(from!, to));
  const [stay, setStay] = useState(first);
  const { busy, error, setError, send } = useSend(onBusy);
  const set = (values: Partial<HotelStayRow>) => setStay((now) => ({ ...now, ...values }));
  const { shared, single } = accounts.roomMix;
  const follows = stay.paxShared === null && stay.paxSingle === null;
  const cost = stayCostOf(stay, accounts.roomMix);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!stay.hotel.trim() && !stay.city.trim())
      return setError("Escreva o nome do hotel ou a cidade.");
    if (!stay.checkIn || !stay.checkOut || stay.checkOut <= stay.checkIn)
      return setError("A saída tem de ser depois da entrada.");
    const columns = { ...stayColumns(stay), ...priceColumns(stay, accounts.pricing) };
    if (!saved) {
      let id = "";
      void send(
        async () => {
          id = (await api.stays.create({ ...columns, status: "idea" })).id;
        },
        () => onDone("Hotel adicionado", id),
      );
      return;
    }
    const values = changed({ ...stayColumns(first), ...priceColumns(first, accounts.pricing) }, columns);
    if (!Object.keys(values).length) return onCancel();
    void send(() => api.stays.change(saved.id, values), () => onDone("Guardado", saved.id));
  };
  return (
    <form className={`${p.form} ${s.form}`} onSubmit={submit}>
      <h2>{saved ? "Editar hotel" : "Novo hotel"}</h2>
      <fieldset disabled={busy}>
        <Words label="Hotel" value={stay.hotel} onChange={(hotel) => set({ hotel })} example="Nome do hotel" />
        <Words label="Cidade" value={stay.city} onChange={(city) => set({ city })} />
        <Pair>
          <When
            label="Entrada"
            value={stay.checkIn}
            required
            onChange={(checkIn) =>
              set(
                checkIn && checkIn >= stay.checkOut
                  ? { checkIn, checkOut: later(checkIn, Math.max(1, daysUntil(stay.checkOut, stay.checkIn) || 1)) }
                  : { checkIn },
              )
            }
          />
          <When label="Saída" value={stay.checkOut} min={stay.checkIn} required onChange={(checkOut) => set({ checkOut })} />
        </Pair>
        <Picks label="Regime" value={stay.board} options={boards(stay.board)} onChange={(board) => set({ board })} />

        <h3>Preço</h3>
        <Pair>
          <Num
            label="Pessoa por noite"
            unit="€"
            value={stay.sharedPricePerNight}
            onChange={(value) => set({ sharedPricePerNight: value ?? 0 })}
          />
          <Num
            label="Mais, se individual"
            unit="€"
            value={stay.singleSupplementPerNight}
            onChange={(value) => set({ singleSupplementPerNight: value ?? 0 })}
          />
        </Pair>
        <Pair>
          <Num
            label="Taxa turística"
            unit="€"
            hint="Por pessoa e noite"
            value={stay.cityTaxPerPersonNight}
            onChange={(value) =>
              // Added on top or already inside the price, never both.
              set({
                cityTaxPerPersonNight: value ?? 0,
                ...(value && stay.includes?.includes("tax") ? { includes: stay.includes.filter((item) => item !== "tax") } : {}),
              })
            }
          />
          <Num
            label="Uma grátis por cada"
            unit="pessoas"
            whole
            example="Nenhuma"
            value={stay.freePerN}
            onChange={(value) => set({ freePerN: value ?? 0 })}
          />
        </Pair>
        {accounts.pricing && (
          <Origin
            row={stay}
            kind="hotel"
            total={cost.total}
            onChange={(values) =>
              set(
                values.includes?.includes("tax") && !stay.includes?.includes("tax")
                  ? { ...values, cityTaxPerPersonNight: 0 }
                  : values,
              )
            }
          />
        )}
        <Switch
          label="Contar as pessoas inscritas"
          note={`Hoje são ${shared} em quarto partilhado e ${single} em individual`}
          checked={follows}
          onChange={(on) => set(on ? { paxShared: null, paxSingle: null } : { paxShared: shared, paxSingle: single })}
        />
        {!follows && (
          <Pair>
            <Num label="Em partilhado" whole value={stay.paxShared} onChange={(value) => set({ paxShared: value ?? 0 })} />
            <Num label="Em individual" whole value={stay.paxSingle} onChange={(value) => set({ paxSingle: value ?? 0 })} />
          </Pair>
        )}
        <p className={s.live}>
          <span>{proformaOf(stay) ? "Total da proforma" : "Total"}</span>
          <b>{price(cost.total)}</b>
        </p>

        <h3>Contacto</h3>
        <Words label="Nome" value={stay.contactName || ""} onChange={(contactName) => set({ contactName })} />
        <Words label="Email" type="email" value={stay.contactEmail || ""} onChange={(contactEmail) => set({ contactEmail })} />
        <Words
          label="Telefone"
          type="tel"
          value={stay.contactPhone || ""}
          onChange={(contactPhone) => set({ contactPhone })}
          hint="Com o indicativo do país, para o WhatsApp"
        />

        <h3>Prazos</h3>
        <Pair>
          <When label="Opção guardada até" value={stay.optionUntil || ""} onChange={(v) => set({ optionUntil: v || null })} />
          <When label="Enviar lista de quartos" value={stay.roomingListDue || ""} onChange={(v) => set({ roomingListDue: v || null })} />
        </Pair>
        {!stay.installments.length && (
          <When label="Pagar tudo até" value={stay.dueDate || ""} onChange={(v) => set({ dueDate: v || null })} />
        )}
        <Words label="Notas" rows={3} value={stay.notes || ""} onChange={(notes) => set({ notes })} example="Só a equipa vê" />
      </fieldset>
      <Problem>{error}</Problem>
      <Actions busy={busy} onCancel={onCancel}>
        {saved ? "Guardar" : "Adicionar"}
      </Actions>
    </form>
  );
}

const WORDS: Record<CostRow["kind"], { one: string; place: string; example: string; who: string; unit: string }> = {
  restaurant: { one: "refeição", place: "Onde", example: "Assis", who: "Restaurante", unit: "Preço por pessoa" },
  transport: { one: "transporte", place: "Trajeto", example: "Autocarro (53 lugares)", who: "Empresa", unit: "Preço de cada um" },
  museum: { one: "visita", place: "Visita ou entrada", example: "Museus do Vaticano", who: "Entidade", unit: "Preço por pessoa" },
  other: { one: "custo", place: "O que é", example: "Guia local", who: "Fornecedor", unit: "Preço" },
  flight: { one: "voo", place: "Trajeto", example: "Lisboa → Roma", who: "Companhia", unit: "" },
};
const costColumns = (cost: CostRow) => ({
  supplier: cost.supplier.trim(),
  location: cost.location.trim(),
  cost_date: cost.date,
  unit_price: cost.unitPrice,
  pax: cost.pax,
  discount: cost.discount,
  due_date: cost.dueDate,
  notes: cost.notes?.trim() || null,
});

export function CostForm({
  cost: saved,
  kind,
  from,
  accounts,
  api,
  onBusy,
  onCancel,
  onDone,
}: FormProps & {
  cost?: CostRow;
  kind: CostRow["kind"];
  from?: string;
  accounts: LogisticsAccounts;
}) {
  const say = WORDS[kind];
  const [first] = useState<CostRow>(
    () =>
      saved ?? {
        id: "",
        kind,
        supplier: "",
        location: "",
        // A bus usually serves the whole trip, so it starts with no date.
        date: kind === "transport" || kind === "other" ? null : from || null,
        unitPrice: 0,
        pax: kind === "transport" || kind === "other" ? 1 : null,
        discount: 0,
        status: "idea",
        paidAmount: 0,
        dueDate: null,
        notes: null,
      },
  );
  const [cost, setCost] = useState(first);
  const { busy, error, setError, send } = useSend(onBusy);
  const set = (values: Partial<CostRow>) => setCost((now) => ({ ...now, ...values }));
  const { beds } = accounts.revenue;
  const flight = kind === "flight";
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!cost.location.trim() && !cost.supplier.trim())
      return setError(`Escreva pelo menos «${say.place}».`);
    const columns = { ...costColumns(cost), ...priceColumns(cost, accounts.pricing) };
    if (!saved) {
      let id = "";
      void send(
        async () => {
          id = (await api.costs.create({ ...columns, kind, status: "idea" })).id;
        },
        () => onDone("Adicionado", id),
      );
      return;
    }
    const values = changed({ ...costColumns(first), ...priceColumns(first, accounts.pricing) }, columns);
    if (!Object.keys(values).length) return onCancel();
    void send(() => api.costs.change(saved.id, values), () => onDone("Guardado", saved.id));
  };
  return (
    <form className={`${p.form} ${s.form}`} onSubmit={submit}>
      <h2>
        {saved ? "Editar" : kind === "restaurant" || kind === "museum" ? "Nova" : "Novo"} {say.one}
      </h2>
      {flight && <p>Cada peregrino paga o seu bilhete, por isso o voo não entra nas contas.</p>}
      <fieldset disabled={busy}>
        <Words
          label={say.place}
          value={cost.location}
          onChange={(location) => set({ location })}
          example={say.example}
          hint={kind === "transport" ? "Com o número de lugares, avisamos se o grupo não couber" : undefined}
        />
        <Words label={say.who} value={cost.supplier} onChange={(supplier) => set({ supplier })} example={flight ? "" : "Por escolher"} />
        <When label="Dia" value={cost.date || ""} onChange={(date) => set({ date: date || null })} />
        {!flight && (
          <>
            <Pair>
              <Num label={say.unit} unit="€" value={cost.unitPrice} onChange={(value) => set({ unitPrice: value ?? 0 })} />
              <Num label="Desconto no total" unit="€" value={cost.discount} onChange={(value) => set({ discount: value ?? 0 })} />
            </Pair>
            {kind !== "transport" && (
              <Switch
                label="Um por cada pessoa"
                note={`Acompanha o grupo, hoje com ${beds}`}
                checked={cost.pax === null}
                onChange={(on) => set({ pax: on ? null : kind === "other" ? 1 : beds })}
              />
            )}
            {(kind === "transport" || cost.pax !== null) && (
              <Num
                label="Quantos"
                whole
                value={cost.pax ?? beds}
                onChange={(value) => set({ pax: value ?? 0 })}
                hint={kind === "transport" ? "Autocarros, carros ou barcos" : undefined}
              />
            )}
            <p className={s.live}>
              <span>{proformaOf(cost) ? "Total da proforma" : "Total"}</span>
              <b>{price(costTotalOf(cost, beds))}</b>
            </p>
            {accounts.pricing && <Origin row={cost} kind={kind} total={costTotalOf(cost, beds)} onChange={set} />}
            <When label="Pagar até" value={cost.dueDate || ""} onChange={(v) => set({ dueDate: v || null })} />
          </>
        )}
        <Words label="Notas" rows={3} value={cost.notes || ""} onChange={(notes) => set({ notes })} example="Só a equipa vê" />
      </fieldset>
      <Problem>{error}</Problem>
      <Actions busy={busy} onCancel={onCancel}>
        {saved ? "Guardar" : "Adicionar"}
      </Actions>
    </form>
  );
}

/** Writes down what was paid. With an agreement the bank says it instead. */
export function PayForm({ line, api, onBusy, onCancel, onDone }: FormProps & { line: Line }) {
  const { busy, error, setError, send } = useSend(onBusy);
  const [fix, setFix] = useState(false);
  const [amount, setAmount] = useState("");
  const value = fix ? readFigure(amount) : readAmount(amount);
  const { next } = line.plan;
  // With payments tied to the bank, only the rest is written by hand.
  const byHand = line.agreement ? (line.agreement.outside ?? 0) : line.paid;
  const save = (paid: number) => {
    if (line.agreement) return api.bank.outside(line.agreement.id, paid);
    if (line.cost) return api.costs.change(line.cost.id, { paid_amount: paid });
    const [first, ...rest] = line.stays;
    // Nights in a row share one payment, kept on the first of them.
    return Promise.all([
      api.stays.change(first.id, { paid_amount: paid }),
      ...rest.filter((stay) => stay.paidAmount).map((stay) => api.stays.change(stay.id, { paid_amount: 0 })),
    ]);
  };
  const total = value === null ? null : Math.round((fix ? value : byHand + value) * 100) / 100;
  return (
    <form
      className={p.form}
      onSubmit={(e) => {
        e.preventDefault();
        if (total === null) return setError("Escreva o valor pago.");
        void send(
          () => save(total),
          () => onDone(fix ? "Valor corrigido" : `${price(value!)} registados`),
        );
      }}
    >
      <h2>{fix ? "Corrigir o que foi escrito à mão" : "Pago de outra forma"}</h2>
      <p>{line.name}</p>
      <Amount value={amount} onChange={setAmount} disabled={busy} />
      {!fix && (
        <div className={p.quick}>
          {next && next.left < line.left && (
            <button
              type="button"
              disabled={busy}
              aria-pressed={value === next.left}
              onClick={() => setAmount(written(next.left))}
            >
              {next.label || "Prestação"} <b>{price(next.left)}</b>
            </button>
          )}
          {line.left > 0 && (
            <button
              type="button"
              disabled={busy}
              aria-pressed={value === line.left}
              onClick={() => setAmount(written(line.left))}
            >
              Tudo <b>{price(line.left)}</b>
            </button>
          )}
        </div>
      )}
      {total !== null && line.paid - byHand + total > line.total + 0.01 && (
        <p className={p.hint}>Fica acima do total, que é {price(line.total)}.</p>
      )}
      <p className={p.hint}>
        {byHand > 0 && `Já estavam escritos à mão ${price(byHand)}. `}
        Só para o que não saiu desta conta do banco, como dinheiro ou outro cartão.
      </p>
      {byHand > 0 && (
        <button
          type="button"
          className={s.quiet}
          disabled={busy}
          onClick={() => {
            setFix(!fix);
            setAmount(fix ? "" : written(byHand));
          }}
        >
          {fix ? "Afinal é um pagamento novo" : "Corrigir o que foi escrito à mão"}
        </button>
      )}
      <Problem>{error}</Problem>
      <Actions busy={busy} disabled={value === null} onCancel={onCancel}>
        {value === null ? "Registar" : fix ? `Ficar com ${price(value)}` : `Registar ${price(value)}`}
      </Actions>
    </form>
  );
}

type Part = { key: string; id?: string; label: string; dueDate: string; amount: number | null };
const NAMES = ["1.º sinal", "2.º sinal", "Saldo"];

export function PlanForm({
  line,
  start,
  today,
  api,
  onBusy,
  onCancel,
  onDone,
}: FormProps & { line: Line; start: string | null; today: string }) {
  const { busy, error, setError, send } = useSend(onBusy);
  const saved = line.stays.flatMap((stay) =>
    stay.installments.map((item) => ({ ...item, stay: stay.id })),
  );
  const [parts, setParts] = useState<Part[]>(() =>
    saved.length
      ? [...saved]
          .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
          .map(({ id, label, dueDate, amount }) => ({ key: id, id, label, dueDate, amount }))
      : [],
  );
  const set = (key: string, values: Partial<Part>) =>
    setParts((now) => now.map((part) => (part.key === key ? { ...part, ...values } : part)));
  /** Spreads the dates from now until a week before the trip. */
  const split = (shares: number[]) => {
    const last = start && later(start, -7) > today ? later(start, -7) : later(today, 14);
    const first = shares.length === 1 ? last : later(today, 14) < last ? later(today, 14) : last;
    const gap = daysUntil(last, first);
    setParts(
      splitInstallments(line.total, shares).map((amount, i) => ({
        key: crypto.randomUUID(),
        label: shares.length === 3 ? NAMES[i] : shares.length === 1 ? "Pagamento" : i ? "Saldo" : "Sinal",
        dueDate: later(first, shares.length > 1 ? Math.round((gap * i) / (shares.length - 1)) : 0),
        amount,
      })),
    );
  };
  const sum = Math.round(parts.reduce((total, part) => total + (part.amount || 0), 0) * 100) / 100;
  const rest = Math.round((line.total - sum) * 100) / 100;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (parts.some((part) => !part.amount || !part.dueDate))
      return setError("Cada pagamento precisa de valor e de data.");
    const stayOf = new Map(saved.map((item) => [item.id, item.stay]));
    void send(
      async () => {
        // New ones first: if something fails midway, nothing written is lost.
        const fresh = parts.filter((part) => !part.id);
        if (fresh.length) {
          await api.plan.add(
            line.stays[0].id,
            fresh.map(({ label, dueDate, amount }) => ({ label: label.trim(), dueDate, amount: amount! })),
          );
          // A second try after a failure must not write them twice.
          setParts((now) => now.filter((part) => part.id));
        }
        for (const part of parts) {
          const before = saved.find((item) => item.id === part.id);
          if (!before) continue;
          const values = changed(
            { label: before.label, dueDate: before.dueDate, amount: before.amount as number | null },
            { label: part.label.trim(), dueDate: part.dueDate, amount: part.amount },
          );
          if (Object.keys(values).length) await api.plan.change(stayOf.get(before.id)!, before.id, values);
        }
        for (const item of saved)
          if (!parts.some((part) => part.id === item.id)) await api.plan.remove(item.stay, item.id);
      },
      () => onDone("Plano guardado"),
    );
  };
  return (
    <form className={`${p.form} ${s.form}`} onSubmit={submit}>
      <h2>Plano de pagamentos</h2>
      <p>
        {line.name}, {price(line.total)}
      </p>
      <div className={s.splits}>
        <button type="button" disabled={busy} onClick={() => split([30, 50, 20])}>30, 50 e 20 %</button>
        <button type="button" disabled={busy} onClick={() => split([50, 50])}>Metade e metade</button>
        <button type="button" disabled={busy} onClick={() => split([100])}>Tudo de uma vez</button>
      </div>
      <fieldset disabled={busy}>
        {parts.map((part, i) => (
          <div key={part.key} className={s.piece}>
            <div>
              <input
                aria-label={`Nome do ${i + 1}.º pagamento`}
                value={part.label}
                placeholder="Sinal, saldo…"
                onChange={(e) => set(part.key, { label: e.target.value })}
              />
              <button
                type="button"
                aria-label={`Tirar ${part.label || `o ${i + 1}.º pagamento`}`}
                onClick={() => setParts((now) => now.filter((item) => item.key !== part.key))}
              >
                <Trash2 size={17} />
              </button>
            </div>
            <Pair>
              <Num label="Valor" unit="€" value={part.amount} onChange={(amount) => set(part.key, { amount })} />
              <When label="Pagar até" value={part.dueDate} onChange={(dueDate) => set(part.key, { dueDate })} />
            </Pair>
          </div>
        ))}
        <button
          type="button"
          className={s.plus}
          onClick={() =>
            setParts((now) => [
              ...now,
              { key: crypto.randomUUID(), label: "", dueDate: "", amount: rest > 0 ? rest : null },
            ])
          }
        >
          <Plus size={18} />
          Acrescentar pagamento
        </button>
      </fieldset>
      {parts.length > 0 && Math.abs(rest) >= 0.01 && (
        <p className={s.hint} role="status">
          {rest > 0 ? `Ainda faltam ${price(rest)} para o total.` : `São ${price(-rest)} a mais do que o total.`}
        </p>
      )}
      <Problem>{error}</Problem>
      <Actions busy={busy} disabled={!parts.length && !saved.length} onCancel={onCancel}>
        Guardar plano
      </Actions>
    </form>
  );
}

export function QuoteForm({
  quote: saved,
  city,
  line,
  accounts,
  api,
  onBusy,
  onCancel,
  onDone,
}: FormProps & {
  quote?: QuoteRow;
  city: string;
  /** The nights it is proposed for. */
  line?: Line;
  accounts: LogisticsAccounts;
}) {
  const [quote, setQuote] = useState<QuoteRow>(
    () =>
      saved ?? {
        id: "",
        city: city.split("/")[0].trim(),
        hotel: "",
        board: line?.stays[0]?.board || "Meia pensão",
        sharedPricePerPerson: 0,
        singlePricePerPerson: 0,
        cityTax: 0,
        freePerN: null,
        status: "shortlist",
        notes: null,
      },
  );
  const { busy, error, setError, send } = useSend(onBusy);
  const [choosing, setChoosing] = useState(false);
  const set = (values: Partial<QuoteRow>) => setQuote((now) => ({ ...now, ...values }));
  const columns = () => ({
    city: quote.city.trim(),
    hotel: quote.hotel.trim(),
    board: quote.board,
    shared_price_per_person: quote.sharedPricePerPerson,
    single_price_per_person: quote.singlePricePerPerson,
    city_tax: quote.cityTax,
    free_per_n: quote.freePerN || null,
    notes: quote.notes?.trim() || null,
  });
  const total = line ? quoteTotal(quote, line.stays, accounts.roomMix) : 0;
  const gap = line ? total - line.total : 0;
  const same = line && line.name.trim().toLowerCase() === quote.hotel.trim().toLowerCase();
  const tied = !!line && (line.paid > 0 || !!line.agreement);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!quote.hotel.trim()) return setError("Escreva o nome do hotel.");
    void send(
      () => (saved ? api.quotes.change(saved.id, columns()) : api.quotes.create({ ...columns(), status: quote.status })),
      () => onDone(saved ? "Proposta guardada" : "Proposta adicionada"),
    );
  };
  const choose = () => {
    if (!line) return;
    if (!quote.hotel.trim()) return setError("Escreva o nome do hotel.");
    void send(
      async () => {
        const known = accounts.quotes.find(
          (item) => item.hotel.trim().toLowerCase() === line.name.trim().toLowerCase(),
        );
        const [now] = line.stays;
        // The hotel that leaves stays among the proposals, with its prices.
        if (known) await api.quotes.change(known.id, { status: "shortlist" });
        else if (now.hotel)
          await api.quotes.create({
            city: now.city,
            hotel: now.hotel,
            board: now.board,
            shared_price_per_person: now.sharedPricePerNight,
            single_price_per_person: now.sharedPricePerNight + now.singleSupplementPerNight,
            city_tax: now.cityTaxPerPersonNight,
            free_per_n: now.freePerN || null,
            notes: now.notes,
            status: "shortlist",
          });
        for (const stay of line.stays)
          await api.stays.change(stay.id, {
            hotel: quote.hotel.trim(),
            board: quote.board,
            shared_price_per_night: quote.sharedPricePerPerson,
            single_supplement_per_night: Math.max(0, quote.singlePricePerPerson - quote.sharedPricePerPerson),
            city_tax_per_person_night: quote.cityTax,
            free_per_n: quote.freePerN || 0,
            status: "idea",
            contact_name: null,
            contact_email: null,
            contact_phone: null,
            option_until: null,
            notes: quote.notes?.trim() || null,
          });
        if (saved) await api.quotes.change(saved.id, { ...columns(), status: "chosen" });
        else await api.quotes.create({ ...columns(), status: "chosen" });
      },
      () => onDone("Hotel trocado"),
    );
  };
  if (choosing && line)
    return (
      <form
        className={p.form}
        onSubmit={(e) => {
          e.preventDefault();
          choose();
        }}
      >
        <h2>Ficar no {quote.hotel}?</h2>
        <p>
          Passa a ser o hotel de {range(line.from, line.to)}, por {price(total)}. O {line.name} fica guardado nas propostas.
        </p>
        <Problem>{error}</Problem>
        <Actions busy={busy} onCancel={() => setChoosing(false)}>Trocar de hotel</Actions>
      </form>
    );
  return (
    <form className={`${p.form} ${s.form}`} onSubmit={submit}>
      <h2>{saved ? quote.hotel || "Proposta" : "Nova proposta"}</h2>
      {line && !same && quote.sharedPricePerPerson > 0 && (
        <div className={s.compare}>
          <p>
            <b>{price(total)}</b> por {range(line.from, line.to)}.{" "}
            {Math.abs(gap) < 1
              ? "O mesmo que o hotel atual."
              : `${price(Math.abs(Math.round(gap)))} ${gap < 0 ? "mais barato" : "mais caro"} do que o ${line.name}.`}
          </p>
          <button type="button" disabled={busy || tied} onClick={() => setChoosing(true)}>
            Escolher este hotel
          </button>
          {tied && <small>O hotel atual já tem pagamentos ou proforma.</small>}
        </div>
      )}
      <fieldset disabled={busy}>
        <Words label="Hotel" value={quote.hotel} onChange={(hotel) => set({ hotel })} />
        <Words label="Cidade" value={quote.city} onChange={(value) => set({ city: value })} />
        <Picks label="Regime" value={quote.board} options={boards(quote.board)} onChange={(board) => set({ board })} />
        <Pair>
          <Num label="Em partilhado" unit="€" hint="Por pessoa e noite" value={quote.sharedPricePerPerson} onChange={(v) => set({ sharedPricePerPerson: v ?? 0 })} />
          <Num label="Em individual" unit="€" hint="Por pessoa e noite" value={quote.singlePricePerPerson} onChange={(v) => set({ singlePricePerPerson: v ?? 0 })} />
        </Pair>
        <Pair>
          <Num label="Taxa turística" unit="€" value={quote.cityTax} onChange={(v) => set({ cityTax: v ?? 0 })} />
          <Num label="Uma grátis por cada" unit="pessoas" whole example="Nenhuma" value={quote.freePerN} onChange={(v) => set({ freePerN: v })} />
        </Pair>
        <Words label="Notas" rows={3} value={quote.notes || ""} onChange={(notes) => set({ notes })} />
      </fieldset>
      <Problem>{error}</Problem>
      <Actions busy={busy} onCancel={onCancel}>
        {saved ? "Guardar" : "Adicionar"}
      </Actions>
      {saved && (
        <Remove
          label="Apagar proposta"
          busy={busy}
          onRemove={() => void send(() => api.quotes.remove(saved.id), () => onDone("Proposta apagada"))}
        />
      )}
    </form>
  );
}
