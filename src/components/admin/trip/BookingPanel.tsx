"use client";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  CreditCard,
  FileText,
  Mail,
  MessageCircle,
  Phone,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import type { AdminPilgrimage } from "../../../lib/admin-pilgrimages";
import { money } from "../../../lib/admin-dashboard/model";
import { contact } from "../../../lib/admin-dashboard/trips";
import { resolvePaymentMethod } from "../../../lib/payment-method";
import { getDietaryInfo } from "../../../lib/pilgrimage-dietary";
import { getCivilDateInputValue } from "../../../lib/utils";
import PaymentMark from "../PaymentMark";
import { Count } from "../dashboard/Count";
import { dayLabel } from "../dashboard/format";
import { shortTitle } from "../pilgrimages/list";
import {
  flightLabel,
  isPaid,
  properName,
  roomLabel,
  whatsapp,
  type Entry,
  type Pilgrim,
  type Step,
  type TripPayment,
} from "./model";
import { dayOf } from "./Bookings";
import { reminder } from "./messages";
import { Note } from "./Note";
import { DeleteBooking, DeletePayment, Pay, StopAutopay, Validate } from "./PaymentForms";
import { Ring } from "./Ring";
import s from "./panel.module.css";

type View =
  | { name: "main" }
  | { name: "pay" }
  | { name: "delete" }
  | { name: "autopay" }
  | { name: "receipt" | "remove"; payment: TripPayment };

const fullDay = (date: string) =>
  new Intl.DateTimeFormat("pt-PT", {
    timeZone: "UTC",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(`${getCivilDateInputValue(date)}T12:00:00Z`));
const age = (date: string) => {
  const born = getCivilDateInputValue(date);
  const now = new Date().toISOString().slice(0, 10);
  if (!born) return "";
  const years =
    Number(now.slice(0, 4)) -
    Number(born.slice(0, 4)) -
    (now.slice(5) < born.slice(5) ? 1 : 0);
  return years >= 0 && years < 130 ? ` · ${years} anos` : "";
};

function Plan({ steps }: { steps: Step[] }) {
  return (
    <ol className={s.plan}>
      {steps.map((step, i) => (
        <li
          key={step.key}
          data-state={step.state}
          style={{ "--i": i } as React.CSSProperties}
        >
          <i aria-hidden>
            {step.state === "paid" && <Check size={13} strokeWidth={3} />}
          </i>
          <div>
            <b>{step.label}</b>
            <span>
              {step.state === "paid"
                ? "Pago"
                : step.state === "late"
                  ? `Em atraso desde ${dayOf(step.due!)}`
                  : step.due
                    ? `Até ${dayOf(step.due)}`
                    : "Sem data"}
              {step.paid > 0.01 &&
                step.missing > 0 &&
                ` · faltam ${money(step.missing)}`}
            </span>
          </div>
          <strong>{money(step.amount)}</strong>
        </li>
      ))}
    </ol>
  );
}

/** The card that pays the plan by itself. Nothing here when the person never turned it on. */
function Autopay({ entry, onStop }: { entry: Entry; onStop: () => void }) {
  const auto = entry.booking.autopay;
  if (!auto || auto.status === "pending") return null;
  const live = auto.status === "active" || auto.status === "past_due";
  const card = auto.card
    ? [auto.card.brand || "Cartão", auto.card.suffix && `•••• ${auto.card.suffix}`]
        .filter(Boolean)
        .join(" ")
    : "Cartão guardado";
  const state = auto.review
    ? "Por rever: confirma esta cobrança na Reduniq"
    : {
        active: auto.next
          ? `${money(auto.next.amount)} a ${dayOf(auto.next.date)}`
          : "Sem cobrança marcada",
        past_due: `O cartão foi recusado${auto.failedOn ? ` na prestação de ${dayOf(auto.failedOn)}` : ""}`,
        stopping: "A desligar, à espera da Reduniq",
        stopped: "Desligado",
        finished: "Terminou: está tudo pago",
      }[auto.status];
  return (
    <section>
      <h3>Pagamento automático</h3>
      <div className={s.auto} data-alert={auto.review || auto.status === "past_due" || undefined}>
        <CreditCard size={22} aria-hidden />
        <div>
          <b>{live || auto.status === "stopping" ? card : state}</b>
          {(live || auto.status === "stopping") && <span>{state}</span>}
        </div>
        {live && (
          <button type="button" onClick={onStop}>
            Desligar
          </button>
        )}
      </div>
    </section>
  );
}

function Payment({
  payment,
  onReceipt,
  onRemove,
}: {
  payment: TripPayment;
  onReceipt: () => void;
  onRemove: () => void;
}) {
  const method = resolvePaymentMethod({
    method: payment.method,
    transactionId: payment.transaction_id,
  });
  // "[Prestação 1] nota" is how a payment registered by hand keeps its label.
  const [, label, note] = /^\[([^\]]+)\]\s*(.*)$/s.exec(payment.notes || "") || [];
  const manual =
    label ||
    (method.key === "manual" && payment.notes ? payment.notes : undefined);
  return (
    <li className={s.payment}>
      <PaymentMark method={method.key} />
      <div>
        <b>{manual || method.label}</b>
        <span>
          {dayLabel(payment.verified_at || payment.created_at)}
          {manual && ` · ${method.label}`}
          {label && note && note !== "Pagamento manual" && ` · ${note}`}
        </span>
      </div>
      <strong>{money(Number(payment.amount))}</strong>
      <span className={s.tools}>
        {payment.receipt_url && (
          <button type="button" onClick={onReceipt} aria-label="Ver comprovativo">
            <FileText size={17} />
          </button>
        )}
        <button type="button" onClick={onRemove} aria-label="Eliminar pagamento">
          <Trash2 size={17} />
        </button>
      </span>
    </li>
  );
}

function Line({ name, value }: { name: string; value?: string | null }) {
  if (!value) return null;
  return (
    <div>
      <dt>{name}</dt>
      <dd>{value}</dd>
    </div>
  );
}
type Say = (text: string) => void;
const copy = (text: string, say: Say) =>
  navigator.clipboard.writeText(text).then(
    () => say("Copiado"),
    () => say("Não foi possível copiar"),
  );

function Person({
  person,
  open,
  say,
}: {
  person: Pilgrim;
  open: boolean;
  say: Say;
}) {
  const email = contact(person.email);
  const food = getDietaryInfo(person);
  return (
    <details className={s.person} open={open}>
      <summary>
        <div>
          <b>{properName(person.full_name)}</b>
          <span>
            Quarto {roomLabel(person.room_type).toLowerCase()} ·{" "}
            {flightLabel(person.flight_option)}
          </span>
        </div>
        {food.status === "declared" && <em>Alergias</em>}
        <ChevronDown size={18} />
      </summary>
      <dl>
        {food.status === "declared" && (
          <Line name="Alergias e restrições" value={food.details} />
        )}
        <Line name="Saúde" value={person.health_notes} />
        <Line name="Notas" value={person.notes} />
        {[email, person.phone].filter(Boolean).map((value) => (
          <div key={value}>
            <dt>{value === email ? "Email" : "Telefone"}</dt>
            <dd>
              <button type="button" onClick={() => copy(value!, say)}>
                {value} <Copy size={14} aria-label="Copiar" />
              </button>
            </dd>
          </div>
        ))}
        {!person.phone && (
          <Line name="Telefone" value="Não deixou" />
        )}
        {person.birth_date && (
          <Line
            name="Nascimento"
            value={fullDay(person.birth_date) + age(person.birth_date)}
          />
        )}
        <Line
          name="Sexo"
          value={{ F: "Feminino", M: "Masculino" }[person.sex || ""]}
        />
        <Line name="NIF ou CPF" value={person.cpf_nif} />
        <Line
          name="Morada"
          value={[
            person.address,
            [person.postal_code, person.city].filter(Boolean).join(" "),
            person.country,
          ]
            .filter(Boolean)
            .join(", ")}
        />
        {food.status !== "declared" && (
          <Line
            name="Alergias"
            value={food.status === "none" ? "Sem alergias" : "Ainda não respondeu"}
          />
        )}
      </dl>
    </details>
  );
}

function Main({
  entry,
  trip,
  person,
  go,
  say,
}: {
  entry: Entry;
  trip: AdminPilgrimage;
  person?: string;
  go: (view: View) => void;
  say: Say;
}) {
  const payments = [...(entry.booking.payments || [])].sort(
    (a, b) => Date.parse(b.created_at) - Date.parse(a.created_at),
  );
  const done = payments.filter(isPaid);
  const tries = payments.filter(
    (p) => !isPaid(p) && !entry.receipts.includes(p),
  );
  const text = reminder(entry, trip);
  const chat = whatsapp(entry.phone, text);
  const settled = entry.kind === "paid";
  return (
    <>
      <header className={s.hero}>
        <Ring entry={entry} large />
        <h2>{entry.title}</h2>
        <p>
          Inscrição de {fullDay(entry.booking.created_at)} ·{" "}
          <button
            type="button"
            onClick={() => copy(entry.id.slice(0, 8).toUpperCase(), say)}
            aria-label="Copiar a referência"
          >
            {entry.id.slice(0, 8).toUpperCase()}
          </button>
        </p>
        <div className={s.contacts}>
          {chat && (
            <a href={chat} target="_blank" rel="noopener noreferrer">
              <MessageCircle size={20} />
              WhatsApp
            </a>
          )}
          {entry.email && (
            <a
              href={`mailto:${entry.email}?subject=${encodeURIComponent(`Peregrinação ${shortTitle(trip.title)}`)}&body=${encodeURIComponent(text)}`}
            >
              <Mail size={20} />
              Email
            </a>
          )}
          {entry.phone && (
            <a href={`tel:${entry.phone.replace(/[^\d+]/g, "")}`}>
              <Phone size={20} />
              Ligar
            </a>
          )}
        </div>
      </header>

      <section className={s.balance}>
        <h3>
          {entry.kind === "cancelled"
            ? "Inscrição cancelada"
            : settled
              ? "Tudo pago"
              : "Falta pagar"}
        </h3>
        <p className={s.big}>
          <Count
            value={settled || entry.kind === "cancelled" ? entry.paid : entry.owed}
            format={money}
          />
        </p>
        <div className={s.track} data-all={settled || undefined} aria-hidden>
          <i
            style={{
              width: `${entry.total ? Math.min(100, (entry.paid * 100) / entry.total) : 0}%`,
            }}
          />
        </div>
        {!settled && (
          <p className={s.note}>
            Pagou {money(entry.paid)} de {money(entry.total)}
          </p>
        )}
      </section>

      {entry.receipts.map((payment) => (
        <button
          key={payment.id}
          type="button"
          className={s.waiting}
          onClick={() => go({ name: "receipt", payment })}
        >
          <FileText size={22} />
          <span>
            <b>Enviou um comprovativo</b>
            <small>{dayLabel(payment.created_at)} · vê e confirma o valor</small>
          </span>
          <ChevronRight size={20} />
        </button>
      ))}

      {entry.steps.length > 0 && (
        <section>
          <h3>Plano</h3>
          <Plan steps={entry.steps} />
        </section>
      )}
      <Autopay entry={entry} onStop={() => go({ name: "autopay" })} />
      <section>
        <h3>Pagamentos</h3>
        {done.length ? (
          <ul>
            {done.map((payment) => (
              <Payment
                key={payment.id}
                payment={payment}
                onReceipt={() => go({ name: "receipt", payment })}
                onRemove={() => go({ name: "remove", payment })}
              />
            ))}
          </ul>
        ) : (
          <p className={s.note}>Ainda não pagou nada.</p>
        )}
        {tries.length > 0 && (
          <details className={s.tries}>
            <summary>
              {tries.length === 1
                ? "1 tentativa sem sucesso"
                : `${tries.length} tentativas sem sucesso`}
              <ChevronDown size={17} />
            </summary>
            <ul>
              {tries.map((payment) => (
                <Payment
                  key={payment.id}
                  payment={payment}
                  onReceipt={() => go({ name: "receipt", payment })}
                  onRemove={() => go({ name: "remove", payment })}
                />
              ))}
            </ul>
          </details>
        )}
      </section>
      <section>
        <h3>{entry.people.length === 1 ? "Viajante" : "Viajantes"}</h3>
        {entry.people.map((p) => (
          <Person
            key={p.id}
            person={p}
            say={say}
            open={person ? p.id === person : entry.people.length === 1}
          />
        ))}
      </section>
      <Note entry={entry} trip={trip.id} say={say} />
      <button
        type="button"
        className={s.remove}
        onClick={() => go({ name: "delete" })}
      >
        <Trash2 size={17} />
        Eliminar reserva
      </button>
    </>
  );
}

export function BookingPanel({
  entry,
  trip,
  person,
  among,
  onMove,
  onClose,
  onLocked,
  onChange,
  onDeleted,
}: {
  entry: Entry;
  trip: AdminPilgrimage;
  /** Which traveller to open first, when coming from the travellers list. */
  person?: string;
  among: string[];
  onMove: (id: string) => void;
  onClose: () => void;
  onLocked: (locked: boolean) => void;
  onChange: () => Promise<unknown>;
  onDeleted: (message: string) => void;
}) {
  const still = useReducedMotion();
  const body = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<View>({ name: "main" });
  // Messages show here: what sits on the page is behind the panel.
  const [notice, setNotice] = useState<{ text: string; at: number } | null>(
    null,
  );
  const say = (text: string) => setNotice({ text, at: Date.now() });
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 2400);
    return () => window.clearTimeout(timer);
  }, [notice]);
  const go = (next: View) => {
    setView(next);
    body.current?.scrollTo({ top: 0 });
  };
  const back = () => go({ name: "main" });
  useEffect(() => {
    setView({ name: "main" });
    body.current?.scrollTo({ top: 0 });
  }, [entry.id]);
  const at = among.indexOf(entry.id);
  const main = view.name === "main";
  const done = async (message: string) => {
    say(message);
    back();
    await onChange();
  };
  const form = { entry, onBusy: onLocked, onCancel: back, onDone: done };
  return (
    <div className={s.sheet}>
      <div className={s.head}>
        {main ? (
          <>
            {at >= 0 && among.length > 1 && (
              <span className={s.steps}>
                <button
                  type="button"
                  aria-label="Reserva anterior"
                  disabled={at === 0}
                  onClick={() => onMove(among[at - 1])}
                >
                  <ChevronLeft size={20} />
                </button>
                <button
                  type="button"
                  aria-label="Reserva seguinte"
                  disabled={at === among.length - 1}
                  onClick={() => onMove(among[at + 1])}
                >
                  <ChevronRight size={20} />
                </button>
              </span>
            )}
            <button
              type="button"
              className={s.close}
              aria-label="Fechar"
              onClick={onClose}
            >
              <X size={20} />
            </button>
          </>
        ) : (
          <button type="button" aria-label="Voltar" onClick={back}>
            <ArrowLeft size={20} />
          </button>
        )}
      </div>
      <div className={s.body} ref={body}>
        <AnimatePresence mode="popLayout" initial={false} custom={main}>
          <motion.div
            key={view.name === "main" ? entry.id : view.name}
            className={s.view}
            initial={still ? false : { opacity: 0, x: main ? -36 : 60 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{
              opacity: 0,
              x: still ? 0 : main ? 60 : -36,
              transition: { duration: 0.16 },
            }}
            transition={{ type: "spring", stiffness: 380, damping: 34 }}
          >
            {view.name === "main" && (
              <Main entry={entry} trip={trip} person={person} go={go} say={say} />
            )}
            {view.name === "pay" && <Pay {...form} />}
            {view.name === "receipt" && (
              <Validate {...form} payment={view.payment} />
            )}
            {view.name === "remove" && (
              <DeletePayment {...form} payment={view.payment} />
            )}
            {view.name === "autopay" && <StopAutopay {...form} />}
            {view.name === "delete" && (
              <DeleteBooking {...form} onDone={onDeleted} />
            )}
          </motion.div>
        </AnimatePresence>
      </div>
      {main && entry.kind !== "cancelled" && (
        <div className={s.foot}>
          <button
            type="button"
            className={s.solid}
            onClick={() => go({ name: "pay" })}
          >
            <Plus size={19} />
            Registar pagamento
          </button>
        </div>
      )}
      <div role="status" className={s.notice} data-foot={main || undefined}>
        <AnimatePresence>
          {notice && (
            <motion.p
              key={notice.at}
              initial={still ? false : { opacity: 0, y: 14, scale: 0.92 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: still ? 0 : 8 }}
              transition={{ type: "spring", stiffness: 420, damping: 28 }}
            >
              {notice.text}
            </motion.p>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
