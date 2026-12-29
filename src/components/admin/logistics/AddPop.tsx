"use client";
import { useState, type FormEvent } from "react";
import { Plus } from "lucide-react";
import {
  stayCostOf,
  type CostRow,
  type LogisticsAccounts,
  type PriceSource,
} from "../../../lib/logistics-accounts";
import { price } from "../dashboard/format";
import { Actions, useSend } from "../trip/PaymentForms";
import type { LogisticsApi } from "./api";
import { Num, Pair, Picks, Problem, When, Words } from "./fields";
import { boards, emptyStay, SOURCE_PICKS, stayColumns } from "./lineForms";
import { ICONS } from "./Mark";
import { nightsLabel, quotesFor, weekday, type Kind } from "./model";
import { later, missingOf, PRESETS, type Day, type PresetKey } from "./widgets";
import s from "./logistics.module.css";

export type Start = { kind?: Kind; preset?: PresetKey; from?: string; to?: string };
type Shared = {
  accounts: LogisticsAccounts;
  api: LogisticsApi;
  onBusy: (busy: boolean) => void;
  onCancel: () => void;
  /** Something was written; `key` opens it. */
  onDone: (message: string, key: string) => void;
};

const TILES: { kind: Kind; label: string; note: string }[] = [
  { kind: "hotel", label: "Hotel", note: "Onde o grupo dorme" },
  { kind: "restaurant", label: "Refeição", note: "Um ou vários dias" },
  { kind: "transport", label: "Transporte", note: "Autocarro, barco, táxi" },
  { kind: "museum", label: "Visita", note: "Entradas e bilhetes" },
  { kind: "other", label: "Outro custo", note: "Guia, seguro, material" },
  { kind: "flight", label: "Voo", note: "Fora das contas" },
];

export function Choose({
  accounts,
  from,
  onPick,
}: {
  accounts: LogisticsAccounts;
  from?: string;
  onPick: (start: Start) => void;
}) {
  const missing = missingOf(accounts);
  return (
    <>
      <h2 tabIndex={-1}>{from ? `Adicionar a ${weekday(from)}` : "O que quer adicionar?"}</h2>
      <div className={s.tiles}>
        {TILES.map(({ kind, label, note }, i) => {
          const Icon = ICONS[kind];
          return (
            <button
              key={kind}
              type="button"
              style={{ "--i": i } as React.CSSProperties}
              onClick={() => onPick({ kind })}
            >
              <Icon size={24} />
              <b>{label}</b>
              <small>{note}</small>
            </button>
          );
        })}
      </div>
      {missing.length > 0 && (
        <div className={s.usual}>
          <h3>Costuma ser preciso e ainda não está</h3>
          <div>
            {missing.map(({ key, label, kind }) => (
              <button key={key} type="button" onClick={() => onPick({ kind, preset: key })}>
                <Plus size={16} />
                {label}
              </button>
            ))}
          </div>
        </div>
      )}
    </>
  );
}

export function QuickStay({ from, to, accounts, api, onBusy, onCancel, onDone }: Shared & { from: string; to?: string }) {
  const [stay, setStay] = useState(() => emptyStay(from, to));
  const [source, setSource] = useState<PriceSource>("estimate");
  const { busy, error, setError, send } = useSend(onBusy);
  const set = (values: Partial<typeof stay>) => setStay((now) => ({ ...now, ...values }));
  const quotes = quotesFor(accounts.quotes, stay.city).filter((quote) => quote.sharedPricePerPerson > 0);
  const cost = stayCostOf(stay, accounts.roomMix);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!stay.hotel.trim() && !stay.city.trim()) return setError("Escreva a cidade ou o nome do hotel.");
    if (!stay.checkIn || !stay.checkOut || stay.checkOut <= stay.checkIn)
      return setError("A saída tem de ser depois da entrada.");
    let id = "";
    void send(
      async () => {
        id = (
          await api.stays.create({
            ...stayColumns(stay),
            status: "idea",
            ...(accounts.pricing && stay.sharedPricePerNight ? { price_source: source } : {}),
          })
        ).id;
      },
      () => onDone(`Adicionado: ${stay.hotel.trim() || stay.city.trim()}`, `s:${id}`),
    );
  };
  return (
    <form className={s.form} onSubmit={submit}>
      <h2 tabIndex={-1}>Novo hotel</h2>
      <fieldset disabled={busy}>
        <Pair>
          <Words label="Cidade" value={stay.city} onChange={(city) => set({ city })} example="Assis" />
          <Words label="Hotel" value={stay.hotel} onChange={(hotel) => set({ hotel })} example="Por escolher" />
        </Pair>
        {quotes.length > 0 && (
          <div className={s.picks} role="group" aria-label="Propostas guardadas">
            <span>Propostas guardadas para esta cidade</span>
            <div>
              {quotes.map((quote) => (
                <button
                  key={quote.id}
                  type="button"
                  aria-pressed={stay.hotel === quote.hotel}
                  onClick={() => {
                    setSource("supplier");
                    set({
                      hotel: quote.hotel,
                      board: quote.board || stay.board,
                      sharedPricePerNight: quote.sharedPricePerPerson,
                      singleSupplementPerNight: Math.max(0, quote.singlePricePerPerson - quote.sharedPricePerPerson),
                      cityTaxPerPersonNight: quote.cityTax,
                      freePerN: quote.freePerN || 0,
                    });
                  }}
                >
                  {quote.hotel} · {price(quote.sharedPricePerPerson)}
                </button>
              ))}
            </div>
          </div>
        )}
        <Pair>
          <When
            label="Entrada"
            value={stay.checkIn}
            required
            onChange={(checkIn) =>
              set(checkIn && checkIn >= stay.checkOut ? { checkIn, checkOut: later(checkIn, 1) } : { checkIn })
            }
          />
          <When label="Saída" value={stay.checkOut} min={stay.checkIn} required onChange={(checkOut) => set({ checkOut })} />
        </Pair>
        <Picks label="Regime" value={stay.board} options={boards(stay.board)} onChange={(board) => set({ board })} />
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
        {accounts.pricing && stay.sharedPricePerNight > 0 && (
          <Picks label="Este preço é" value={source} options={SOURCE_PICKS} onChange={setSource} />
        )}
      </fieldset>
      <Live
        note={`${cost.pax} pessoas, ${nightsLabel(cost.nights)}${stay.cityTaxPerPersonNight ? `, com taxa de ${price(stay.cityTaxPerPersonNight)}` : ""}`}
        total={cost.total}
      />
      <Problem>{error}</Problem>
      <Actions busy={busy} onCancel={onCancel}>
        Adicionar
      </Actions>
    </form>
  );
}

const Live = ({ note, total }: { note: string; total: number }) => (
  <p className={s.sums}>
    <span>
      Total<small>{note}</small>
    </span>
    <b>{price(total)}</b>
  </p>
);

const SAY: Record<CostRow["kind"], { title: string; place: string; example: string; who: string; open: string }> = {
  restaurant: { title: "Nova refeição", place: "Onde", example: "Assis", who: "Restaurante", open: "Por escolher" },
  transport: { title: "Novo transporte", place: "Trajeto", example: "Roma a Assis", who: "Empresa", open: "Por escolher" },
  museum: { title: "Nova visita", place: "O que vão visitar", example: "Museus do Vaticano", who: "Entidade", open: "" },
  other: { title: "Novo custo", place: "O que é", example: "Guia local", who: "Fornecedor", open: "Por escolher" },
  flight: { title: "Novo voo", place: "Trajeto", example: "Lisboa → Roma", who: "Companhia", open: "" },
};

export function QuickCost({
  kind,
  preset: presetKey,
  from,
  days,
  accounts,
  api,
  onBusy,
  onCancel,
  onDone,
  onPart,
}: Shared & {
  kind: CostRow["kind"];
  preset?: PresetKey;
  from?: string;
  days: Day[];
  /** Some were written before one failed. */
  onPart: () => void;
}) {
  const say = SAY[kind];
  const preset = PRESETS.find(({ key }) => key === presetKey);
  const { beds } = accounts.revenue;
  const several = kind === "restaurant" && days.length > 0;
  const [name, setName] = useState(preset?.name ?? "");
  const [who, setWho] = useState("");
  const [picked, setPicked] = useState<string[]>(from ? [from] : []);
  const [amount, setAmount] = useState<number | null>(null);
  const [basis, setBasis] = useState<"each" | "total">(
    preset?.basis ?? (kind === "restaurant" || kind === "museum" ? "each" : "total"),
  );
  const [seats, setSeats] = useState<number | null>(null);
  const [typedMany, setMany] = useState<number | null>(null);
  const [source, setSource] = useState<PriceSource>("estimate");
  const { busy, error, setError, send } = useSend(onBusy);
  const bus = kind === "transport";
  const flight = kind === "flight";
  // Enough buses for everyone, until another number is typed.
  const many = typedMany ?? (seats && beds ? Math.ceil(beds / seats) : 1);
  const pax = bus ? many : basis === "each" ? null : 1;
  const times = several ? picked.length : 1;
  const total = (amount ?? 0) * (pax ?? beds) * times;
  const towns = [...new Set(days.filter(({ date }) => picked.includes(date)).map(({ town }) => town).filter(Boolean))];

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (several && !picked.length) return setError("Escolha pelo menos um dia.");
    if (!several && !name.trim() && !who.trim()) return setError(`Escreva pelo menos «${say.place}».`);
    const base = {
      kind,
      supplier: who.trim(),
      unit_price: flight ? 0 : (amount ?? 0),
      pax: flight ? null : pax,
      status: "idea",
      ...(accounts.pricing && amount ? { price_source: source } : {}),
    };
    const written = name.trim();
    const place = bus && seats && !/\d+\s*lugares/i.test(written) ? `${written || "Autocarro"} (${seats} lugares)` : written;
    let id = "";
    void send(
      async () => {
        if (!several) {
          id = (await api.costs.create({ ...base, location: place, cost_date: picked[0] || null })).id;
          return;
        }
        let done = 0;
        for (const date of [...picked].sort()) {
          const town = days.find((item) => item.date === date)?.town || "";
          try {
            id = (await api.costs.create({ ...base, location: place || town, cost_date: date })).id;
          } catch (problem) {
            if (done) onPart();
            throw problem;
          }
          done += 1;
          // What is already written must not be written again on a new try.
          setPicked((now) => now.filter((item) => item !== date));
        }
      },
      () => onDone(several && times > 1 ? `${times} refeições adicionadas` : `Adicionado: ${place || who.trim() || towns[0] || "refeição"}`, `c:${id}`),
    );
  };
  return (
    <form className={s.form} onSubmit={submit}>
      <h2 tabIndex={-1}>{preset && preset.key !== "tickets" ? preset.label : say.title}</h2>
      {flight && <p>Cada peregrino paga o seu bilhete, por isso o voo não entra nas contas.</p>}
      <fieldset disabled={busy}>
        {several && (
          <div className={s.dates} role="group" aria-label="Dias">
            <span>Em que dias</span>
            <div>
              {days.map(({ date, items }) => {
                const has = items.some((line) => line.kind === "restaurant");
                const on = picked.includes(date);
                const [week, rest] = weekday(date).split(", ");
                return (
                  <button
                    key={date}
                    type="button"
                    aria-pressed={on}
                    aria-label={`${week}, ${rest}${has ? ", já tem refeição" : ""}`}
                    data-has={has || undefined}
                    onClick={() => setPicked(on ? picked.filter((item) => item !== date) : [...picked, date])}
                  >
                    <small>{week}</small>
                    <b>{rest.split(" ")[0]}</b>
                  </button>
                );
              })}
            </div>
            {days.some(({ items }) => items.some((line) => line.kind === "restaurant")) && (
              <small className={s.hint}>O ponto marca os dias que já têm refeição</small>
            )}
          </div>
        )}
        <Pair>
          <Words
            label={say.place}
            value={name}
            onChange={setName}
            example={several && towns.length ? towns.join(", ") : say.example}
          />
          <Words label={say.who} value={who} onChange={setWho} example={say.open} />
        </Pair>
        {bus && (
          <Pair>
            <Num label="Lugares em cada um" whole value={seats} onChange={setSeats} example="53" />
            <Num label="Quantos" whole value={many} onChange={(value) => setMany(value)} />
          </Pair>
        )}
        {!flight && (
          <Pair>
            <Num
              label={bus ? "Preço de cada um" : basis === "each" ? "Preço por pessoa" : "Preço total"}
              unit="€"
              value={amount}
              onChange={setAmount}
            />
            {!several && <When label="Dia" value={picked[0] || ""} onChange={(date) => setPicked(date ? [date] : [])} />}
          </Pair>
        )}
        {flight && <When label="Dia" value={picked[0] || ""} onChange={(date) => setPicked(date ? [date] : [])} />}
        {!flight && !bus && (
          <Picks
            label="O preço é"
            value={basis}
            options={[
              { value: "each", label: "Por pessoa" },
              { value: "total", label: "Para o grupo todo" },
            ]}
            onChange={setBasis}
          />
        )}
        {accounts.pricing && !flight && !!amount && (
          <Picks label="De onde vem" value={source} options={SOURCE_PICKS} onChange={setSource} />
        )}
      </fieldset>
      {!flight && (
        <Live
          note={[
            pax === null ? `${beds} pessoas` : bus ? `${many} para ${beds} pessoas` : "Para o grupo todo",
            several && times > 1 && `${times} dias`,
          ]
            .filter(Boolean)
            .join(", ")}
          total={total}
        />
      )}
      {bus && !!seats && seats * many < beds && (
        <p className={s.warn}>Faltam {beds - seats * many} lugares para o grupo.</p>
      )}
      <Problem>{error}</Problem>
      <Actions busy={busy} onCancel={onCancel}>
        {several && times > 1 ? `Adicionar ${times}` : "Adicionar"}
      </Actions>
    </form>
  );
}
