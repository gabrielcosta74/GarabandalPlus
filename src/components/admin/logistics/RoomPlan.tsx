"use client";
import { useMemo, useRef, useState } from "react";
import { Menu, MenuButton, MenuItem, MenuItems } from "@headlessui/react";
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from "framer-motion";
import {
  Clock3,
  Ellipsis,
  ListChecks,
  LoaderCircle,
  Plus,
  Search,
  TriangleAlert,
  Utensils,
  WandSparkles,
  X,
} from "lucide-react";
import type { KeyedMutator } from "swr";
import { toast } from "sonner";
import type { AdminPilgrimage } from "../../../lib/admin-pilgrimages";
import type { LogisticsAccounts } from "../../../lib/logistics-accounts";
import menu from "../pilgrimages/pilgrimages.module.css";
import { normalize, shortTitle } from "../pilgrimages/list";
import { Confirm } from "../trip/Confirm";
import { Face } from "../trip/Face";
import { Panel } from "../trip/Panel";
import t from "../trip/trip.module.css";
import { logisticsApi } from "./api";
import { day } from "./model";
import { RoomPanel, type RoomView } from "./RoomPanel";
import { ROOM_TYPES, askedFor, roomPlan, type Guest, type Room, type RoomType } from "./rooms";
import s from "./logistics.module.css";

export type Move = { person: string; room: string | null };

/** The plan as it will be once the people have moved. */
const placed = (accounts: LogisticsAccounts, moves: Move[]): LogisticsAccounts => ({
  ...accounts,
  rooms: accounts.rooms.map((room) => ({
    ...room,
    memberIds: [
      ...room.memberIds.filter((id) => !moves.some((move) => move.person === id)),
      ...moves.filter((move) => move.room === room.id).map((move) => move.person),
    ],
  })),
});

function Person({
  guest,
  drag,
  onOpen,
  onDrop,
  onDrag,
}: {
  guest: Guest;
  drag: string | null;
  onOpen: () => void;
  /** Someone was dropped on this person: the two change places. */
  onDrop?: (person: string) => void;
  onDrag: (person: string | null) => void;
}) {
  const still = useReducedMotion();
  const [over, setOver] = useState(false);
  const special = guest.kind !== "pilgrim";
  return (
    <motion.li
      layout={!still}
      layoutId={still ? undefined : guest.id}
      transition={{ type: "spring", stiffness: 460, damping: 36 }}
    >
      <button
        type="button"
        className={s.guest}
        draggable
        data-drag={drag === guest.id || undefined}
        data-over={(over && drag && drag !== guest.id) || undefined}
        onClick={onOpen}
        onDragStart={(e) => {
          e.dataTransfer.setData("text/plain", guest.id);
          e.dataTransfer.effectAllowed = "move";
          onDrag(guest.id);
        }}
        onDragEnd={() => onDrag(null)}
        onDragOver={(e) => {
          if (!onDrop) return;
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          setOver(false);
          if (!onDrop) return;
          e.preventDefault();
          e.stopPropagation();
          const person = e.dataTransfer.getData("text/plain");
          if (person && person !== guest.id) onDrop(person);
        }}
      >
        <Face people={[guest]} initials={guest.initials} />
        <span>
          <b>{guest.short}</b>
          {special && (
            <small>
              {guest.kind === "held"
                ? guest.holdUntil
                  ? `Guardado até ${day(guest.holdUntil)}`
                  : "Lugar guardado"
                : guest.role || "Cortesia"}
            </small>
          )}
        </span>
        {guest.kind === "held" && <Clock3 size={15} aria-hidden />}
        {guest.dietary && <Utensils size={15} aria-label={guest.dietary} />}
      </button>
    </motion.li>
  );
}

function RoomCard({
  room,
  drag,
  onOpen,
  onPerson,
  onMove,
  onDrag,
}: {
  room: Room;
  drag: string | null;
  onOpen: () => void;
  onPerson: (guest: Guest) => void;
  onMove: (person: string, room: Room, instead?: Guest) => void;
  onDrag: (person: string | null) => void;
}) {
  const [over, setOver] = useState(false);
  const here = !!drag && room.guests.some((guest) => guest.id === drag);
  return (
    <article
      className={s.room}
      data-over={(over && drag && !here && room.free > 0) || undefined}
      data-problem={!!room.problem || undefined}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        const person = e.dataTransfer.getData("text/plain");
        if (!person || here) return;
        if (room.free) onMove(person, room);
        else toast(`O ${room.name} está cheio. Largue em cima de uma pessoa para trocarem.`);
      }}
    >
      <button type="button" className={s.name} onClick={onOpen}>
        <b>{room.name}</b>
        <span>
          {room.guests.length}/{room.capacity}
        </span>
      </button>
      <ul>
        {room.guests.map((guest) => (
          <Person
            key={guest.id}
            guest={guest}
            drag={drag}
            onDrag={onDrag}
            onOpen={() => onPerson(guest)}
            onDrop={here ? undefined : (person) => onMove(person, room, guest)}
          />
        ))}
      </ul>
      {Array.from({ length: room.free }, (_, i) => (
        <button key={i} type="button" className={s.bed} onClick={onOpen}>
          <i aria-hidden>
            <Plus size={16} />
          </i>
          Cama livre
        </button>
      ))}
      {room.problem && (
        <p className={s.issue}>
          <TriangleAlert size={15} />
          {room.problem}
        </p>
      )}
    </article>
  );
}

const FILTERS = [
  { key: "all", label: "Todos" },
  { key: "free", label: "Com camas livres" },
  { key: "review", label: "Por rever" },
] as const;

export function RoomPlan({
  id,
  accounts,
  trip,
  mutate,
}: {
  id: string;
  accounts: LogisticsAccounts;
  trip?: AdminPilgrimage;
  mutate: KeyedMutator<LogisticsAccounts>;
}) {
  const plan = useMemo(() => roomPlan(accounts), [accounts]);
  const [drag, setDrag] = useState<string | null>(null);
  const [out, setOut] = useState(false);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["key"]>("all");
  const [query, setQuery] = useState("");
  const [view, setView] = useState<RoomView | null>(null);
  const [locked, setLocked] = useState(false);
  const [redo, setRedo] = useState(false);
  const [busy, setBusy] = useState(false);
  const api = logisticsApi(id);
  const byId = useMemo(() => new Map(plan.guests.map((guest) => [guest.id, guest])), [plan]);
  const roomOf = (person: string) =>
    accounts.rooms.find((room) => room.memberIds.includes(person))?.id ?? null;

  // One write at a time: two at once could leave someone in the wrong room.
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const waiting = useRef(0);
  const move = (moves: Move[], message?: string) => {
    const back = moves.map(({ person }) => ({ person, room: roomOf(person) }));
    void mutate((now) => now && placed(now, moves), { revalidate: false });
    waiting.current += 1;
    queue.current = queue.current.then(async () => {
      let failed = "";
      try {
        for (const { person, room } of moves)
          await api.place({ id: person, kind: byId.get(person)?.kind || "pilgrim" }, room);
      } catch (error) {
        failed = error instanceof Error ? error.message : "Não foi possível mudar.";
      }
      waiting.current -= 1;
      // Reading in between would put people back where they were for a moment.
      if (!waiting.current || failed) await mutate().catch(() => undefined);
      if (failed) toast.error(failed);
      else if (message)
        toast(message, { action: { label: "Anular", onClick: () => move(back) } });
    });
  };
  const put = (person: string, room: Room, instead?: Guest) => {
    const guest = byId.get(person);
    if (!guest) return;
    if (instead) {
      move(
        [
          { person, room: room.id },
          { person: instead.id, room: roomOf(person) },
        ],
        roomOf(person)
          ? `${guest.first} e ${instead.first} trocaram`
          : `${guest.first} entrou e ${instead.first} ficou sem quarto`,
      );
    } else move([{ person, room: room.id }], `${guest.first} foi para o ${room.name}`);
  };
  const take = (person: string) =>
    roomOf(person) && move([{ person, room: null }], `${byId.get(person)?.first} ficou sem quarto`);

  const add = async (type: RoomType) => {
    setBusy(true);
    try {
      const n = plan.rooms.filter((room) => room.type === type).length + 1;
      await api.rooms.create({
        label: `${type.label} ${n}`,
        room_type: type.key,
        capacity: type.capacity,
        display_order: accounts.rooms.length + 1,
      });
      await mutate();
      toast(`${type.label} acrescentado`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível criar o quarto.");
    } finally {
      setBusy(false);
    }
  };
  const generate = async () => {
    const made = await api.generate();
    await mutate();
    toast(made.rooms ? `${made.rooms} quartos feitos para ${made.placed} pessoas` : "Não há ninguém para alojar");
  };

  const wanted = normalize(query);
  const shown = plan.rooms.filter(
    (room) =>
      (filter === "all" || (filter === "free" ? room.free > 0 : !!room.problem)) &&
      (!wanted ||
        normalize(room.name).includes(wanted) ||
        room.guests.some((guest) => normalize(guest.full).includes(wanted))),
  );
  const count = { all: plan.rooms.length, free: plan.rooms.filter((r) => r.free).length, review: plan.problems };
  const special = plan.guests.filter((guest) => guest.kind !== "pilgrim");

  return (
    <>
      <div className={s.facts}>
        {plan.guests.length > 0 && (
          <>
        <p>
          <b>{plan.rooms.length - plan.empty}</b> quartos com gente
        </p>
        <p>
          <b>{plan.guests.length - plan.waiting.length}</b> de {plan.guests.length} pessoas com quarto
        </p>
        <p>
          <b>{plan.freeBeds}</b> {plan.freeBeds === 1 ? "cama livre" : "camas livres"}
        </p>
          </>
        )}
        <div>
          {plan.rooms.length > 0 && (
            <button type="button" className={s.main} onClick={() => setView({ name: "list" })}>
              <ListChecks size={18} />
              Lista para o hotel
            </button>
          )}
          <Menu>
            <MenuButton className={t.round} aria-label="Mais opções dos quartos">
              {busy ? <LoaderCircle size={19} className={s.spin} /> : <Ellipsis size={20} />}
            </MenuButton>
            <MenuItems anchor="bottom end" transition className={menu.menu}>
              {ROOM_TYPES.map((type) => (
                <MenuItem key={type.key}>
                  <button type="button" onClick={() => void add(type)}>
                    <Plus size={17} />
                    {type.label}
                  </button>
                </MenuItem>
              ))}
              <hr />
              <MenuItem>
                <button type="button" onClick={() => setView({ name: "seat" })}>
                  <Clock3 size={17} />
                  Lugar guardado ou cortesia
                </button>
              </MenuItem>
              {plan.rooms.length > 0 && (
                <MenuItem>
                  <button type="button" data-danger onClick={() => setRedo(true)}>
                    <WandSparkles size={17} />
                    Refazer tudo
                  </button>
                </MenuItem>
              )}
            </MenuItems>
          </Menu>
        </div>
      </div>

      {!plan.rooms.length ? (
        <div className={t.empty}>
          <p>
            {plan.guests.length
              ? `Há ${plan.guests.length} pessoas para alojar. Juntamos quem se inscreveu junto, quem pediu para ficar com alguém e quem pediu o mesmo tipo de quarto.`
              : "Os quartos fazem-se quando houver inscrições."}
          </p>
          {plan.guests.length > 0 && (
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                await generate().catch((error) => toast.error(error.message));
                setBusy(false);
              }}
            >
              {busy ? "A distribuir…" : "Distribuir pelos quartos"}
            </button>
          )}
        </div>
      ) : (
        <LayoutGroup>
          <div
            className={s.pool}
            data-open={plan.waiting.length > 0 || !!drag || undefined}
            data-over={out || undefined}
            onDragOver={(e) => {
              e.preventDefault();
              setOut(true);
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node)) setOut(false);
            }}
            onDrop={(e) => {
              e.preventDefault();
              setOut(false);
              const person = e.dataTransfer.getData("text/plain");
              if (person) take(person);
            }}
          >
            <div>
              <h3>
                {plan.waiting.length ? (
                  <>
                    Sem quarto <span>{plan.waiting.length}</span>
                  </>
                ) : (
                  "Largue aqui para tirar do quarto"
                )}
              </h3>
              <ul>
                <AnimatePresence initial={false}>
                  {plan.waiting.map((guest) => (
                    <Person
                      key={guest.id}
                      guest={guest}
                      drag={drag}
                      onDrag={setDrag}
                      onOpen={() => setView({ name: "person", id: guest.id })}
                    />
                  ))}
                </AnimatePresence>
              </ul>
            </div>
          </div>

          <div className={t.bar}>
            <div className={t.pills} role="group" aria-label="Mostrar">
              {FILTERS.filter(({ key }) => key === "all" || count[key] || filter === key).map(({ key, label }) => (
                <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)}>
                  {label} <span>{count[key]}</span>
                </button>
              ))}
            </div>
            <label className={t.find}>
              <Search size={18} />
              <span className="sr-only">Procurar pessoa ou quarto</span>
              <input value={query} placeholder="Procurar pessoa" onChange={(e) => setQuery(e.target.value)} />
              {query && (
                <button type="button" aria-label="Limpar" onClick={() => setQuery("")}>
                  <X size={16} />
                </button>
              )}
            </label>
          </div>

          {ROOM_TYPES.map((type) => {
            const rooms = shown.filter((room) => room.type === type);
            if (!rooms.length) return null;
            return (
              <section key={type.key} className={s.stage}>
                <h3>
                  {type.label} <span>{rooms.length}</span>
                </h3>
                <div className={s.rooms}>
                  {rooms.map((room) => (
                    <RoomCard
                      key={room.id}
                      room={room}
                      drag={drag}
                      onDrag={setDrag}
                      onOpen={() => setView({ name: "room", id: room.id })}
                      onPerson={(guest) => setView({ name: "person", id: guest.id })}
                      onMove={put}
                    />
                  ))}
                </div>
              </section>
            );
          })}
          {!shown.length && (
            <div className={t.empty}>
              <p>Nenhum quarto para mostrar.</p>
              <button
                type="button"
                onClick={() => {
                  setFilter("all");
                  setQuery("");
                }}
              >
                Ver todos
              </button>
            </div>
          )}
        </LayoutGroup>
      )}

      {special.length > 0 && (
        <section className={s.stage}>
          <h3>
            Cortesias e lugares guardados <span>{special.length}</span>
          </h3>
          <ul>
            {special.map((guest) => (
              <li key={guest.id}>
                <button type="button" className={s.loose} onClick={() => setView({ name: "seat", id: guest.id })}>
                  <Face people={[guest]} initials={guest.initials} />
                  <span>
                    <b>{guest.full}</b>
                    <small>
                      {guest.kind === "held"
                        ? `Lugar guardado${guest.holdUntil ? ` até ${day(guest.holdUntil)}` : ", sem prazo"}`
                        : `${guest.role || "Cortesia"}, não paga`}
                    </small>
                  </span>
                  {askedFor(guest) && <em>Quarto {askedFor(guest)}</em>}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <Panel open={!!view} label="Quartos" locked={locked} onClose={() => setView(null)}>
        {view && (
          <RoomPanel
            view={view}
            plan={plan}
            api={api}
            title={shortTitle(trip?.title || accounts.pilgrimage.title)}
            price={accounts.pilgrimage.basePrice + accounts.pilgrimage.depositValue}
            roomOf={roomOf}
            onPut={(person, room, instead) => {
              put(person, room, instead);
              setView(null);
            }}
            onTake={(person) => {
              take(person);
              setView(null);
            }}
            onView={setView}
            onClose={() => setView(null)}
            onLocked={setLocked}
            onChange={() => mutate()}
          />
        )}
      </Panel>
      <Confirm
        open={redo}
        title="Refazer todos os quartos?"
        text={`Os ${plan.rooms.length} quartos de agora são apagados, com todas as mudanças feitas à mão, e as pessoas são distribuídas de novo pelas inscrições. Não dá para anular.`}
        action="Refazer tudo"
        onClose={() => setRedo(false)}
        onConfirm={generate}
      />
    </>
  );
}
