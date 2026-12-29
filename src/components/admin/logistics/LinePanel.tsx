"use client";
import { useEffect, useState } from "react";
import {
  Check,
  ChevronRight,
  ExternalLink,
  FileText,
  Landmark,
  Link2Off,
  Mail,
  MessageCircle,
  Pencil,
  Phone,
  Plus,
  Trash2,
} from "lucide-react";
import useSWR from "swr";
import { adminFetch } from "../../../lib/admin-fetch";
import type { Match } from "../../../lib/logistics/bank-match";
import {
  costTotalOf,
  proformaOf,
  stayCostOf,
  type LogisticsAccounts,
} from "../../../lib/logistics-accounts";
import { Count } from "../dashboard/Count";
import { euros, price } from "../dashboard/format";
import { whatsapp } from "../trip/model";
import { Actions, useSend } from "../trip/PaymentForms";
import p from "../trip/panel.module.css";
import {
  agreements,
  logisticsApi,
  type AgreementDetail,
} from "./api";
import { Choose, LinkForm, useBank } from "./BankPayments";
import { Num, Problem, Remove, Words } from "./fields";
import {
  CostForm,
  PayForm,
  PlanForm,
  QuoteForm,
  StayForm,
  type FormProps,
} from "./lineForms";
import { Mark } from "./Mark";
import {
  KINDS,
  STEPS,
  day,
  nightsLabel,
  quoteTotal,
  quotesFor,
  range,
  weekday,
  type Kind,
  type Line,
} from "./model";
import { Sheet, useNotice } from "./Sheet";
import { INCLUDES, lineSource, SOURCES, unitsOf } from "./widgets";
import s from "./logistics.module.css";

export type Opened =
  | { line: string }
  | { create: Kind; from: string; to?: string }
  | { quote: string };
type View =
  | { name: "main" | "pay" | "plan" | "proforma" | "bank" | "merge" | "delete" }
  | { name: "edit"; stay?: string }
  | { name: "quote"; quote?: string }
  | { name: "link"; match: Match };

const find = (lines: Line[], key: string) => {
  const id = key.slice(2);
  return lines.find(
    (line) => line.key === key || line.cost?.id === id || line.stays.some((stay) => stay.id === id),
  );
};

export function LinePanel({
  id,
  accounts,
  lines,
  today,
  opened,
  onOpen,
  onClose,
  onLocked,
  onChange,
}: {
  id: string;
  accounts: LogisticsAccounts;
  lines: Line[];
  today: string;
  opened: Opened;
  onOpen: (opened: Opened) => void;
  onClose: () => void;
  onLocked: (locked: boolean) => void;
  onChange: () => Promise<unknown>;
}) {
  const [view, setView] = useState<View>({ name: "main" });
  const [notice, say] = useNotice();
  const api = logisticsApi(id);
  const bank = useBank(id, { title: accounts.pilgrimage.title, start: accounts.pilgrimage.startDate }, lines);
  // A payment linked or released here also changes what is left to link.
  const changed = () => Promise.all([onChange(), bank.reload()]);
  const at = JSON.stringify(opened);
  useEffect(() => setView({ name: "main" }), [at]);
  const back = () => setView({ name: "main" });
  const form: FormProps = {
    api,
    onBusy: onLocked,
    onCancel: back,
    onDone: (message) => {
      say(message);
      back();
      void changed();
    },
  };

  if ("create" in opened) {
    const fresh: FormProps = {
      ...form,
      onCancel: onClose,
      onDone: (message, row) => {
        say(message);
        void onChange().then(() =>
          onOpen({ line: `${opened.create === "hotel" ? "s" : "c"}:${row}` }),
        );
      },
    };
    return (
      <Sheet view={at} onClose={onClose} notice={notice}>
        {opened.create === "hotel" ? (
          <StayForm {...fresh} accounts={accounts} from={opened.from} to={opened.to} />
        ) : (
          <CostForm {...fresh} accounts={accounts} kind={opened.create} from={opened.from} />
        )}
      </Sheet>
    );
  }
  if ("quote" in opened) {
    const quote = accounts.quotes.find((item) => item.id === opened.quote);
    if (!quote) return null;
    return (
      <Sheet view={at} onClose={onClose} notice={notice}>
        <QuoteForm
          {...form}
          accounts={accounts}
          quote={quote}
          city={quote.city}
          onCancel={onClose}
          onDone={() => {
            onClose();
            void onChange();
          }}
        />
      </Sheet>
    );
  }

  const line = find(lines, opened.line);
  if (!line) return null;
  const main = view.name === "main";
  const gone = () => {
    onClose();
    void onChange();
  };
  return (
    <Sheet
      view={main ? opened.line : `${view.name}${"quote" in view ? view.quote || "" : ""}${"match" in view ? view.match.payment.id : ""}`}
      onBack={main ? undefined : view.name === "link" ? () => setView({ name: "bank" }) : back}
      onClose={onClose}
      notice={notice}
      foot={
        main && !line.outside && (line.left > 0 || !line.total) ? (
          bank.ready ? (
            <button type="button" className={p.solid} onClick={() => setView({ name: "bank" })}>
              <Landmark size={19} />
              Ligar pagamento do banco
            </button>
          ) : (
            <button
              type="button"
              className={p.solid}
              disabled={!line.total}
              onClick={() => setView({ name: "pay" })}
            >
              <Plus size={19} />
              Registar pagamento
            </button>
          )
        ) : undefined
      }
    >
      {view.name === "main" && (
        <Main
          line={line}
          accounts={accounts}
          go={setView}
          api={api}
          say={say}
          onChange={changed}
          onPay={bank.ready ? () => setView({ name: "pay" }) : undefined}
        />
      )}
      {view.name === "edit" &&
        (line.cost ? (
          <CostForm {...form} accounts={accounts} cost={line.cost} kind={line.cost.kind} />
        ) : (
          <StayForm
            {...form}
            accounts={accounts}
            stay={line.stays.find((stay) => stay.id === view.stay) || line.stays[0]}
          />
        ))}
      {view.name === "pay" && <PayForm {...form} line={line} />}
      {view.name === "plan" && (
        <PlanForm {...form} line={line} start={accounts.pilgrimage.startDate} today={today} />
      )}
      {view.name === "quote" && (
        <QuoteForm
          {...form}
          accounts={accounts}
          line={line}
          city={line.place}
          quote={accounts.quotes.find((item) => item.id === view.quote)}
        />
      )}
      {view.name === "merge" && <Merge {...form} line={line} />}
      {view.name === "proforma" && <Proforma {...form} line={line} id={id} />}
      {view.name === "bank" && (
        <div className={p.form}>
          <h2>Qual foi o pagamento?</h2>
          <p>Saídas do banco que ainda não estão ligadas a nenhum custo.</p>
          <Choose
            matches={bank.matches}
            lines={lines}
            line={line.key}
            onPick={(match) => setView({ name: "link", match })}
          />
        </div>
      )}
      {view.name === "link" && <LinkForm {...form} className={p.form} match={view.match} to={line.key} lines={lines} onPayment={() => setView({ name: "bank" })} />}
      {view.name === "delete" && <Delete {...form} line={line} onDone={gone} />}
    </Sheet>
  );
}

function Main({
  line,
  accounts,
  go,
  api,
  say,
  onChange,
  onPay,
}: {
  line: Line;
  accounts: LogisticsAccounts;
  go: (view: View) => void;
  api: FormProps["api"];
  say: (text: string) => void;
  onChange: () => Promise<unknown>;
  /** Cash or another card, when the bank is the usual way. */
  onPay?: () => void;
}) {
  const [first] = line.stays;
  const contact = first && {
    name: first.contactName,
    email: first.contactEmail,
    phone: first.contactPhone,
  };
  const chat = whatsapp(contact?.phone || undefined);
  const settled = line.total > 0 && line.left < 0.5;
  const proforma = proformaOf(line);
  const notes = [...new Set(line.stays.map((stay) => stay.notes).concat(line.cost?.notes ?? null).filter(Boolean))];
  const quotes = line.kind === "hotel" ? quotesFor(accounts.quotes, line.place) : [];
  const [step, setStep] = useState<string | null>(null);
  const now = step ?? line.status;
  const change = async (status: string) => {
    if (status === now) return;
    setStep(status);
    try {
      if (line.cost) await api.costs.change(line.cost.id, { status });
      else await Promise.all(line.stays.map((stay) => api.stays.change(stay.id, { status })));
      await onChange();
    } catch (error) {
      say(error instanceof Error ? error.message : "Não foi possível guardar.");
      await onChange().catch(() => undefined);
    } finally {
      setStep(null);
    }
  };
  const about =
    line.kind === "hotel"
      ? `${range(line.from, line.to)} · ${nightsLabel(line.nights)}`
      : line.from
        ? weekday(line.from)
        : KINDS[line.kind].one;
  return (
    <>
      <header className={p.hero}>
        <Mark line={line} large />
        <h2>{line.name}</h2>
        <p>{[line.place, about].filter(Boolean).join(" · ")}</p>
        {contact && (contact.email || contact.phone) && (
          <div className={p.contacts}>
            {chat && (
              <a href={chat} target="_blank" rel="noopener noreferrer">
                <MessageCircle size={20} />
                WhatsApp
              </a>
            )}
            {contact.email && (
              <a href={`mailto:${contact.email}`}>
                <Mail size={20} />
                Email
              </a>
            )}
            {contact.phone && (
              <a href={`tel:${contact.phone.replace(/[^\d+]/g, "")}`}>
                <Phone size={20} />
                Ligar
              </a>
            )}
          </div>
        )}
      </header>

      <div className={s.steps} role="radiogroup" aria-label="Estado da reserva">
        {STEPS.map(({ key, label }, i) => (
          <button
            key={key}
            type="button"
            role="radio"
            aria-checked={now === key}
            data-past={i <= STEPS.findIndex((item) => item.key === now) || undefined}
            onClick={() => void change(key)}
          >
            <i aria-hidden>{now === key && <Check size={12} strokeWidth={3} />}</i>
            {label}
          </button>
        ))}
      </div>

      {line.outside ? (
        <p className={s.outside}>
          Cada peregrino paga o seu bilhete, por isso não entra nas contas.
        </p>
      ) : (
        <section className={p.balance}>
          <h3>{settled ? "Tudo pago" : line.total ? "Falta pagar" : "Ainda sem preço"}</h3>
          <p className={p.big}>
            <Count value={settled ? line.paid : line.left} format={price} />
          </p>
          <div className={p.track} data-all={settled || undefined} aria-hidden>
            <i style={{ width: `${line.total ? Math.min(100, (line.paid * 100) / line.total) : 0}%` }} />
          </div>
          {!settled && line.total > 0 && (
            <p className={p.note}>
              Pagos {price(line.paid)} de {price(line.total)}
            </p>
          )}
          {onPay && line.total > 0 && (
            <button type="button" className={s.more} onClick={onPay}>
              {settled ? "Corrigir o que foi pago fora do banco" : "Foi pago fora do banco"}
            </button>
          )}
        </section>
      )}

      {!line.outside && line.total > 0 && (
        <section>
          <Head title="Quando pagar">
            {line.kind === "hotel" ? (
              <button type="button" onClick={() => go({ name: "plan" })}>
                {line.stays.some((stay) => stay.installments.length) ? "Editar" : "Fazer plano"}
              </button>
            ) : (
              <button type="button" onClick={() => go({ name: "edit" })}>
                {line.cost?.dueDate ? "Editar" : "Pôr data"}
              </button>
            )}
          </Head>
          {line.plan.items.length ? (
            <ol className={p.plan}>
              {line.plan.items.map((item, i) => (
                <li
                  key={item.id}
                  data-state={
                    item.state === "paid"
                      ? "paid"
                      : item.state === "overdue"
                        ? "late"
                        : item === line.plan.next
                          ? "next"
                          : "ahead"
                  }
                  style={{ "--i": i } as React.CSSProperties}
                >
                  <i aria-hidden>{item.state === "paid" && <Check size={13} strokeWidth={3} />}</i>
                  <div>
                    <b>{item.label || `${i + 1}.º pagamento`}</b>
                    <span>
                      {item.state === "paid"
                        ? "Pago"
                        : item.state === "overdue"
                          ? `Em atraso desde ${day(item.dueDate)}`
                          : `Até ${day(item.dueDate)}`}
                      {item.paidPart > 0 && item.left > 0 && ` · faltam ${price(item.left)}`}
                    </span>
                  </div>
                  <strong>{price(item.amount)}</strong>
                </li>
              ))}
            </ol>
          ) : (
            <p className={p.note}>
              {settled ? "Já não falta nada." : "Sem data marcada. Com data, avisamos 7 dias antes."}
            </p>
          )}
        </section>
      )}

      {!line.outside && (
        <section>
          <Head title="Conta">
            {line.stays.length < 2 && (
              <button type="button" onClick={() => go({ name: "edit" })}>
                <Pencil size={15} />
                Editar
              </button>
            )}
          </Head>
          <Bill line={line} accounts={accounts} go={go} />
          <Origin line={line} accounts={accounts} />
        </section>
      )}

      {line.total > 0 && !line.outside && (
        <section>
          <Head title={line.agreement && !proforma ? "Pagamentos do banco" : "Proforma"}>
            {proforma && (
              <button type="button" onClick={() => go({ name: "proforma" })}>Corrigir</button>
            )}
          </Head>
          {line.agreement && <Agreement line={line} say={say} onChange={onChange} />}
          {!proforma && (
            <button
              type="button"
              className={s.offer}
              onClick={() => go({ name: line.stays.length > 1 ? "merge" : "proforma" })}
            >
              <FileText size={20} />
              <span>
                <b>Já tenho a proforma</b>
                <small>
                  {line.stays.length > 1
                    ? "Primeiro juntam-se as duas reservas numa só"
                    : "O total passa a ser o dela, e fica na Contabilidade"}
                </small>
              </span>
              <ChevronRight size={18} />
            </button>
          )}
        </section>
      )}

      {line.kind === "hotel" && (
        <section>
          <Head title="Outras propostas">
            <button type="button" onClick={() => go({ name: "quote" })}>
              <Plus size={16} />
              Nova
            </button>
          </Head>
          {quotes.length ? (
            <ul className={s.quotes}>
              {quotes.map((quote) => {
                const mine = quote.hotel.trim().toLowerCase() === line.name.trim().toLowerCase();
                const gap = Math.round(quoteTotal(quote, line.stays, accounts.roomMix) - line.total);
                return (
                  <li key={quote.id}>
                    <button type="button" onClick={() => go({ name: "quote", quote: quote.id })}>
                      <span>
                        <b>{quote.hotel}</b>
                        <small>
                          {price(quote.sharedPricePerPerson)} por noite
                          {quote.singlePricePerPerson > 0 && `, ${price(quote.singlePricePerPerson)} em individual`}
                        </small>
                      </span>
                      <em data-less={(!mine && gap < 0) || undefined}>
                        {mine
                          ? "Este hotel"
                          : quote.sharedPricePerPerson
                            ? gap === 0
                              ? "Igual"
                              : `${gap > 0 ? "+" : "−"}${euros(Math.abs(gap))}`
                            : ""}
                      </em>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className={p.note}>Guarde aqui os preços de outros hotéis para comparar.</p>
          )}
        </section>
      )}

      {(first?.optionUntil || first?.roomingListDue || contact?.name) && (
        <section>
          <h3>Detalhes</h3>
          <dl className={s.bill}>
            {contact?.name && <Item name="Contacto" value={contact.name} />}
            {first.optionUntil && <Item name="Opção guardada até" value={day(first.optionUntil)} />}
            {first.roomingListDue && <Item name="Enviar lista de quartos até" value={day(first.roomingListDue)} />}
          </dl>
        </section>
      )}
      {(notes.length > 0 || line.outside) && (
        <section>
          <Head title="Notas">
            <button type="button" onClick={() => go({ name: "edit" })}>
              <Pencil size={15} />
              Editar
            </button>
          </Head>
          <p className={s.notes}>{notes.length ? notes.join("\n") : "Sem notas."}</p>
        </section>
      )}
      <button type="button" className={p.remove} onClick={() => go({ name: "delete" })}>
        <Trash2 size={17} />
        Apagar {line.kind === "hotel" ? "hotel" : "da viagem"}
      </button>
    </>
  );
}

const Head = ({ title, children }: { title: string; children?: React.ReactNode }) => (
  <div className={s.head}>
    <h3>{title}</h3>
    {children}
  </div>
);
const Item = ({ name, value }: { name: string; value: string }) => (
  <div>
    <dt>{name}</dt>
    <dd>{value}</dd>
  </div>
);

/** Where the total comes from, line by line. */
function Bill({
  line,
  accounts,
  go,
}: {
  line: Line;
  accounts: LogisticsAccounts;
  go: (view: View) => void;
}) {
  if (line.stays.length > 1)
    return (
      <ul className={s.quotes}>
        {line.stays.map((stay) => {
          const cost = stayCostOf(stay, accounts.roomMix);
          return (
            <li key={stay.id}>
              <button type="button" onClick={() => go({ name: "edit", stay: stay.id })}>
                <span>
                  <b>{range(stay.checkIn, stay.checkOut)}</b>
                  <small>
                    {stay.board} · {price(stay.sharedPricePerNight)} por pessoa
                  </small>
                </span>
                <em>{price(cost.total)}</em>
                <Pencil size={15} aria-label="Editar" />
              </button>
            </li>
          );
        })}
        <li>
          <button type="button" onClick={() => go({ name: "merge" })}>
            <span>
              <b>Juntar numa só reserva</b>
              <small>O total fica igual</small>
            </span>
            <ChevronRight size={18} />
          </button>
        </li>
      </ul>
    );
  const beds = accounts.revenue.beds;
  const own = line.cost ? (
    <>
      <Item
        name={`${line.cost.pax ?? beds} × ${price(line.cost.unitPrice)}`}
        value={price((line.cost.pax ?? beds) * line.cost.unitPrice)}
      />
      {line.cost.discount > 0 && <Item name="Desconto" value={`−${price(line.cost.discount)}`} />}
    </>
  ) : (
    (() => {
      const [stay] = line.stays;
      const cost = stayCostOf(stay, accounts.roomMix);
      const shared = stay.paxShared ?? accounts.roomMix.shared;
      const single = stay.paxSingle ?? accounts.roomMix.single;
      const alone = stay.sharedPricePerNight + stay.singleSupplementPerNight;
      const nights = cost.nights === 1 ? "" : ` × ${nightsLabel(cost.nights)}`;
      return (
        <>
          {shared > 0 && (
            <Item
              name={`${shared} em partilhado × ${price(stay.sharedPricePerNight)}${nights}`}
              value={price(shared * stay.sharedPricePerNight * cost.nights)}
            />
          )}
          {single > 0 && (
            <Item name={`${single} em individual × ${price(alone)}${nights}`} value={price(single * alone * cost.nights)} />
          )}
          <Item
            name={stay.cityTaxPerPersonNight ? `Taxa turística, ${shared + single} × ${price(stay.cityTaxPerPersonNight)}${nights}` : "Taxa turística"}
            value={price(cost.cityTax)}
          />
          {cost.freeRooms > 0 && (
            <Item
              name={cost.freeRooms === 1 ? "1 pessoa grátis" : `${cost.freeRooms} pessoas grátis`}
              value={`−${price(cost.freeValue)}`}
            />
          )}
        </>
      );
    })()
  );
  const ours = line.cost
    ? costTotalOf({ ...line.cost, agreement: null }, beds)
    : stayCostOf(line.stays[0], accounts.roomMix).estimate;
  return (
    <>
      <dl className={s.bill}>
        {own}
        <div data-total>
          <dt>{proformaOf(line) ? "Pela nossa conta" : "Total"}</dt>
          <dd>{price(ours)}</dd>
        </div>
        {proformaOf(line) && (
          <div data-total>
            <dt>Pela proforma</dt>
            <dd>{price(line.total)}</dd>
          </div>
        )}
      </dl>
    </>
  );
}

/** Who gave the price and what it brings, once known. */
function Origin({ line, accounts }: { line: Line; accounts: LogisticsAccounts }) {
  const source = lineSource(line, unitsOf([line], accounts.roomMix));
  const has = new Set([...line.stays, ...(line.cost ? [line.cost] : [])].flatMap((row) => row.includes ?? []));
  const included = INCLUDES[line.kind].filter(({ key }) => has.has(key)).map(({ label }) => label);
  if (source === "none") return null;
  return (
    <p className={s.origin}>
      {SOURCES[source].label}
      {included.length > 0 && <span>Já inclui {included.join(", ").toLowerCase()}</span>}
    </p>
  );
}

/** What the accounting knows: the files and the bank payments. */
function Agreement({
  line,
  say,
  onChange,
}: {
  line: Line;
  say: (text: string) => void;
  onChange: () => Promise<unknown>;
}) {
  const { data, error, mutate } = useSWR<AgreementDetail>(
    agreements.url(line.agreement!.id),
    adminFetch,
    { shouldRetryOnError: false },
  );
  const [busy, setBusy] = useState(false);
  const run = async (work: () => Promise<unknown>, done: string) => {
    if (busy) return;
    setBusy(true);
    try {
      await work();
      say(done);
      await Promise.all([mutate(), onChange()]);
    } catch (problem) {
      say(problem instanceof Error ? problem.message : "Não foi possível concluir.");
    } finally {
      setBusy(false);
    }
  };
  if (!data)
    return <p className={p.note}>{error ? "Não foi possível ler os pagamentos." : "A abrir…"}</p>;
  const has = (kind: string) => data.documents.some((file) => file.kind === kind);
  return (
    <div className={s.agreement} aria-busy={busy}>
      <ul>
        {data.payments.map((payment) => (
          <li key={payment.id}>
            <span>
              <b>{price(Math.abs(payment.amount))}</b>
              <small>Banco, {day(payment.booking_date)}</small>
            </span>
            <button
              type="button"
              disabled={busy}
              aria-label={`Desligar o pagamento de ${price(Math.abs(payment.amount))}`}
              title="Desligar deste fornecedor"
              onClick={() => void run(() => agreements.unlink(payment.id), "Pagamento desligado")}
            >
              <Link2Off size={17} />
            </button>
          </li>
        ))}
        {data.agreement.paidOutsideBank > 0 && (
          <li>
            <span>
              <b>{price(data.agreement.paidOutsideBank)}</b>
              <small>Pago fora do banco</small>
            </span>
          </li>
        )}
        {data.documents.map((file) => (
          <li key={file.id}>
            {file.url ? (
              <a href={file.url} target="_blank" rel="noopener noreferrer">
                <FileText size={18} />
                {file.fileName || file.kind}
                <ExternalLink size={15} />
              </a>
            ) : (
              <span>{file.fileName || file.kind}</span>
            )}
          </li>
        ))}
      </ul>
      <div className={s.files}>
        {(["proforma", "fatura"] as const)
          // Without a proforma yet, its file goes in together with its total.
          .filter((kind) => !has(kind) && (kind === "fatura" || !line.agreement!.estimated))
          .map((kind) => (
            <label key={kind} data-busy={busy || undefined}>
              <Plus size={16} />
              {kind === "proforma" ? "Juntar proforma" : "Juntar fatura final"}
              <input
                type="file"
                accept="application/pdf,image/*"
                disabled={busy}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file)
                    void run(() => agreements.attach(line.agreement!.id, file, kind), "Ficheiro guardado");
                }}
              />
            </label>
          ))}
      </div>
    </div>
  );
}

function Proforma({
  line,
  id,
  onBusy,
  onCancel,
  onDone,
}: FormProps & { line: Line; id: string }) {
  const saved = line.agreement;
  const first = !saved || !!saved.estimated;
  const { data } = useSWR<AgreementDetail>(saved ? agreements.url(saved.id) : null, adminFetch, {
    shouldRetryOnError: false,
  });
  const { busy, error, setError, send } = useSend(onBusy);
  const [supplier, setSupplier] = useState(saved?.supplier || line.cost?.supplier || line.name);
  const [total, setTotal] = useState<number | null>(first ? null : saved!.total);
  const [outside, setOutside] = useState<number | null>(null);
  const [file, setFile] = useState<File | null>(null);
  // What was written here by hand must not vanish when the bank takes over.
  const apart = outside ?? (saved ? (data?.agreement.paidOutsideBank ?? 0) : line.paid);
  const waiting = !!saved && !data;
  const target = line.cost ? { costId: line.cost.id } : { hotelStayId: line.stays[0].id };
  return (
    <form
      className={`${p.form} ${s.form}`}
      onSubmit={(e) => {
        e.preventDefault();
        if (!supplier.trim()) return setError("Escreva o fornecedor.");
        if (!total) return setError("Escreva o total da proforma.");
        const fromBank = saved ? line.paid - (saved.outside ?? 0) : 0;
        if (apart + fromBank > total + 0.01) return setError("O que já foi pago não pode passar do total.");
        let missing = "";
        void send(
          async () => {
            const values = { supplier: supplier.trim(), totalAmount: total, paidOutsideBank: apart, ...target };
            if (saved) await agreements.change(saved.id, { ...values, description: data!.agreement.description });
            const made = saved ?? (await agreements.create({ ...values, pilgrimageId: id }));
            // The agreement stands even when the file fails; it can go in later.
            if (file)
              await agreements.attach(made.id, file, "proforma").catch((problem) => {
                missing = problem instanceof Error ? problem.message : "Tente outra vez.";
              });
          },
          () => onDone(missing ? `Guardado, mas sem o ficheiro. ${missing}` : "Proforma guardada"),
        );
      }}
    >
      <h2>{first ? "Proforma" : "Corrigir proforma"}</h2>
      <p>O total da proforma passa a ser o que conta, em vez da nossa conta de {price(line.total)}.</p>
      <fieldset disabled={busy || waiting}>
        <Words label="Fornecedor" value={supplier} onChange={setSupplier} />
        <Num label="Total da proforma" unit="€" value={total} onChange={setTotal} />
        <Num
          label="Já pago fora do banco"
          unit="€"
          value={apart}
          onChange={(value) => setOutside(value ?? 0)}
          hint="Em dinheiro ou por outra conta. O que sai do banco liga-se depois."
        />
        {first && (
          <label className={s.file}>
            <FileText size={20} />
            <span>{file ? file.name : "Juntar o ficheiro, PDF ou foto"}</span>
            <input type="file" accept="application/pdf,image/*" onChange={(e) => setFile(e.target.files?.[0] || null)} />
          </label>
        )}
      </fieldset>
      <Problem>{error}</Problem>
      <Actions busy={busy} disabled={waiting} onCancel={onCancel}>Guardar</Actions>
      {!first && data && !data.payments.length && (
        <Remove
          label="Retirar a proforma"
          busy={busy}
          onRemove={() => void send(() => agreements.cancel(saved!.id), () => onDone("Proforma retirada"))}
        />
      )}
    </form>
  );
}

function Merge({ line, api, onBusy, onCancel, onDone }: FormProps & { line: Line }) {
  const { busy, error, send } = useSend(onBusy);
  // The one with payments or proforma in the accounting has to be the one that stays.
  const keep = line.stays.find((stay) => stay.agreement) ?? line.stays[0];
  const rest = line.stays.filter((stay) => stay !== keep);
  const boards = [...new Set(line.stays.map((stay) => stay.board))];
  return (
    <form
      className={p.form}
      onSubmit={(e) => {
        e.preventDefault();
        void send(
          async () => {
            // The payments written on the others move to the one that stays.
            const paid = rest.reduce((sum, stay) => sum + stay.paidAmount, 0);
            for (const stay of rest) await api.merge(keep.id, stay.id);
            if (paid && keep.agreement) await api.bank.outside(keep.agreement.id, (keep.agreement.outside ?? 0) + paid);
            else if (paid) await api.stays.change(keep.id, { paid_amount: line.paid });
          },
          () => onDone("Ficaram numa só reserva"),
        );
      }}
    >
      <h2>Juntar numa só reserva?</h2>
      <p>
        O {line.name} fica com uma reserva de {range(line.from, line.to)}. O total não muda, {price(line.total)}: o preço por noite passa a ser a média.
        {boards.length > 1 && ` O regime fica «${keep.board}», e os dois regimes ficam escritos nas notas.`}
      </p>
      <Problem>{error}</Problem>
      <Actions busy={busy} onCancel={onCancel}>Juntar</Actions>
    </form>
  );
}

function Delete({ line, api, onBusy, onCancel, onDone }: FormProps & { line: Line }) {
  const { busy, error, send } = useSend(onBusy);
  return (
    <form
      className={p.form}
      onSubmit={(e) => {
        e.preventDefault();
        void send(
          async () => {
            if (line.cost) await api.costs.remove(line.cost.id);
            else for (const stay of line.stays) await api.stays.remove(stay.id);
          },
          () => onDone(""),
        );
      }}
    >
      <h2>Apagar {line.name}?</h2>
      <p>
        {line.agreement
          ? line.agreement.estimated
            ? "Tem pagamentos do banco ligados. Desligue-os primeiro e depois já pode apagar."
            : "Tem uma proforma na Contabilidade. Retire-a primeiro e depois já pode apagar."
          : `Sai da viagem e das contas${line.total ? `, menos ${price(line.total)}` : ""}. Não é possível recuperar.`}
      </p>
      <Problem>{error}</Problem>
      <Actions busy={busy} danger disabled={!!line.agreement} onCancel={onCancel}>Apagar</Actions>
    </form>
  );
}
