"use client";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { Menu, MenuButton, MenuItem, MenuItems } from "@headlessui/react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  Check,
  ChevronDown,
  Clock3,
  Download,
  FileCheck2,
  Hourglass,
  Mail,
  MessageCircle,
  StickyNote,
  Search,
  SlidersHorizontal,
  Trash2,
  TriangleAlert,
  UserPlus,
  X,
  type LucideIcon,
} from "lucide-react";
import type { AdminPilgrimage } from "../../../lib/admin-pilgrimages";
import { toast } from "sonner";
import { saveFile } from "../../../lib/admin-fetch";
import { civilDay } from "../../../lib/admin-dashboard/model";
import { dayTitle, euros } from "../dashboard/format";
import { normalize, shortTitle } from "../pilgrimages/list";
import menu from "../pilgrimages/pilgrimages.module.css";
import { useNotes } from "./Note";
import {
  bookingsCsv,
  initials,
  matches,
  properName,
  roomsLabel,
  search,
  whatsapp,
  type Entry,
  type Filter,
  type WaitlistEntry,
} from "./model";
import { reminder } from "./messages";
import {
  arrange,
  choices,
  fits,
  people as peopleText,
  isNew,
  madeWhen,
  ORDERS,
  type ListView,
  type Order,
  type SeatUse,
} from "./order";
import { AddPerson } from "./AddPerson";
import { Guests, type Asked, type GuestList } from "./Guests";
import { Overview } from "./Overview";
import { Panel } from "./Panel";
import { Ring } from "./Ring";
import g from "./guests.module.css";
import s from "./trip.module.css";

const NAMES: Record<string, string> = {
  all: "Com inscrição",
  late: "Em atraso",
  fee: "Falta a taxa",
  receipt: "Comprovativos",
  paid: "Tudo pago",
  waitlist: "Em espera",
  guests: "Sem inscrição",
  cancelled: "Canceladas",
};
export const dayOf = (day: string) => dayTitle(day, "0000-00-00");

/** One sentence says where the booking stands. */
export function status(entry: Entry): {
  Icon: LucideIcon;
  title: string;
  detail?: string;
} {
  const { next } = entry;
  if (entry.kind === "cancelled") return { Icon: X, title: "Cancelada" };
  if (entry.kind === "receipt")
    return {
      Icon: FileCheck2,
      title:
        entry.receipts.length > 1
          ? `${entry.receipts.length} comprovativos por validar`
          : "Comprovativo por validar",
    };
  if (entry.kind === "paid") return { Icon: Check, title: "Tudo pago" };
  if (entry.late)
    return {
      Icon: TriangleAlert,
      title: `${euros(entry.late.amount)} em atraso`,
      detail: `desde ${dayOf(entry.late.since)}`,
    };
  // A booking offered by the team: nothing was ever asked.
  if (!entry.total) return { Icon: Check, title: "Não paga" };
  if (!next) return { Icon: Clock3, title: `Faltam ${euros(entry.owed)}` };
  return {
    Icon: next.key === "deposit" ? Hourglass : Clock3,
    title: `${euros(next.missing)}${next.key === "deposit" ? " de taxa" : ""}`,
    detail: next.due ? `até ${dayOf(next.due)}` : undefined,
  };
}

function Row({
  entry,
  trip,
  note,
  order,
  today,
  onOpen,
}: {
  entry: Entry;
  trip: AdminPilgrimage;
  order: Order;
  today: string;
  /** What the team wrote down about this booking. */
  note: string;
  onOpen: () => void;
}) {
  const { Icon, title, detail } = status(entry);
  const chat = whatsapp(entry.phone, reminder(entry, trip));
  const people = entry.people.length;
  const rooms = roomsLabel(entry.people);
  return (
    <div className={s.row} data-kind={entry.kind}>
      <button type="button" className={s.open} onClick={onOpen}>
        <span className="sr-only">Abrir reserva de {entry.title}</span>
      </button>
      <Ring entry={entry} />
      <div className={s.who}>
        <h4>
          {entry.title}
          {/* By date, the group already says it is new. */}
          {order !== "recentes" &&
            entry.kind !== "cancelled" &&
            isNew(entry, today) && <em>Nova</em>}
          {note && (
            <span title={note}>
              <StickyNote size={15} aria-label="Tem nota interna" />
            </span>
          )}
        </h4>
        <p>
          {order === "recentes" && (
            <time dateTime={entry.booking.created_at}>
              {madeWhen(entry, today)}
            </time>
          )}
          <span>
            {people === 1 ? "1 pessoa" : `${people} pessoas`}
            {rooms && ` · ${rooms}`}
          </span>
        </p>
      </div>
      <div className={s.state} data-late={!!entry.late || undefined}>
        <Icon size={18} />
        <p>
          <b>{title}</b>
          {detail && <span> {detail}</span>}
        </p>
      </div>
      <p className={s.sum}>
        {order === "divida" && entry.owed > 0 ? (
          <>
            <b>{euros(entry.owed)}</b>
            <span>por pagar</span>
          </>
        ) : (
          <>
            <b>{euros(entry.paid)}</b>
            <span>de {euros(entry.total)}</span>
          </>
        )}
      </p>
      {chat && entry.kind !== "cancelled" ? (
        <a
          href={chat}
          target="_blank"
          rel="noopener noreferrer"
          className={s.chat}
          aria-label={`WhatsApp de ${entry.title}`}
          title="Escrever no WhatsApp"
        >
          <MessageCircle size={19} />
        </a>
      ) : (
        <span />
      )}
    </div>
  );
}

function Waiting({
  people,
  onRemove,
}: {
  people: WaitlistEntry[];
  onRemove: (person: WaitlistEntry) => void;
}) {
  return (
    <ul>
      {people.map((person) => {
        const chat = whatsapp(person.phone);
        return (
          <li key={person.id} className={s.wait}>
            <span className={s.face} aria-hidden>
              {initials(person.full_name)}
            </span>
            <div className={s.who}>
              <h4>{properName(person.full_name)}</h4>
              <p>
                {person.status === "converted"
                  ? "Já se inscreveu"
                  : `Desde ${dayOf(person.created_at.slice(0, 10))}`}
              </p>
            </div>
            {person.notes && <p className={s.notes}>{person.notes}</p>}
            <div className={s.acts}>
              {chat && (
                <a
                  href={chat}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={s.chat}
                  aria-label={`WhatsApp de ${person.full_name}`}
                >
                  <MessageCircle size={19} />
                </a>
              )}
              <a
                href={`mailto:${person.email}`}
                className={s.chat}
                aria-label={`Email de ${person.full_name}`}
              >
                <Mail size={19} />
              </a>
              <button
                type="button"
                className={s.chat}
                aria-label={`Tirar ${person.full_name} da lista de espera`}
                onClick={() => onRemove(person)}
              >
                <Trash2 size={18} />
              </button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/** One choice of a menu, with a tick on the one in use. */
function Choice({
  label,
  count,
  chosen,
  onChoose,
}: {
  label: string;
  count?: number;
  chosen: boolean;
  onChoose: () => void;
}) {
  return (
    <MenuItem>
      <button
        type="button"
        data-chosen={chosen || undefined}
        className={s.choice}
        onClick={onChoose}
      >
        <span>
          {label}
          {chosen && <span className="sr-only">, escolhido</span>}
        </span>
        {chosen ? (
          <Check size={17} />
        ) : (
          count !== undefined && <small>{count}</small>
        )}
      </button>
    </MenuItem>
  );
}

export function Bookings({
  trip,
  entries,
  waitlist,
  view,
  use,
  guests,
  onView,
  onOpen,
  onRemove,
  onSite,
}: {
  trip: AdminPilgrimage;
  entries: Entry[];
  waitlist: WaitlistEntry[];
  /** Order and filters, as they are in the address. */
  view: ListView;
  onView: (change: Partial<ListView>) => void;
  use: SeatUse;
  guests: GuestList;
  onOpen: (id: string, among: string[]) => void;
  onRemove: (person: WaitlistEntry) => void;
  /** The page of the site, where the seats and the state are changed. */
  onSite: () => void;
}) {
  const still = useReducedMotion();
  const notes = useNotes(trip.id);
  const { filter, order } = view;
  const setFilter = (filter: Filter) => onView({ filter });
  const goTo = (filter: Filter) => {
    setFilter(filter);
    bar.current?.scrollIntoView({ block: "start" });
  };
  const [asked, setAsked] = useState<Asked | null>(null);
  const [opened, setOpened] = useState(0);
  const [locked, setLocked] = useState(false);
  const ask = (next: Asked) => {
    setOpened((n) => n + 1);
    setAsked(next);
  };
  const today = civilDay(new Date());
  const bar = useRef<HTMLDivElement>(null);
  const pillRow = useRef<HTMLDivElement>(null);
  // On a phone the chosen filter can be out of sight.
  useEffect(() => {
    const row = pillRow.current;
    const chosen = row?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!row || !chosen) return;
    const gap =
      chosen.getBoundingClientRect().left - row.getBoundingClientRect().left;
    row.scrollLeft += gap - (row.clientWidth - chosen.offsetWidth) / 2;
  }, [filter]);
  const [query, setQuery] = useState("");
  const typed = useDeferredValue(query.trim());

  const options = useMemo(() => choices(entries), [entries]);
  // An old link can ask for a room or a country that nobody has any more.
  const room = options.rooms.find(({ key }) => key === view.room);
  const country = options.countries.find(({ key }) => key === view.country);
  const narrowed = useMemo(
    () =>
      entries.filter((entry) =>
        fits(entry, { room: room?.key || "", country: country?.key || "" }),
      ),
    [entries, room?.key, country?.key],
  );
  const counts = useMemo(
    () =>
      (["all", "late", "fee", "receipt", "paid", "cancelled"] as const).map(
        (key) => ({
          key: key as Filter,
          count: narrowed.filter(
            (entry) =>
              matches(entry, key) &&
              (key !== "all" || entry.kind !== "cancelled"),
          ).length,
        }),
      ),
    [narrowed],
  );
  const pills = [
    ...counts.slice(0, 5),
    { key: "guests" as Filter, count: use.outside },
    { key: "waitlist" as Filter, count: waitlist.length },
    counts[5],
  ].filter(
    ({ key, count }) =>
      key === "all" || key === "guests" || count > 0 || key === filter,
  );
  const month = filter.startsWith("due:");
  const shown = useMemo(
    () =>
      narrowed.filter(
        (entry) =>
          matches(entry, filter) &&
          // Who gave up has a place of its own, but can still be searched for.
          (filter !== "all" || !!typed || entry.kind !== "cancelled") &&
          search(entry, typed),
      ),
    [narrowed, filter, typed],
  );
  const has = (text: string) =>
    normalize(typed)
      .split(" ")
      .every((word) => normalize(text).includes(word));
  const waiting = waitlist.filter((person) =>
    has(`${person.full_name} ${person.email} ${person.phone || ""}`),
  );
  const without = (guests.data?.people || []).filter((person) =>
    has(`${person.name} ${person.role || ""}`),
  );
  // Looking for the priest or the driver finds them too.
  const also = filter === "all" && typed ? without : [];
  const groups = useMemo(
    () => arrange(shown, order, today),
    [shown, order, today],
  );
  // One group with the name of the filter above it says nothing.
  const titled =
    order === "tratar"
      ? filter === "all" || month
      : groups.length > 1 ||
        (order !== "nome" && groups[0]?.title !== NAMES[filter]);
  const travelling = shown.reduce((all, { people }) => all + people.length, 0);
  const picked = [room, country].flatMap((option) => option ?? []);
  const among = groups.flatMap((group) => group.items.map((entry) => entry.id));
  const empty =
    filter === "waitlist"
      ? !waiting.length
      : filter !== "guests" && !shown.length && !also.length;

  return (
    <>
      <Overview
        use={use}
        guests={guests}
        entries={entries}
        filter={filter}
        onFilter={setFilter}
        onSeats={goTo}
      />
      <div ref={bar} className={s.bar}>
        <div
          ref={pillRow}
          className={s.pills}
          role="group"
          aria-label="Filtrar reservas"
        >
          {pills.map(({ key, count }) => (
            <button
              key={key}
              type="button"
              aria-pressed={filter === key || (month && key === "all")}
              data-late={key === "late" || undefined}
              data-apart={key === "guests" || undefined}
              onClick={() => setFilter(key)}
            >
              {NAMES[key]}
              <span>{count}</span>
            </button>
          ))}
        </div>
        <label className={s.find}>
          <Search size={18} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === "Escape" && setQuery("")}
            placeholder="Nome, email ou telefone"
            aria-label="Procurar pessoa"
          />
          {query && (
            <button
              type="button"
              aria-label="Limpar"
              onClick={() => setQuery("")}
            >
              <X size={16} />
            </button>
          )}
        </label>
        <button
          type="button"
          className={s.round}
          aria-label="Exportar reservas para Excel"
          title="Exportar para Excel"
          disabled={!entries.length}
          onClick={() =>
            saveFile(
              new Blob([bookingsCsv(entries)], {
                type: "text/csv;charset=utf-8",
              }),
              `reservas-${trip.slug || trip.id.slice(0, 8)}.csv`,
            )
          }
        >
          <Download size={19} />
        </button>
        <button
          type="button"
          className={g.add}
          aria-label="Juntar pessoa"
          onClick={() => ask({})}
        >
          <UserPlus size={18} />
          Juntar<span> pessoa</span>
        </button>
      </div>

      {filter !== "waitlist" && filter !== "guests" && entries.length > 0 && (
        <div className={s.sort}>
          <p role="status">
            {shown.length === 1 ? "1 inscrição" : `${shown.length} inscrições`}
            {travelling > shown.length && ` · ${peopleText(travelling)}`}
          </p>
          {picked.map((option) => (
            <button
              key={option.key}
              type="button"
              className={s.picked}
              aria-label={`Tirar o filtro ${option.label}`}
              onClick={() =>
                onView(option === room ? { room: "" } : { country: "" })
              }
            >
              <span>{option.label}</span>
              <X size={14} />
            </button>
          ))}
          <div className={s.orders}>
            <Menu>
              <MenuButton
                className={s.by}
                aria-label="Filtrar por quarto ou país"
              >
                <SlidersHorizontal size={16} />
                <span>Filtrar</span>
              </MenuButton>
              <MenuItems
                anchor="bottom end"
                transition
                className={`${menu.menu} ${s.choices}`}
              >
                <h4>Quarto</h4>
                {options.rooms.map(({ key, label, count }) => (
                  <Choice
                    key={key}
                    label={label}
                    count={count}
                    chosen={room?.key === key}
                    onChoose={() =>
                      onView({ room: room?.key === key ? "" : key })
                    }
                  />
                ))}
                <hr />
                <h4>País</h4>
                {options.countries.map(({ key, label, count }) => (
                  <Choice
                    key={key}
                    label={label}
                    count={count}
                    chosen={country?.key === key}
                    onChoose={() =>
                      onView({ country: country?.key === key ? "" : key })
                    }
                  />
                ))}
              </MenuItems>
            </Menu>
            <Menu>
              <MenuButton
                className={s.by}
                aria-label={`Ordenar: ${ORDERS.find(({ key }) => key === order)!.label}`}
              >
                <span>{ORDERS.find(({ key }) => key === order)!.label}</span>
                <ChevronDown size={16} />
              </MenuButton>
              <MenuItems
                anchor="bottom end"
                transition
                className={`${menu.menu} ${s.choices}`}
              >
                {ORDERS.map(({ key, label }) => (
                  <Choice
                    key={key}
                    label={label}
                    chosen={order === key}
                    onChoose={() => onView({ order: key })}
                  />
                ))}
              </MenuItems>
            </Menu>
          </div>
        </div>
      )}

      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={[filter, order, room?.key, country?.key].join()}
          initial={still ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, transition: { duration: 0.09 } }}
          transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
        >
          {empty ? (
            <p role="status" className={s.empty}>
              {typed
                ? `Ninguém com «${typed}».`
                : entries.length
                  ? "Não há inscrições aqui."
                  : `Ainda ninguém se inscreveu em ${shortTitle(trip.title)}.`}
            </p>
          ) : filter === "waitlist" ? (
            <Waiting people={waiting} onRemove={onRemove} />
          ) : filter === "guests" ? (
            <Guests shown={without} use={use} guests={guests} onAsk={ask} />
          ) : (
            <>
              {groups.map((group) => (
                <section key={group.title} className={s.group}>
                  {titled && (
                    <h3>
                      {group.title} <span>{group.items.length}</span>
                    </h3>
                  )}
                  <ul>
                    {group.items.map((entry, i) => (
                      <li
                        key={entry.id}
                        style={
                          { "--i": Math.min(i, 12) } as React.CSSProperties
                        }
                      >
                        <Row
                          entry={entry}
                          trip={trip}
                          order={order}
                          today={today}
                          note={notes.of(entry)}
                          onOpen={() => onOpen(entry.id, among)}
                        />
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
              {also.length > 0 && (
                <Guests
                  shown={also}
                  use={use}
                  guests={guests}
                  onAsk={ask}
                  found
                />
              )}
            </>
          )}
        </motion.div>
      </AnimatePresence>

      <Panel
        open={!!asked}
        label={asked?.person ? "Mudar pessoa" : "Juntar pessoa"}
        locked={locked}
        onClose={() => setAsked(null)}
      >
        {asked && (
          <AddPerson
            key={opened}
            asked={asked}
            start={filter === "guests" ? "guest" : null}
            trip={trip}
            entries={entries}
            waiting={waitlist.length}
            use={use}
            guests={guests}
            onBusy={setLocked}
            onClose={() => setAsked(null)}
            onAdded={(name) => {
              setAsked(null);
              setQuery("");
              goTo("guests");
              toast.success(`${name} vai na viagem, sem inscrição.`);
            }}
            onWaitlist={() => {
              setAsked(null);
              goTo("waitlist");
            }}
            onSite={onSite}
          />
        )}
      </Panel>
    </>
  );
}
