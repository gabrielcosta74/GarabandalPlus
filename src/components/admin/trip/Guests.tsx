"use client";
import { useState } from "react";
import { Pencil, Trash2, TriangleAlert } from "lucide-react";
import useSWR, { useSWRConfig } from "swr";
import { adminFetch } from "../../../lib/admin-fetch";
import type { Guest, Guests as Data } from "../../../lib/pilgrimage-guests";
import { Confirm } from "./Confirm";
import { initials, properName, roomLabel } from "./model";
import { listed, type SeatUse } from "./order";
import { useSend } from "./PaymentForms";
import g from "./guests.module.css";
import s from "./trip.module.css";
import { dayTitle } from "../dashboard/format";

/** People who travel without a booking. Every change also moves the free seats. */
export function useGuests(trip: string, onChange: () => unknown) {
  const url = `/api/admin/pilgrimages/${trip}/guests`;
  const { mutate: refresh } = useSWRConfig();
  const { data, error, mutate } = useSWR<Data>(url, adminFetch, {
    shouldRetryOnError: false,
    revalidateOnFocus: true,
  });
  const send = async (method: string, body?: object, query = "") => {
    try {
      const next = await adminFetch<Data>(url + query, {
        method,
        headers: { "Content-Type": "application/json" },
        body: body && JSON.stringify(body),
      });
      await mutate(next, { revalidate: false });
    } catch (problem) {
      // Part of it may be stored: show what is really there.
      void mutate();
      throw problem;
    } finally {
      void onChange();
      void refresh(`/api/admin/logistics/${trip}/accounts`);
    }
  };
  return {
    data,
    failed: !!error,
    retry: () => void mutate(),
    add: (guest: object, unnamed: boolean) =>
      send("POST", { ...guest, unnamed }),
    change: (id: string, guest: object) => send("PATCH", { ...guest, id }),
    remove: (id?: string) => send("DELETE", undefined, id ? `?id=${id}` : ""),
    settle: () => send("PUT"),
  };
}
export type GuestList = ReturnType<typeof useGuests>;

/** What the panel is asked for: a new person, a name for a seat, or a change. */
export type Asked = { person?: Guest; unnamed?: boolean };

/** The site sells more seats than there are, because some names are not counted. */
export function Uncounted({
  use,
  guests,
}: {
  use: SeatUse;
  guests: GuestList;
}) {
  const { busy, error, send } = useSend(() => {});
  if (!use.uncounted) return null;
  return (
    <p className={g.warn} role="status">
      <TriangleAlert size={18} />
      <span>
        {error ||
          `${use.uncounted === 1 ? "1 pessoa ainda não desconta" : `${use.uncounted} pessoas ainda não descontam`} lugar no site.`}{" "}
        <button
          type="button"
          disabled={busy}
          onClick={() => void send(guests.settle, () => {})}
        >
          {error ? "Tentar outra vez" : "Descontar"}
        </button>
      </span>
    </p>
  );
}

const about = (person: Guest) =>
  [
    person.kind === "held"
      ? `Lugar guardado${person.until ? ` até ${dayTitle(person.until, "0000-00-00")}` : ""}`
      : person.role,
    person.room &&
      (person.room === "double"
        ? "Quarto partilhado"
        : `Quarto ${roomLabel(person.room).toLowerCase()}`),
  ]
    .filter(Boolean)
    .join(" · ");

export function Guests({
  shown,
  use,
  guests,
  found,
  onAsk,
}: {
  /** The people to list, after the search. */
  shown: Guest[];
  use: SeatUse;
  guests: GuestList;
  /** Only the people found by the search, under the bookings. */
  found?: boolean;
  onAsk: (asked: Asked) => void;
}) {
  const [leaving, setLeaving] = useState<Guest | "unnamed" | null>(null);
  const unnamed = found ? 0 : use.unnamed;
  if (!guests.data)
    return guests.failed && !found ? (
      <div role="alert" className={s.empty}>
        <p>Não foi possível ver quem vai sem inscrição.</p>
        <button type="button" onClick={guests.retry}>
          Tentar outra vez
        </button>
      </div>
    ) : null;
  return (
    <section className={s.group}>
      {found ? (
        <h3>
          Sem inscrição <span>{shown.length}</span>
        </h3>
      ) : (
        <div className={g.top}>
          <h3>
            Sem inscrição <span>{use.outside}</span>
          </h3>
          <p>Vão na viagem e ocupam lugar, mas não se inscreveram no site.</p>
        </div>
      )}
      {!found && <Uncounted use={use} guests={guests} />}
      <ul>
        {shown.map((person) => (
          <li key={person.id} className={`${s.wait} ${g.row}`}>
            <span className={s.face} aria-hidden>
              {guestInitials(person)}
            </span>
            <div className={s.who}>
              <h4>{properName(person.name)}</h4>
              <p>{about(person)}</p>
            </div>
            <div className={s.acts}>
              <button
                type="button"
                className={s.chat}
                aria-label={`Mudar ${person.name}`}
                onClick={() => onAsk({ person })}
              >
                <Pencil size={17} />
              </button>
              <button
                type="button"
                className={s.chat}
                aria-label={`Tirar ${person.name} da viagem`}
                onClick={() => setLeaving(person)}
              >
                <Trash2 size={18} />
              </button>
            </div>
          </li>
        ))}
        {unnamed > 0 && (
          <li className={`${s.wait} ${g.row}`}>
            <span className={s.face} aria-hidden>
              ?
            </span>
            <div className={s.who}>
              <h4>
                {unnamed === 1
                  ? "1 lugar sem nome"
                  : `${unnamed} lugares sem nome`}
              </h4>
              <p>Já descontado, mas não se sabe de quem é</p>
            </div>
            <div className={s.acts}>
              <button
                type="button"
                className={g.name}
                onClick={() => onAsk({ unnamed: true })}
              >
                Dizer quem é
              </button>
              <button
                type="button"
                className={s.chat}
                aria-label="Libertar um lugar sem nome"
                onClick={() => setLeaving("unnamed")}
              >
                <Trash2 size={18} />
              </button>
            </div>
          </li>
        )}
      </ul>
      {!found && !shown.length && !unnamed && (
        <p className={g.none}>
          {use.outside
            ? "Ninguém com esse nome."
            : "Ninguém. O padre, o motorista e quem for sem se inscrever aparecem aqui."}
        </p>
      )}
      {!found && use.total > 0 && (
        <p className={g.sum}>
          {use.registered} inscritos + {use.outside} sem inscrição ={" "}
          <b>
            {use.registered + use.outside} de {use.total} lugares
          </b>
        </p>
      )}

      <Confirm
        open={!!leaving}
        title={
          leaving === "unnamed"
            ? "Libertar 1 lugar sem nome?"
            : `Tirar ${leaving ? properName(leaving.name) : ""} da viagem?`
        }
        text={
          (use.free < 0
            ? "A viagem fica com menos uma pessoa a mais."
            : "O lugar fica livre e pode ser vendido no site.") +
          (leaving === "unnamed"
            ? ""
            : " A pessoa sai também dos quartos na Logística.")
        }
        action={leaving === "unnamed" ? "Libertar" : "Tirar"}
        onClose={() => setLeaving(null)}
        onConfirm={() =>
          guests.remove(
            leaving && leaving !== "unnamed" ? leaving.id : undefined,
          )
        }
      />
    </section>
  );
}

/** Of the name, without the title: "Pe. João Mota" is JM. */
export const guestInitials = ({ name }: Guest) =>
  initials(name.replace(/^(pe|padre|pr|fr|frei|irmã)\.?\s+/i, ""));
/** "Pe. João Mota, Rui Costa e Motorista" */
export const guestNames = (list: Guest[]) =>
  listed(list.map(({ name }) => properName(name)));
