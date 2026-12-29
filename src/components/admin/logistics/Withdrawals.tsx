"use client";
import { useMemo, useState, type FormEvent } from "react";
import { ChevronRight, Plus, UserMinus } from "lucide-react";
import { toast } from "sonner";
import useSWR from "swr";
import { adminFetch } from "../../../lib/admin-fetch";
import { keptOf, type WithdrawalRow } from "../../../lib/logistics/withdrawals";
import { euros, price } from "../dashboard/format";
import { Actions, useSend } from "../trip/PaymentForms";
import t from "../trip/trip.module.css";
import { logisticsApi, type LogisticsApi } from "./api";
import { Num, Pair, Picks, Problem, Remove, When, Words } from "./fields";
import { day } from "./model";
import { Pop } from "./Pop";
import s from "./logistics.module.css";

type Found = {
  bookingId: string;
  name: string;
  paid: number;
  first: string | null;
  last: string | null;
  invoices: string[];
  others: { title: string; paid: number }[];
  people: number;
  /** Gave up, signed up again for this trip, took the money to another, or the trip is not known. */
  state: "left" | "again" | "moved" | "unknown";
  /** Invoices written by hand to the same name, which may be more of this. */
  extra: { number: string; amount: number }[];
};
type Draft = Omit<WithdrawalRow, "id"> & { id?: string; found?: Found };
type Popped = { name: "find" } | { name: "form"; draft: Draft; fromList?: boolean };

const blank: Draft = { bookingId: null, name: "", people: 1, paid: 0, refunded: 0, leftOn: null, notes: null };
const people = (n: number) => (n === 1 ? "1 pessoa" : `${n} pessoas`);

/** Who paid and gave up, and what stayed of it. */
export function Withdrawals({
  id,
  rows,
  onChange,
}: {
  id: string;
  rows: WithdrawalRow[];
  onChange: () => Promise<unknown>;
}) {
  const [popped, setPopped] = useState<Popped | null>(null);
  const [busy, setBusy] = useState(false);
  const api = useMemo(() => logisticsApi(id), [id]);
  const kept = keptOf(rows);
  const found = useSWR<{ removed: Found[] }>(`/api/admin/logistics/${id}/withdrawals/found`, adminFetch, {
    revalidateOnFocus: false,
    shouldRetryOnError: false,
  });
  const removed = found.data?.removed.filter(
    (item) => !rows.some((row) => row.bookingId === item.bookingId),
  );
  const left = (removed || []).filter((item) => item.state === "left");
  const unclear = (removed || []).length - left.length;
  return (
    <section className={s.stage}>
      <h3>
        Quem desistiu {rows.length > 0 && <span>{people(rows.reduce((n, row) => n + row.people, 0))}</span>}
      </h3>
      {rows.length ? (
        <ul>
          {rows.map((row) => (
            <li key={row.id}>
              <div className={s.line} data-short>
                <button
                  type="button"
                  className={t.open}
                  onClick={() => setPopped({ name: "form", draft: row })}
                >
                  <span className="sr-only">Abrir {row.name}</span>
                </button>
                <span className={s.gone} aria-hidden>
                  <UserMinus size={21} />
                </span>
                <div className={s.who}>
                  <h4>{row.name}</h4>
                  <p>
                    {people(row.people)}
                    {row.leftOn && `, saiu a ${day(row.leftOn)}`}
                  </p>
                </div>
                <p className={s.state}>
                  <span>
                    Pagou {euros(row.paid)}
                    {row.refunded > 0 && `, devolvidos ${euros(row.refunded)}`}
                  </span>
                </p>
                <p className={s.sum}>
                  <b>{euros(keptOf([row]))}</b>
                </p>
              </div>
            </li>
          ))}
        </ul>
      ) : left.length ? null : (
        <p className={t.note}>
          Se alguém pagou e saiu da peregrinação, registe aqui o que ficou. Soma ao que sobra no fim.
        </p>
      )}
      {left.length > 0 && (
        <div className={s.unsure}>
          <h4>
            {left.length === 1 ? "1 reserva eliminada desta viagem" : `${left.length} reservas eliminadas desta viagem`}
            <b>{price(left.reduce((sum, item) => sum + item.paid, 0))}</b>
          </h4>
          <p className={t.note}>
            Pagaram e a reserva foi apagada. Ainda não estão nas contas: toque em cada uma para confirmar o que
            ficou.
          </p>
          <Rows items={left} onPick={(draft) => setPopped({ name: "form", draft })} />
        </div>
      )}
      <div className={s.goneMore}>
        {unclear > 0 && (
          <button type="button" className={s.more} onClick={() => setPopped({ name: "find" })}>
            {unclear === 1 ? "Há mais 1 por esclarecer" : `Há mais ${unclear} por esclarecer`}
            <ChevronRight size={17} />
          </button>
        )}
        <button type="button" className={s.more} onClick={() => setPopped({ name: "find" })}>
          <Plus size={17} />
          Adicionar desistência
        </button>
      </div>
      <Pop
        open={!!popped}
        busy={busy}
        label={popped?.name === "form" && popped.draft.id ? popped.draft.name : "Adicionar desistência"}
        step={popped?.name ?? ""}
        onBack={
          popped?.name === "form" && popped.fromList ? () => setPopped({ name: "find" }) : undefined
        }
        onClose={() => setPopped(null)}
      >
        {popped?.name === "find" && (
          <Find
            removed={removed}
            failed={!!found.error}
            onRetry={() => void found.mutate()}
            onPick={(draft) => setPopped({ name: "form", draft, fromList: true })}
          />
        )}
        {popped?.name === "form" && (
          <Form
            draft={popped.draft}
            before={popped.draft.id ? kept - keptOf([popped.draft]) : kept}
            api={api}
            onBusy={setBusy}
            onCancel={() => setPopped(null)}
            onDone={(message) => {
              setPopped(null);
              toast(message);
              void onChange();
            }}
          />
        )}
      </Pop>
    </section>
  );
}

const GROUPS = [
  { state: "left", title: "Desistiram desta viagem" },
  { state: "again", title: "Voltaram a inscrever-se nesta viagem" },
  { state: "moved", title: "O dinheiro já passou para outra viagem" },
  { state: "unknown", title: "Não se sabe a viagem" },
] as const;

function Rows({ items, onPick }: { items: Found[]; onPick: (draft: Draft) => void }) {
  return (
    <ul className={s.found}>
      {items.map((item) => (
        <li key={item.bookingId}>
          <button
            type="button"
            onClick={() =>
              onPick({
                ...blank,
                bookingId: item.bookingId,
                name: item.name,
                people: item.people,
                paid: item.paid,
                notes: item.invoices.join(", ") || null,
                found: item,
              })
            }
          >
            <span>
              <b>{item.name}</b>
              <small>
                {item.first && item.first !== item.last && `Pagou de ${day(item.first)} a ${day(item.last!)}`}
                {item.first && item.first === item.last && `Pagou a ${day(item.first)}`}
                {item.people > 1 && `, ${people(item.people)}`}
                {item.extra.length > 0 && ". Há outra fatura em nome desta pessoa"}
              </small>
            </span>
            <strong>{price(item.paid)}</strong>
            <ChevronRight size={18} />
          </button>
        </li>
      ))}
    </ul>
  );
}

/** Removed bookings whose payments still show in the invoices. */
function Find({
  removed,
  failed,
  onRetry,
  onPick,
}: {
  removed?: Found[];
  failed: boolean;
  onRetry: () => void;
  onPick: (draft: Draft) => void;
}) {
  return (
    <>
      <h2 tabIndex={-1}>Quem desistiu?</h2>
      {removed ? (
        <p className={t.note}>
          {removed.length
            ? "Estas reservas foram eliminadas, mas o pagamento ainda está nas faturas. Escolha uma para confirmar o que ficou."
            : "Não há mais reservas eliminadas desta viagem com pagamentos por registar."}
        </p>
      ) : (
        <p className={t.note} role={failed ? "alert" : "status"}>
          {failed ? "Não foi possível procurar as reservas eliminadas." : "A procurar reservas eliminadas…"}{" "}
          {failed && (
            <button type="button" className={s.more} onClick={onRetry}>
              Tentar outra vez
            </button>
          )}
        </p>
      )}
      {GROUPS.map(({ state, title }) => {
        const items = (removed || []).filter((item) => item.state === state);
        return items.length ? (
          <section key={state} className={s.guess}>
            <h3>{title}</h3>
            <Rows items={items} onPick={onPick} />
          </section>
        ) : null;
      })}
      <button type="button" className={s.more} onClick={() => onPick(blank)}>
        <Plus size={17} />
        Escrever à mão
      </button>
    </>
  );
}

type Back = "none" | "part" | "all";
function Form({
  draft,
  before,
  api,
  onBusy,
  onCancel,
  onDone,
}: {
  draft: Draft;
  /** What the others left. */
  before: number;
  api: LogisticsApi;
  onBusy: (busy: boolean) => void;
  onCancel: () => void;
  onDone: (message: string) => void;
}) {
  const [row, setRow] = useState(draft);
  const [back, setBack] = useState<Back>(
    !draft.refunded ? "none" : draft.refunded >= draft.paid ? "all" : "part",
  );
  const { busy, error, setError, send } = useSend(onBusy);
  const set = (values: Partial<Draft>) => setRow((now) => ({ ...now, ...values }));
  const refunded = back === "none" ? 0 : back === "all" ? row.paid : row.refunded;
  const stays = Math.max(0, row.paid - refunded);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!row.name.trim()) return setError("Escreva o nome.");
    if (!row.paid) return setError("Escreva quanto a pessoa pagou.");
    if (refunded > row.paid) return setError("O valor devolvido é maior do que o pago.");
    if (back === "part" && !refunded) return setError("Escreva quanto foi devolvido.");
    const values = {
      name: row.name.trim(),
      people: row.people || 1,
      paid_amount: row.paid,
      refunded_amount: refunded,
      left_on: row.leftOn || null,
      notes: row.notes?.trim() || null,
    };
    void send(
      () =>
        row.id
          ? api.withdrawals.change(row.id, values)
          : api.withdrawals.create({ ...values, booking_id: row.bookingId }),
      () => onDone(row.id ? "Guardado" : `${euros(stays)} somados às contas`),
    );
  };
  return (
    <form className={s.form} onSubmit={submit}>
      <h2 tabIndex={-1}>{draft.id ? draft.name : "Nova desistência"}</h2>
      {!!draft.found?.others.length && (
        <p className={t.note}>
          Esta pessoa também está inscrita em{" "}
          {draft.found.others.map((other) => `${other.title} (pagou ${euros(other.paid)})`).join(" e em ")}.{" "}
          {draft.found.state === "moved"
            ? "O dinheiro já passou para lá, por isso não o registe aqui."
            : "Se o dinheiro passou para lá, não o registe aqui."}
        </p>
      )}
      {!!draft.found?.extra.length && (
        <p className={t.note}>
          Há mais faturas passadas à mão em nome desta pessoa:{" "}
          {draft.found.extra.map((doc) => `${doc.number}, de ${price(doc.amount)}`).join("; ")}. Se também eram desta
          viagem, some-as a «Quanto pagou».
        </p>
      )}
      <fieldset disabled={busy}>
        <Words label="Nome" value={row.name} onChange={(name) => set({ name })} />
        <Pair>
          <Num label="Quanto pagou" unit="€" value={row.paid} onChange={(paid) => set({ paid: paid ?? 0 })} />
          <Num label="Pessoas" whole value={row.people} onChange={(n) => set({ people: n ?? 0 })} />
        </Pair>
        <Picks
          label="Foi devolvido dinheiro?"
          value={back}
          options={[
            { value: "none", label: "Nada" },
            { value: "part", label: "Uma parte" },
            { value: "all", label: "Tudo" },
          ]}
          onChange={setBack}
        />
        {back === "part" && (
          <Num
            label="Quanto foi devolvido"
            unit="€"
            value={row.refunded}
            onChange={(value) => set({ refunded: value ?? 0 })}
          />
        )}
        <When label="Quando saiu" value={row.leftOn || ""} onChange={(leftOn) => set({ leftOn })} />
        <Words label="Nota" rows={2} value={row.notes || ""} onChange={(notes) => set({ notes })} />
      </fieldset>
      <p className={s.sums}>
        <span>
          Ficou
          <small>
            {before > 0 ? `${euros(before + stays)} com as outras desistências` : "Soma ao que sobra no fim"}
          </small>
        </span>
        <b>{price(stays)}</b>
      </p>
      <Problem>{error}</Problem>
      <Actions busy={busy} onCancel={onCancel}>
        {draft.id ? "Guardar" : "Adicionar"}
      </Actions>
      {draft.id && (
        <Remove
          label="Apagar este registo"
          busy={busy}
          onRemove={() => void send(() => api.withdrawals.remove(draft.id!), () => onDone("Registo apagado"))}
        />
      )}
    </form>
  );
}
