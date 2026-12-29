"use client";
import { useDeferredValue, useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  Bus,
  Check,
  Download,
  LoaderCircle,
  MessageCircle,
  Pencil,
  PhoneOff,
  Search,
  Utensils,
  X,
} from "lucide-react";
import useSWR from "swr";
import { toast } from "sonner";
import type { AdminPilgrimage } from "../../../lib/admin-pilgrimages";
import { adminDownload, adminFetch } from "../../../lib/admin-fetch";
import { normalize } from "../pilgrimages/list";
import { CheckinData, type CheckinAnswers } from "./CheckinData";
import { Face } from "./Face";
import type { Guest } from "../../../lib/pilgrimage-guests";
import { EditGuest } from "./AddPerson";
import { guestInitials, type GuestList } from "./Guests";
import { nameless, team, type SeatUse } from "./order";
import {
  firstName,
  flightLabel,
  initials,
  properName,
  roomLabel,
  travellers,
  whatsapp,
  type Entry,
  type Traveller,
} from "./model";
import s from "./trip.module.css";
import t from "./travellers.module.css";

type Pick = { part: "room" | "flight" | "food" | "phone"; value: string };
const same = (a: Pick | null, b: Pick) =>
  a?.part === b.part && a.value === b.value;
const holds = (person: Traveller, pick: Pick | null) =>
  !pick ||
  (pick.part === "room"
    ? (person.room_type || "") === pick.value
    : pick.part === "flight"
      ? (person.flight_option || "none") === pick.value
      : pick.part === "food"
        ? person.food.status === pick.value
        : !person.phone?.trim());

const count = <T,>(list: T[], of: (person: T) => string) => {
  const found = new Map<string, number>();
  for (const person of list)
    found.set(of(person), (found.get(of(person)) || 0) + 1);
  return [...found].sort((a, b) => b[1] - a[1]);
};

/** One part of the group: each line is a filter, and its bar shows how many. */
function Facet({
  title,
  total,
  lines,
  pick,
  onPick,
}: {
  title: string;
  total: number;
  lines: { pick: Pick; label: string; count: number }[];
  pick: Pick | null;
  onPick: (pick: Pick | null) => void;
}) {
  return (
    <section>
      <h2>{title}</h2>
      {lines.map((line, i) => (
        <button
          key={line.pick.value}
          type="button"
          aria-pressed={same(pick, line.pick)}
          style={{ "--i": i } as React.CSSProperties}
          onClick={() => onPick(same(pick, line.pick) ? null : line.pick)}
        >
          <span>{line.label}</span>
          <b>{line.count}</b>
          <i aria-hidden>
            <i style={{ width: `${(line.count * 100) / (total || 1)}%` }} />
          </i>
        </button>
      ))}
    </section>
  );
}

function Person({ person, onOpen }: { person: Traveller; onOpen: () => void }) {
  const chat = whatsapp(person.phone, `Olá, ${firstName(person.name)}!`);
  const others = person.entry.people.length - 1;
  return (
    <div className={t.person}>
      <button type="button" className={s.open} onClick={onOpen}>
        <span className="sr-only">Abrir {person.name}</span>
      </button>
      <Face people={[person]} initials={initials(person.name)} />
      <div className={s.who}>
        <h4>{person.name}</h4>
        <p>
          {others > 0
            ? `Com ${others === 1 ? "mais 1 pessoa" : `mais ${others} pessoas`}`
            : "Inscrição individual"}
        </p>
      </div>
      <p className={t.stay}>
        <b>{roomLabel(person.room_type)}</b>
        <span>{flightLabel(person.flight_option)}</span>
      </p>
      <p className={t.food} data-status={person.food.status}>
        {person.food.status === "declared" && <Utensils size={17} />}
        <span>
          {person.food.status === "declared"
            ? person.food.details
            : person.food.status === "none"
              ? "Sem alergias"
              : "Alergias por responder"}
        </span>
      </p>
      {chat ? (
        <a
          href={chat}
          target="_blank"
          rel="noopener noreferrer"
          className={s.chat}
          aria-label={`WhatsApp de ${person.name}`}
        >
          <MessageCircle size={19} />
        </a>
      ) : (
        <span className={t.none} title="Sem telefone">
          <PhoneOff size={17} aria-label="Sem telefone" />
        </span>
      )}
    </div>
  );
}

/** Priest, driver, organisers: what they do takes the place of the booking. */
function Member({ person, onOpen }: { person: Guest; onOpen: () => void }) {
  const missing = nameless(person);
  return (
    <div className={t.person}>
      <button type="button" className={s.open} onClick={onOpen}>
        <span className="sr-only">Mudar {person.name}</span>
      </button>
      <span className={s.face} aria-hidden>
        {guestInitials(person)}
      </span>
      <div className={s.who}>
        <h4>{properName(person.name)}</h4>
        {!missing && <p>{person.role || "Sem função escrita"}</p>}
      </div>
      <p className={t.stay}>
        <b>{roomLabel(person.room)}</b>
        <span>Sem inscrição</span>
      </p>
      <p className={t.food}>{missing && <span>Falta escrever o nome</span>}</p>
      <span className={t.none}>
        <Pencil size={17} aria-hidden />
      </span>
    </div>
  );
}

export function Travellers({
  trip,
  entries,
  start,
  onOpen,
  onBoarding,
  onSite,
  use,
  guests,
  onGuests,
}: {
  trip: AdminPilgrimage;
  entries: Entry[];
  /** The tab an older link asked for. */
  start: string | null;
  onOpen: (booking: string, person: string) => void;
  onBoarding: () => void;
  onSite: () => void;
  use: SeatUse;
  /** The team travels too, without a booking, a flight or answers of its own. */
  guests: GuestList;
  onGuests: () => void;
}) {
  const still = useReducedMotion();
  const [view, setView] = useState<"people" | "checkin">(
    start === "checkin_data" ? "checkin" : "people",
  );
  const [pick, setPick] = useState<Pick | null>(
    start === "dietary" ? { part: "food", value: "declared" } : null,
  );
  const [query, setQuery] = useState("");
  const typed = useDeferredValue(query.trim());
  const [saving, setSaving] = useState(false);
  const answers = useSWR<CheckinAnswers>(
    `/api/admin/pilgrimages/${trip.id}/checkin-data`,
    adminFetch,
    { shouldRetryOnError: false, revalidateOnFocus: true },
  );

  const people = useMemo(() => travellers(entries), [entries]);
  const shown = people.filter(
    (person) =>
      holds(person, pick) &&
      normalize(typed)
        .split(" ")
        .every((word) =>
          normalize(
            `${person.name} ${person.food.details} ${person.phone || ""} ${person.email || ""}`,
          ).includes(word),
        ),
  );
  const everyone = guests.data?.people || [];
  const all = people.length + everyone.length;
  const members = team(
    everyone.filter(
      (person) =>
        // They have a room, but nobody asked them about flights or allergies.
        (!pick ||
          (pick.part === "room" && (person.room || "") === pick.value)) &&
        normalize(typed)
          .split(" ")
          .every((word) =>
            normalize(`${person.name} ${person.role || ""}`).includes(word),
          ),
    ),
  );
  const [editing, setEditing] = useState<Guest | null>(null);
  const food = (status: string) =>
    people.filter((person) => person.food.status === status).length;
  const silent = people.filter((person) => !person.phone?.trim()).length;
  const lines = (
    part: Pick["part"],
    of: (person: Traveller) => string,
    label: (value: string) => string,
  ) =>
    count(people, of).map(([value, n]) => ({
      pick: { part, value },
      label: label(value),
      count: n,
    }));

  const hotels = async () => {
    setSaving(true);
    try {
      await adminDownload(
        `/api/admin/pilgrimages/${trip.id}/dietary?format=csv`,
        "alergias-alimentares.csv",
      );
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Não foi possível exportar.",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <div className={t.facets}>
        <Facet
          title="Quartos"
          total={all}
          pick={view === "people" ? pick : null}
          onPick={(next) => {
            setView("people");
            setPick(next);
          }}
          lines={count(
            [
              ...people.map((person) => person.room_type || ""),
              ...everyone.map((person) => person.room || ""),
            ],
            (room) => room,
          ).map(([value, n]) => ({
            pick: { part: "room" as const, value },
            label: roomLabel(value),
            count: n,
          }))}
        />
        <Facet
          title="Voos"
          total={people.length}
          pick={view === "people" ? pick : null}
          onPick={(next) => {
            setView("people");
            setPick(next);
          }}
          lines={lines(
            "flight",
            (p) => p.flight_option || "none",
            (value) =>
              flightLabel(value).replace(/^Voo (.)/, (_, a) => a.toUpperCase()),
          )}
        />
        <Facet
          title="A confirmar"
          total={people.length}
          pick={view === "people" ? pick : null}
          onPick={(next) => {
            setView("people");
            setPick(next);
          }}
          lines={[
            {
              pick: { part: "food" as const, value: "declared" },
              label: "Com alergias",
              count: food("declared"),
            },
            {
              pick: { part: "food" as const, value: "pending" },
              label: "Alergias por responder",
              count: food("pending"),
            },
            {
              pick: { part: "phone" as const, value: "none" },
              label: "Sem telefone",
              count: silent,
            },
          ]}
        />
      </div>

      <div className={s.bar}>
        <div className={s.pills} role="group" aria-label="O que mostrar">
          <button
            type="button"
            aria-pressed={view === "people"}
            onClick={() => {
              setView("people");
              setPick(null);
            }}
          >
            Pessoas <span>{all}</span>
          </button>
          <button
            type="button"
            aria-pressed={view === "checkin"}
            onClick={() => setView("checkin")}
          >
            Dados de check-in{" "}
            <span>{answers.data?.submissions.length ?? ""}</span>
          </button>
        </div>
        <label className={s.find}>
          <Search size={18} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === "Escape" && setQuery("")}
            placeholder={
              view === "people" ? "Nome ou alergia" : "Nome ou documento"
            }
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
          className={t.board}
          onClick={onBoarding}
          aria-label="Embarque"
        >
          <Bus size={18} />
          <span>Embarque</span>
        </button>
      </div>

      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={view}
          initial={still ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, transition: { duration: 0.09 } }}
          transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
        >
          {view === "checkin" ? (
            <CheckinData
              trip={trip}
              query={typed}
              answers={answers.data}
              failed={!!answers.error}
              onRetry={() => void answers.mutate()}
              onSite={onSite}
            />
          ) : (
            <section className={s.group}>
              {pick?.part === "food" && pick.value === "declared" && (
                <div className={t.hotels}>
                  <p>
                    Lista para os hotéis e restaurantes, com nome e alergia de
                    cada pessoa.
                  </p>
                  <button
                    type="button"
                    onClick={() => void hotels()}
                    disabled={saving || !food("declared")}
                  >
                    {saving ? (
                      <LoaderCircle size={17} className={t.spin} />
                    ) : (
                      <Download size={17} />
                    )}
                    Exportar para Excel
                  </button>
                </div>
              )}
              {members.map(({ title, items }) => (
                <div key={title} className={t.team}>
                  <h3>
                    {title} <span>{items.length}</span>
                  </h3>
                  <ul>
                    {items.map((person) => (
                      <li key={person.id}>
                        <Member
                          person={person}
                          onOpen={() => setEditing(person)}
                        />
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
              {!pick && !typed && use.unnamed > 0 && (
                <p className={t.unnamed}>
                  {use.unnamed === 1
                    ? "Há mais 1 lugar ocupado sem nome."
                    : `Há mais ${use.unnamed} lugares ocupados sem nome.`}{" "}
                  <button type="button" onClick={onGuests}>
                    Dizer de quem são
                  </button>
                </p>
              )}
              {members.length > 0 && shown.length > 0 && (
                <h3>
                  Peregrinos <span>{shown.length}</span>
                </h3>
              )}
              {shown.length ? (
                <ul key={pick ? pick.part + pick.value : "all"}>
                  {shown.map((person, i) => (
                    <li
                      key={person.id}
                      style={{ "--i": Math.min(i, 12) } as React.CSSProperties}
                    >
                      <Person
                        person={person}
                        onOpen={() => onOpen(person.entry.id, person.id)}
                      />
                    </li>
                  ))}
                </ul>
              ) : members.length > 0 ? null : (
                <p role="status" className={s.empty}>
                  {typed ? (
                    `Ninguém com «${typed}».`
                  ) : all ? (
                    <>
                      <Check size={22} className={t.fine} />
                      Ninguém nesta lista.
                    </>
                  ) : (
                    "Ainda não há viajantes."
                  )}
                </p>
              )}
            </section>
          )}
        </motion.div>
      </AnimatePresence>
      <EditGuest
        person={editing}
        trip={trip}
        entries={entries}
        use={use}
        guests={guests}
        onClose={() => setEditing(null)}
      />
    </>
  );
}
