"use client";
import { useState, type FormEvent, type ReactNode } from "react";
import { Banknote, ExternalLink, Ellipsis, LoaderCircle } from "lucide-react";
import { adminFetch } from "../../../lib/admin-fetch";
import { money } from "../../../lib/admin-dashboard/model";
import { isPaymentAwaitingReceiptValidation } from "../../../lib/pilgrimage-payments";
import { normalize } from "../pilgrimages/list";
import PaymentMark from "../PaymentMark";
import { dayLabel } from "../dashboard/format";
import { type Entry, type TripPayment } from "./model";
import s from "./panel.module.css";

type Form = {
  entry: Entry;
  onBusy: (busy: boolean) => void;
  onCancel: () => void;
  onDone: (message: string) => void;
};

/** Runs the request once, keeps the panel open meanwhile and shows what went wrong. */
export function useSend(onBusy: (busy: boolean) => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const send = async (work: () => Promise<unknown>, done: () => void) => {
    if (busy) return;
    setBusy(true);
    onBusy(true);
    setError("");
    try {
      await work();
      onBusy(false);
      done();
    } catch (problem) {
      setError(
        problem instanceof Error
          ? problem.message
          : "Não foi possível concluir. Tenta outra vez.",
      );
      setBusy(false);
      onBusy(false);
    }
  };
  return { busy, error, setError, send };
}
const json = (body: unknown): RequestInit => ({
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});
/** "1.250,50", "1250.5" and "250" are all fine to type. */
export const readAmount = (text: string) => {
  const clean = text.replace(/[\s€]/g, "");
  const value = Number(
    clean.includes(",")
      ? clean.replace(/\./g, "").replace(",", ".")
      : /^\d{1,3}(\.\d{3})+$/.test(clean)
        ? clean.replace(/\./g, "")
        : clean,
  );
  return Number.isFinite(value) && value > 0
    ? Math.round(value * 100) / 100
    : null;
};
export const written = (value: number) =>
  String(Math.round(value * 100) / 100).replace(".", ",");

export function Amount({
  value,
  onChange,
  disabled,
}: {
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
}) {
  return (
    <label className={s.amount}>
      <span className="sr-only">Valor em euros</span>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/[^\d.,\s]/g, ""))}
        inputMode="decimal"
        placeholder="0"
        autoComplete="off"
        autoFocus
        disabled={disabled}
        style={{ width: `${Math.max(1, value.length) + 0.4}ch` }}
      />
      <span aria-hidden>€</span>
    </label>
  );
}
export function Actions({
  busy,
  disabled,
  danger,
  onCancel,
  children,
}: {
  busy: boolean;
  disabled?: boolean;
  danger?: boolean;
  onCancel: () => void;
  children: ReactNode;
}) {
  return (
    <div className={s.actions}>
      <button type="button" onClick={onCancel} disabled={busy}>
        Cancelar
      </button>
      <button
        type="submit"
        className={danger ? s.danger : s.solid}
        disabled={busy || disabled}
      >
        {busy && <LoaderCircle size={18} className={s.spin} />}
        {children}
      </button>
    </div>
  );
}

// The database only takes some names; the others are kept as a manual payment with a note.
const METHODS = [
  { key: "bank_transfer", label: "Transferência", mark: "transfer" },
  { key: "mbway", label: "MB WAY", mark: "mbway" },
  { key: "cash", label: "Dinheiro", Icon: Banknote },
  { key: "multibanco", label: "Multibanco", mark: "multibanco", note: true },
  { key: "card", label: "Cartão", mark: "card", note: true },
  { key: "cheque", label: "Cheque", Icon: Ellipsis, note: true },
] as const;

export function Pay({ entry, onBusy, onCancel, onDone }: Form) {
  const { busy, error, setError, send } = useSend(onBusy);
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<(typeof METHODS)[number]["key"]>(
    "bank_transfer",
  );
  const [label, setLabel] = useState("");
  const [notes, setNotes] = useState("");
  const value = readAmount(amount);
  const quick = [
    ...(entry.late && entry.late.amount !== entry.next?.missing
      ? [{ name: "Em atraso", amount: entry.late.amount, label: "" }]
      : []),
    ...(entry.next
      ? [
          {
            name: entry.next.label,
            amount: entry.next.missing,
            label: entry.next.label,
          },
        ]
      : []),
    ...(entry.owed > 0.01 && entry.owed !== entry.next?.missing
      ? [{ name: "Tudo", amount: entry.owed, label: "Saldo Final" }]
      : []),
  ];
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!value) return setError("Escreve o valor recebido.");
    const chosen = METHODS.find((item) => item.key === method)!;
    const byNote = "note" in chosen;
    void send(
      () =>
        adminFetch(
          "/api/admin/payments/register",
          json({
            bookingId: entry.id,
            amount: value,
            method: byNote ? "cash" : method,
            label: label.trim() || undefined,
            notes:
              [byNote && chosen.label, notes.trim()]
                .filter(Boolean)
                .join(" · ") || undefined,
            status: "verified",
          }),
        ),
      () => onDone(`${money(value)} registados`),
    );
  };
  return (
    <form className={s.form} onSubmit={submit}>
      <h2>Registar pagamento</h2>
      <p>{entry.title}</p>
      <Amount value={amount} onChange={setAmount} disabled={busy} />
      <div className={s.quick}>
        {quick.map((item) => (
          <button
            key={item.name}
            type="button"
            disabled={busy}
            aria-pressed={value === Math.round(item.amount * 100) / 100}
            onClick={() => {
              setAmount(written(item.amount));
              setLabel(item.label);
            }}
          >
            {item.name} <b>{money(item.amount)}</b>
          </button>
        ))}
      </div>
      {value && value > entry.owed + 0.01 && (
        <p className={s.hint}>
          É mais do que falta pagar ({money(entry.owed)}).
        </p>
      )}
      <fieldset className={s.methods} disabled={busy}>
        <legend>Como pagou</legend>
        {METHODS.map((item) => (
          <label key={item.key}>
            <input
              type="radio"
              name="method"
              checked={method === item.key}
              onChange={() => setMethod(item.key)}
            />
            {"mark" in item ? (
              <PaymentMark method={item.mark} />
            ) : (
              <span className={s.mark}>
                <item.Icon size={19} />
              </span>
            )}
            {item.label}
          </label>
        ))}
      </fieldset>
      <label className={s.field}>
        <span>Referente a</span>
        <input
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="Taxa, prestação…"
          disabled={busy}
        />
      </label>
      <label className={s.field}>
        <span>Nota interna</span>
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={2}
          placeholder="Só a equipa vê"
          disabled={busy}
        />
      </label>
      {error && (
        <p role="alert" className={s.problem}>
          {error}
        </p>
      )}
      <Actions busy={busy} disabled={!value} onCancel={onCancel}>
        {value ? `Registar ${money(value)}` : "Registar"}
      </Actions>
    </form>
  );
}

function Receipt({ url }: { url: string }) {
  const [broken, setBroken] = useState(false);
  const pdf = /\.pdf(?:[?#]|$)/i.test(url);
  return (
    <figure className={s.receipt}>
      {pdf ? (
        <iframe src={url} title="Comprovativo" />
      ) : broken ? (
        <p>Não foi possível mostrar o comprovativo aqui.</p>
      ) : (
        <img src={url} alt="Comprovativo" onError={() => setBroken(true)} />
      )}
      <a href={url} target="_blank" rel="noopener noreferrer">
        <ExternalLink size={16} />
        Abrir em ecrã inteiro
      </a>
    </figure>
  );
}

export function Validate({
  entry,
  payment,
  onBusy,
  onCancel,
  onDone,
}: Form & { payment: TripPayment }) {
  const { busy, error, setError, send } = useSend(onBusy);
  const [amount, setAmount] = useState("");
  const [label, setLabel] = useState("");
  const value = readAmount(amount);
  const url = payment.receipt_url;
  if (!isPaymentAwaitingReceiptValidation(payment))
    return (
      <div className={s.form}>
        <h2>Comprovativo</h2>
        <p>
          {money(Number(payment.amount))} · {dayLabel(payment.created_at)}
        </p>
        {url && <Receipt url={url} />}
      </div>
    );
  const said = Number(payment.amount) || 0;
  return (
    <form
      className={s.form}
      onSubmit={(e) => {
        e.preventDefault();
        if (!value) return setError("Escreve o valor que está no comprovativo.");
        void send(
          () =>
            adminFetch(
              "/api/admin/payments/verify",
              json({
                paymentId: payment.id,
                bookingId: entry.id,
                amount: value,
                label: label || undefined,
              }),
            ),
          () => onDone(`${money(value)} confirmados`),
        );
      }}
    >
      <h2>Validar comprovativo</h2>
      <p>
        {entry.title} · {dayLabel(payment.created_at)}
      </p>
      {url && <Receipt url={url} />}
      <p className={s.ask}>Quanto diz o comprovativo?</p>
      <Amount value={amount} onChange={setAmount} disabled={busy} />
      <div className={s.quick}>
        {[
          ...(said > 0 ? [{ name: "Indicado", amount: said }] : []),
          ...(entry.next && entry.next.missing !== said
            ? [{ name: entry.next.label, amount: entry.next.missing }]
            : []),
        ].map((item) => (
          <button
            key={item.name}
            type="button"
            disabled={busy}
            aria-pressed={value === Math.round(item.amount * 100) / 100}
            onClick={() => setAmount(written(item.amount))}
          >
            {item.name} <b>{money(item.amount)}</b>
          </button>
        ))}
      </div>
      <label className={s.tick}>
        <input
          type="checkbox"
          checked={!!label}
          onChange={(e) => setLabel(e.target.checked ? "Saldo Final" : "")}
          disabled={busy}
        />
        É o saldo final
      </label>
      {error && (
        <p role="alert" className={s.problem}>
          {error}
        </p>
      )}
      <Actions busy={busy} disabled={!value} onCancel={onCancel}>
        {value ? `Confirmar ${money(value)}` : "Confirmar"}
      </Actions>
    </form>
  );
}

export function DeletePayment({
  entry,
  payment,
  onBusy,
  onCancel,
  onDone,
}: Form & { payment: TripPayment }) {
  const { busy, error, send } = useSend(onBusy);
  return (
    <form
      className={s.form}
      onSubmit={(e) => {
        e.preventDefault();
        void send(
          () =>
            adminFetch(`/api/admin/payments/${payment.id}`, {
              method: "DELETE",
            }),
          () => onDone("Pagamento eliminado"),
        );
      }}
    >
      <h2>Eliminar este pagamento?</h2>
      <p>
        {money(Number(payment.amount))} de {dayLabel(payment.created_at)}, de{" "}
        {entry.title}.
      </p>
      <p>
        O que falta pagar volta a ser calculado, e a reserva pode voltar a ficar
        por confirmar. Não é possível recuperar.
      </p>
      {error && (
        <p role="alert" className={s.problem}>
          {error}
        </p>
      )}
      <Actions busy={busy} danger onCancel={onCancel}>
        Eliminar
      </Actions>
    </form>
  );
}

export function StopAutopay({ entry, onBusy, onCancel, onDone }: Form) {
  const { busy, error, send } = useSend(onBusy);
  return (
    <form
      className={s.form}
      onSubmit={(e) => {
        e.preventDefault();
        let message = "Pagamento automático desligado";
        void send(
          async () => {
            const result = await adminFetch<{ stopped: boolean }>(
              "/api/admin/bookings/autopay",
              json({ bookingId: entry.id }),
            );
            if (!result.stopped) message = "Pedido feito. Falta a Reduniq confirmar";
          },
          () => onDone(message),
        );
      }}
    >
      <h2>Desligar o pagamento automático?</h2>
      <p>
        O cartão de {entry.title} é apagado e as prestações deixam de sair
        sozinhas. O plano fica igual, e a pessoa recebe um email.
      </p>
      {error && (
        <p role="alert" className={s.problem}>
          {error}
        </p>
      )}
      <Actions busy={busy} danger onCancel={onCancel}>
        Desligar
      </Actions>
    </form>
  );
}

export function DeleteBooking({ entry, onBusy, onCancel, onDone }: Form) {
  const { busy, error, send } = useSend(onBusy);
  const [typed, setTyped] = useState("");
  // Someone who paid and gave up is not the same as a booking made by mistake.
  const paid = entry.paid > 0;
  const [why, setWhy] = useState<"kept" | "part" | "all" | "mistake" | null>(
    paid ? null : "mistake",
  );
  const [back, setBack] = useState("");
  const part = readAmount(back);
  const refunded = why === "all" ? entry.paid : why === "part" ? part : 0;
  const left = entry.paid - (refunded || 0);
  const ready = why && (why !== "part" || (part && part < entry.paid));
  const matches = !!ready && normalize(typed) === normalize(entry.title);
  return (
    <form
      className={s.form}
      onSubmit={(e) => {
        e.preventDefault();
        if (!matches) return;
        void send(
          () =>
            adminFetch(`/api/admin/bookings/operate/${entry.id}`, {
              method: "DELETE",
              ...(why !== "mistake" && {
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ withdrawal: { refunded } }),
              }),
            }),
          () =>
            onDone(
              why === "mistake" || left <= 0
                ? "Reserva eliminada"
                : `Reserva eliminada, ${money(left)} ficam nas contas`,
            ),
        );
      }}
    >
      <h2>Eliminar a reserva?</h2>
      <p>
        Apaga os dados de{" "}
        {entry.people.length === 1
          ? "1 pessoa"
          : `${entry.people.length} pessoas`}{" "}
        {paid && `e o registo de ${money(entry.paid)} pagos`}. O lugar fica
        livre. Não é possível recuperar.
      </p>
      {paid && (
        <fieldset className={s.why} disabled={busy}>
          <legend>O que aconteceu ao dinheiro?</legend>
          {(
            [
              ["kept", "Desistiu e o dinheiro ficou"],
              ["part", "Desistiu e devolvemos uma parte"],
              ["all", "Desistiu e devolvemos tudo"],
              ["mistake", "Foi engano, apagar também das contas"],
            ] as const
          ).map(([key, label]) => (
            <label key={key}>
              <input
                type="radio"
                name="why"
                checked={why === key}
                onChange={() => setWhy(key)}
              />
              {label}
            </label>
          ))}
        </fieldset>
      )}
      {why === "part" && (
        <label className={s.field}>
          <span>Quanto foi devolvido, em euros</span>
          <input
            value={back}
            onChange={(e) => setBack(e.target.value.replace(/[^\d.,]/g, ""))}
            inputMode="decimal"
            autoComplete="off"
            disabled={busy}
          />
        </label>
      )}
      {paid && ready && why !== "mistake" && (
        <p role="status">
          {left > 0
            ? `${money(left)} ficam nas contas da logística.`
            : "Não fica nada nas contas, só o registo de quem saiu."}{" "}
          {why !== "kept" && "A devolução é feita no banco, isto só a regista."}
        </p>
      )}
      <label className={s.field}>
        <span>
          Para confirmar, escreve <b>{entry.title}</b>
        </span>
        <input
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          autoComplete="off"
          autoFocus={!paid}
          disabled={busy}
        />
      </label>
      {error && (
        <p role="alert" className={s.problem}>
          {error}
        </p>
      )}
      <Actions busy={busy} disabled={!matches} danger onCancel={onCancel}>
        Eliminar
      </Actions>
    </form>
  );
}
