"use client";
import { useEffect, useState, type FormEvent } from "react";
import { ArrowLeftRight, Copy, Download, Search, UserRoundMinus } from "lucide-react";
import { saveFile } from "../../../lib/admin-fetch";
import { price as money } from "../dashboard/format";
import { normalize } from "../pilgrimages/list";
import { Face } from "../trip/Face";
import { Actions, useSend } from "../trip/PaymentForms";
import p from "../trip/panel.module.css";
import type { LogisticsApi } from "./api";
import { Num, Picks, Problem, Remove, Switch, When, Words } from "./fields";
import {
  ROOM_TYPES,
  askedFor,
  fits,
  roomingList,
  typeOf,
  wishes,
  type Guest,
  type Plan,
  type Room,
} from "./rooms";
import { Sheet, useNotice } from "./Sheet";
import s from "./logistics.module.css";

export type RoomView =
  | { name: "list" }
  | { name: "person" | "room"; id: string }
  | { name: "seat"; id?: string };

type Props = {
  view: RoomView;
  plan: Plan;
  api: LogisticsApi;
  title: string;
  /** What a held seat pays once it is confirmed. */
  price: number;
  roomOf: (person: string) => string | null;
  onPut: (person: string, room: Room, instead?: Guest) => void;
  onTake: (person: string) => void;
  onView: (view: RoomView) => void;
  onClose: () => void;
  onLocked: (locked: boolean) => void;
  onChange: () => Promise<unknown>;
};

export function RoomPanel(props: Props) {
  const { view, plan, onClose } = props;
  const [notice, say] = useNotice();
  const id = "id" in view ? view.id : undefined;
  const guest = plan.guests.find((item) => item.id === id);
  const room = plan.rooms.find((item) => item.id === id);
  if ((view.name === "person" && !guest) || (view.name === "room" && !room)) return null;
  return (
    <Sheet view={`${view.name}${id || ""}`} onClose={onClose} notice={notice}>
      {view.name === "person" && <Where {...props} guest={guest!} />}
      {view.name === "room" && <RoomForm {...props} room={room!} say={say} />}
      {view.name === "list" && <RoomingList plan={plan} title={props.title} say={say} />}
      {view.name === "seat" && <SeatForm {...props} seat={guest} />}
    </Sheet>
  );
}

const names = (room: Room) => room.guests.map((guest) => guest.short).join(" e ");

/** Everything the drag does, but by choosing from a list. */
function Where({ guest, plan, roomOf, onPut, onTake, onView }: Props & { guest: Guest }) {
  const [query, setQuery] = useState("");
  const current = plan.rooms.find((room) => room.id === roomOf(guest.id));
  const wanted = normalize(query);
  const found = (room: Room) =>
    !wanted ||
    normalize(room.name).includes(wanted) ||
    room.guests.some((other) => normalize(other.full).includes(wanted));
  const others = plan.rooms.filter((room) => room !== current && found(room));
  const rank = (room: Room) => (fits(guest.roomType, room.roomType) ? 0 : 1);
  const free = others.filter((room) => room.free).sort((a, b) => rank(a) - rank(b));
  const full = others.filter((room) => !room.free).sort((a, b) => rank(a) - rank(b));
  const friends = wishes(guest, plan.guests).filter((other) => !current?.guests.includes(other));
  return (
    <>
      <header className={p.hero}>
        <span className={s.portrait}>
          <Face people={[guest]} initials={guest.initials} large />
        </span>
        <h2>{guest.full}</h2>
        <p>
          {current ? current.name : "Sem quarto"}
          {current && current.guests.length > 1 && `, com ${current.guests.filter((g) => g !== guest).map((g) => g.short).join(" e ")}`}
        </p>
      </header>
      <dl className={s.bill}>
        {askedFor(guest) && (
          <div>
            <dt>Pediu</dt>
            <dd>Quarto {askedFor(guest)}</dd>
          </div>
        )}
        {guest.roommate && (
          <div>
            <dt>Quer ficar com</dt>
            <dd>{guest.roommate}</dd>
          </div>
        )}
        {guest.dietary && (
          <div>
            <dt>Alimentação</dt>
            <dd>{guest.dietary}</dd>
          </div>
        )}
      </dl>
      {friends.length > 0 && (
        <p className={s.wish}>
          {friends[0].short} está {(() => {
            const at = plan.rooms.find((room) => room.id === roomOf(friends[0].id));
            return at ? `no ${at.name}` : "sem quarto";
          })()}
          .
        </p>
      )}
      <section>
        <h3>{current ? "Mudar para" : "Pôr em"}</h3>
        <label className={s.search}>
          <Search size={18} />
          <span className="sr-only">Procurar quarto ou pessoa</span>
          <input value={query} placeholder="Procurar quarto ou pessoa" onChange={(e) => setQuery(e.target.value)} />
        </label>
        {free.length > 0 ? (
          <ul className={s.choose}>
            {free.map((room) => (
              <li key={room.id}>
                <button type="button" onClick={() => onPut(guest.id, room)}>
                  <span>
                    <b>{room.name}</b>
                    <small>{room.guests.length ? `Com ${names(room)}` : "Vazio"}</small>
                  </span>
                  {!fits(guest.roomType, room.roomType) && <em>Não foi o que pediu</em>}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className={p.note}>{wanted ? "Nenhum quarto com cama livre." : "Não há camas livres. Pode trocar com alguém."}</p>
        )}
      </section>
      {full.length > 0 && (
        <section>
          <h3>Trocar com</h3>
          <ul className={s.choose}>
            {full.flatMap((room) =>
              room.guests
                .filter((other) => !wanted || normalize(room.name).includes(wanted) || normalize(other.full).includes(wanted))
                .map((other) => (
                  <li key={other.id}>
                    <button type="button" onClick={() => onPut(guest.id, room, other)}>
                      <Face people={[other]} initials={other.initials} />
                      <span>
                        <b>{other.short}</b>
                        <small>{room.name}</small>
                      </span>
                      <ArrowLeftRight size={17} />
                    </button>
                  </li>
                )),
            )}
          </ul>
        </section>
      )}
      <div className={s.last}>
        {guest.kind !== "pilgrim" && (
          <button type="button" onClick={() => onView({ name: "seat", id: guest.id })}>
            Editar este lugar
          </button>
        )}
        {current && (
          <button type="button" onClick={() => onTake(guest.id)}>
            <UserRoundMinus size={17} />
            Tirar do quarto
          </button>
        )}
      </div>
    </>
  );
}

function RoomForm({
  room,
  plan,
  api,
  onPut,
  onView,
  onClose,
  onLocked,
  onChange,
}: Props & { room: Room; say: (text: string) => void }) {
  const [label, setLabel] = useState(room.name);
  const [type, setType] = useState(room.type.key as string);
  const [notes, setNotes] = useState(room.notes || "");
  const { busy, error, send } = useSend(onLocked);
  const done = () => {
    onClose();
    void onChange();
  };
  const next = typeOf(type);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const values = {
      ...(label.trim() !== room.name && { label: label.trim() }),
      ...(type !== room.type.key && { room_type: type, capacity: next.capacity }),
      // A name made by the app follows the new kind of room.
      ...(type !== room.type.key && label.trim() === room.name && { label: next.label }),
      ...(notes.trim() !== (room.notes || "") && { notes: notes.trim() || null }),
    };
    if (!Object.keys(values).length) return onClose();
    void send(() => api.rooms.change(room.id, values), done);
  };
  const waiting = plan.waiting.slice().sort((a, b) => Number(!fits(a.roomType, room.roomType)) - Number(!fits(b.roomType, room.roomType)));
  return (
    <form className={`${p.form} ${s.form}`} onSubmit={submit}>
      <h2>{room.name}</h2>
      <p>
        {room.guests.length ? names(room) : "Ainda sem ninguém"}
        {room.free > 0 && `. ${room.free === 1 ? "Uma cama livre" : `${room.free} camas livres`}`}
      </p>
      {room.guests.length > 0 && (
        <ul className={s.choose}>
          {room.guests.map((guest) => (
            <li key={guest.id}>
              <button type="button" onClick={() => onView({ name: "person", id: guest.id })}>
                <Face people={[guest]} initials={guest.initials} />
                <span>
                  <b>{guest.full}</b>
                  <small>{askedFor(guest) ? `Pediu quarto ${askedFor(guest)}` : guest.role || ""}</small>
                </span>
                <em>Mudar</em>
              </button>
            </li>
          ))}
        </ul>
      )}
      {room.free > 0 && waiting.length > 0 && (
        <>
          <h3>Pôr neste quarto</h3>
          <ul className={s.choose}>
            {waiting.map((guest) => (
              <li key={guest.id}>
                <button type="button" onClick={() => onPut(guest.id, room)}>
                  <Face people={[guest]} initials={guest.initials} />
                  <span>
                    <b>{guest.full}</b>
                    <small>{askedFor(guest) && `Pediu quarto ${askedFor(guest)}`}</small>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      <fieldset disabled={busy}>
        <Words label="Nome do quarto" value={label} onChange={setLabel} />
        <Picks
          label="Tipo"
          value={type}
          options={ROOM_TYPES.map((item) => ({ value: item.key as string, label: item.label }))}
          onChange={setType}
        />
        <Words label="Notas" rows={2} value={notes} onChange={setNotes} example="Piso baixo, perto do elevador…" />
      </fieldset>
      {room.guests.length > next.capacity && (
        <p className={s.hint}>Neste tipo só cabem {next.capacity}, e estão lá {room.guests.length}.</p>
      )}
      <Problem>{error}</Problem>
      <Actions busy={busy} onCancel={onClose}>Guardar</Actions>
      <Remove
        label="Apagar quarto"
        busy={busy}
        onRemove={() => void send(() => api.rooms.remove(room.id), done)}
      />
      {room.guests.length > 0 && <p className={s.hint}>Se apagar, quem lá está fica sem quarto.</p>}
    </form>
  );
}

function RoomingList({ plan, title, say }: { plan: Plan; title: string; say: (text: string) => void }) {
  const [english, setEnglish] = useState(true);
  const [food, setFood] = useState(false);
  const list = roomingList(plan, { english, food });
  const copy = () =>
    navigator.clipboard.writeText(`${title}\n\n${list.text}`).then(
      () => say("Lista copiada"),
      () => say("Não foi possível copiar"),
    );
  return (
    <div className={`${p.form} ${s.form}`}>
      <h2>Lista para o hotel</h2>
      <p>
        {list.rooms} quartos, {list.people} pessoas
        {plan.waiting.length > 0 && `. ${plan.waiting.length === 1 ? "Falta pôr 1 pessoa" : `Falta pôr ${plan.waiting.length} pessoas`} num quarto`}
      </p>
      <Picks
        label="Língua"
        value={english ? "en" : "pt"}
        options={[
          { value: "en", label: "Inglês" },
          { value: "pt", label: "Português" },
        ]}
        onChange={(value) => setEnglish(value === "en")}
      />
      <Switch
        label="Incluir alergias"
        note="São dados de saúde: só se o hotel precisar"
        checked={food}
        onChange={setFood}
      />
      <div className={s.send}>
        <button type="button" onClick={() => void copy()}>
          <Copy size={18} />
          Copiar
        </button>
        <button
          type="button"
          onClick={() =>
            saveFile(
              new Blob([list.csv], { type: "text/csv;charset=utf-8" }),
              `quartos-${normalize(title).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "peregrinacao"}.csv`,
            )
          }
        >
          <Download size={18} />
          Abrir no Excel
        </button>
      </div>
      {list.groups.map((group) => (
        <section key={group.title} className={s.listed}>
          <h3>
            {group.title} <span>{group.rooms.length}</span>
          </h3>
          <ol>
            {group.rooms.map((room) => (
              <li key={room.n}>
                <i>{room.n}</i>
                <span>{room.guests.map((name) => <b key={name}>{name}</b>)}</span>
              </li>
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}

function SeatForm({ seat, price, api, onClose, onLocked, onChange }: Props & { seat?: Guest }) {
  const [kind, setKind] = useState<"courtesy" | "held">(seat?.kind === "held" || !seat ? "held" : "courtesy");
  const [name, setName] = useState(seat?.full || "");
  const [role, setRole] = useState(seat?.role || "");
  const [type, setType] = useState(seat?.roomType === "single" || !seat ? "single" : seat.roomType || "double");
  const [amount, setAmount] = useState<number | null>(seat ? seat.totalAmount : price);
  const [until, setUntil] = useState(seat?.holdUntil || "");
  const [notes, setNotes] = useState(seat?.notes || "");
  const { busy, error, setError, send } = useSend(onLocked);
  const done = () => {
    onClose();
    void onChange();
  };
  useEffect(() => {
    // A held seat pays the normal price; a courtesy never pays.
    if (kind === "held" && !amount) setAmount(price);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind]);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setError("Escreva o nome.");
    const values = {
      kind,
      full_name: name.trim(),
      role: kind === "courtesy" ? role.trim() || null : null,
      room_type: type,
      amount_due: kind === "held" ? amount || 0 : 0,
      hold_until: kind === "held" ? until || null : null,
      notes: notes.trim() || null,
    };
    void send(() => (seat ? api.seats.change(seat.id, values) : api.seats.create(values)), done);
  };
  return (
    <form className={`${p.form} ${s.form}`} onSubmit={submit}>
      <h2>{seat ? "Editar lugar" : "Novo lugar"}</h2>
      <p>Ocupa uma cama, mas não é uma inscrição.</p>
      <fieldset disabled={busy}>
        <Picks
          label="Porquê"
          value={kind}
          options={[
            { value: "held", label: "Lugar guardado" },
            { value: "courtesy", label: "Cortesia" },
          ]}
          onChange={setKind}
        />
        <p className={s.hint}>
          {kind === "held"
            ? "Alguém que ainda vai confirmar. Paga o preço normal."
            : "Sacerdote, motorista ou organização. Não paga."}
        </p>
        <Words label="Nome" value={name} onChange={setName} />
        {kind === "courtesy" && <Words label="Função" value={role} onChange={setRole} example="Capelão, motorista…" />}
        <Picks
          label="Quarto"
          value={type}
          options={[
            { value: "single", label: "Individual" },
            { value: "double", label: "Partilhado" },
            ...(type !== "single" && type !== "double" ? [{ value: type, label: seat ? askedFor(seat) : type }] : []),
          ]}
          onChange={setType}
        />
        {kind === "held" && (
          <>
            <Num label="Vai pagar" unit="€" value={amount} onChange={setAmount} hint={`O preço normal é ${money(price)}`} />
            <When label="Guardar até" value={until} onChange={setUntil} />
          </>
        )}
        <Words label="Notas" rows={2} value={notes} onChange={setNotes} />
      </fieldset>
      <Problem>{error}</Problem>
      <Actions busy={busy} onCancel={onClose}>{seat ? "Guardar" : "Adicionar"}</Actions>
      {seat && (
        <Remove label="Apagar lugar" busy={busy} onRemove={() => void send(() => api.seats.remove(seat.id), done)} />
      )}
    </form>
  );
}
