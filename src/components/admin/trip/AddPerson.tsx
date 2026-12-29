"use client";
import { useState, type FormEvent } from "react";
import Link from "next/link";
import { Check, Copy, MessageCircle, TriangleAlert, X } from "lucide-react";
import type { Guest } from "../../../lib/pilgrimage-guests";
import type { AdminPilgrimage } from "../../../lib/admin-pilgrimages";
import { CANONICAL_APP_URL } from "../../../lib/config";
import { shortTitle } from "../pilgrimages/list";
import type { Asked, GuestList } from "./Guests";
import { properName, roomLabel, type Entry } from "./model";
import { already, people, type SeatUse } from "./order";
import { Panel } from "./Panel";
import { Actions, useSend } from "./PaymentForms";
import g from "./guests.module.css";
import p from "./panel.module.css";

const ROLES = ["Padre", "Motorista", "Organização", "Guia"];
type Way = "booking" | "guest";
const WAYS: { key: Way; label: string; about: string }[] = [
  {
    key: "booking",
    label: "Com inscrição",
    about: "Peregrino que paga. Preenche os dados e paga no site.",
  },
  {
    key: "guest",
    label: "Sem inscrição",
    about: "Vai e não paga: padre, motorista ou equipa. Só precisa do nome.",
  },
];

/** The person fills in the form of the site, so here the admin only sends it. */
function Invite({
  trip,
  use,
  waiting,
  onWaitlist,
  onSite,
}: {
  trip: AdminPilgrimage;
  use: SeatUse;
  waiting: number;
  onWaitlist: () => void;
  onSite: () => void;
}) {
  const [copied, setCopied] = useState<"yes" | "failed" | null>(null);
  const link = `${CANONICAL_APP_URL}/peregrinacoes/${encodeURIComponent(trip.slug || "")}/inscrever`;
  const text = `Olá! Aqui é do Apostolado de Garabandal. Para se inscrever na peregrinação ${shortTitle(trip.title)}, preencha os dados aqui: ${link}`;
  const closed = trip.status !== "open" || !trip.slug;
  const full = use.free <= 0;

  if (closed || full)
    return (
      <div className={g.part}>
        <h3>{closed ? "As inscrições não estão abertas" : "Não há vagas"}</h3>
        <p>
          {closed
            ? "Abra as inscrições no site para a pessoa se poder inscrever."
            : "O site já não aceita inscrições. Para entrar mais alguém, tire uma pessoa ou aumente os lugares."}
        </p>
        <div className={g.go}>
          <button type="button" onClick={onSite}>
            {closed ? "Abrir inscrições" : "Mudar os lugares"}
          </button>
          {waiting > 0 && (
            <button type="button" onClick={onWaitlist}>
              Ver lista de espera ({waiting})
            </button>
          )}
        </div>
      </div>
    );
  return (
    <div className={g.part}>
      <h3>Envie o link da inscrição</h3>
      <p>
        {use.free === 1 ? "Há 1 vaga" : `Há ${use.free} vagas`}. Quando a pessoa
        acabar, aparece sozinha em «Com inscrição».
      </p>
      <div className={g.go}>
        <a
          href={`https://wa.me/?text=${encodeURIComponent(text)}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          <MessageCircle size={19} />
          Enviar por WhatsApp
        </a>
        <button
          type="button"
          onClick={() =>
            void navigator.clipboard.writeText(link).then(
              () => setCopied("yes"),
              () => setCopied("failed"),
            )
          }
        >
          {copied === "yes" ? <Check size={18} /> : <Copy size={18} />}
          <span role="status">
            {copied === "yes" ? "Link copiado" : "Copiar link"}
          </span>
        </button>
      </div>
      {copied === "failed" && <p className={g.hint}>{link}</p>}
      <p className={g.hint}>
        Vai preencher pela pessoa? Abra o link numa janela anónima. Com a sua
        conta aberta, a inscrição fica na sua conta e não na dela.
      </p>
    </div>
  );
}

function GuestForm({
  asked: { person, unnamed },
  entries,
  use,
  guests,
  onBusy,
  onClose,
  onAdded,
}: {
  asked: Asked;
  entries: Entry[];
  use: SeatUse;
  guests: GuestList;
  onBusy: (busy: boolean) => void;
  onClose: () => void;
  onAdded: (name: string) => void;
}) {
  const [name, setName] = useState(person?.name || "");
  const [role, setRole] = useState(person?.role || "");
  const [room, setRoom] = useState(person?.room || "single");
  const { busy, error, setError, send } = useSend(onBusy);
  const left = use.free - 1;
  const twice = person ? null : already(name, entries, guests.data);
  const rooms = [...new Set(["single", "double", person?.room || "single"])];
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setError("Escreva o nome.");
    const values = { name, role, room };
    void send(
      () =>
        person
          ? guests.change(person.id, values)
          : guests.add(values, !!unnamed),
      () => (person ? onClose() : onAdded(properName(name))),
    );
  };
  return (
    <form className={g.part} onSubmit={submit}>
      <fieldset disabled={busy}>
        <label className={p.field}>
          <span>Nome</span>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={120}
            autoComplete="off"
            autoFocus
          />
        </label>
        {twice && (
          <p className={g.twice} role="status">
            <TriangleAlert size={18} />
            <span>
              {properName(twice.name)}{" "}
              {twice.registered
                ? "já tem inscrição. Se juntar aqui, ocupa dois lugares."
                : "já está em «Sem inscrição»."}
            </span>
          </p>
        )}
        <label className={p.field}>
          <span>O que faz na viagem</span>
          <input
            value={role}
            onChange={(e) => setRole(e.target.value)}
            maxLength={60}
            autoComplete="off"
          />
        </label>
        <div className={g.chips} role="group" aria-label="Sugestões">
          {ROLES.map((item) => (
            <button
              key={item}
              type="button"
              aria-pressed={role === item}
              onClick={() => setRole(role === item ? "" : item)}
            >
              {item}
            </button>
          ))}
        </div>
        <div className={p.field}>
          <span>Quarto</span>
          <div className={g.chips} role="group" aria-label="Quarto">
            {rooms.map((item) => (
              <button
                key={item}
                type="button"
                aria-pressed={room === item}
                onClick={() => setRoom(item)}
              >
                {item === "double" ? "Partilhado" : roomLabel(item)}
              </button>
            ))}
          </div>
        </div>
      </fieldset>
      {!person && (
        <p className={g.effect} data-over={(!unnamed && left < 0) || undefined}>
          {unnamed
            ? "Este lugar já estava descontado. As vagas não mudam."
            : left < 0
              ? `Já não há vagas. A viagem fica com ${people(-left)} a mais.`
              : left === 0
                ? "Fica com o último lugar."
                : `Ocupa um lugar. ${left === 1 ? "Fica 1 livre" : `Ficam ${left} livres`}.`}
        </p>
      )}
      {error && (
        <p role="alert" className={p.problem}>
          {error}
        </p>
      )}
      <Actions busy={busy} onCancel={onClose}>
        {person ? "Guardar" : unnamed ? "Guardar nome" : "Juntar"}
      </Actions>
    </form>
  );
}

/** One place to bring someone into the trip. It first asks if the person pays. */
export function AddPerson({
  asked,
  start,
  trip,
  entries,
  waiting,
  use,
  guests,
  onBusy,
  onClose,
  onAdded,
  onWaitlist,
  onSite,
}: {
  asked: Asked;
  /** Already chosen when it is opened from the list of one of them. */
  start: Way | null;
  trip: AdminPilgrimage;
  entries: Entry[];
  /** How many people are on the waiting list. */
  waiting: number;
  use: SeatUse;
  guests: GuestList;
  onBusy: (busy: boolean) => void;
  onClose: () => void;
  onAdded: (name: string) => void;
  onWaitlist: () => void;
  onSite: () => void;
}) {
  const { person, unnamed } = asked;
  const known = !!person || !!unnamed;
  const [way, setWay] = useState<Way | null>(known ? "guest" : start);
  const [busy, setBusy] = useState(false);
  return (
    <div className={p.sheet}>
      <div className={p.head}>
        <button
          type="button"
          className={p.close}
          aria-label="Fechar"
          disabled={busy}
          onClick={onClose}
        >
          <X size={20} />
        </button>
      </div>
      <div className={p.body}>
        <div className={`${p.view} ${p.form} ${g.form}`}>
          <h2>
            {person
              ? properName(person.name)
              : unnamed
                ? "De quem é este lugar?"
                : "Juntar pessoa"}
          </h2>
          {person?.kind === "held" ? (
            <p>
              Lugar guardado. O valor e a data mudam-se na{" "}
              <Link href={`/admin/peregrinacoes/${trip.id}/logistica`}>
                Logística
              </Link>
              .
            </p>
          ) : (
            known && <p>Vai na viagem sem inscrição e não paga.</p>
          )}
          {!known && (
            <div
              className={g.ways}
              role="radiogroup"
              aria-label="Como vai esta pessoa"
            >
              {WAYS.map(({ key, label, about }) => (
                <label key={key}>
                  <input
                    type="radio"
                    name="way"
                    checked={way === key}
                    disabled={busy}
                    onChange={() => setWay(key)}
                  />
                  <b>{label}</b>
                  <small>{about}</small>
                </label>
              ))}
            </div>
          )}
          {way === "booking" && (
            <Invite
              trip={trip}
              use={use}
              waiting={waiting}
              onWaitlist={onWaitlist}
              onSite={onSite}
            />
          )}
          {way === "guest" && (
            <GuestForm
              asked={asked}
              entries={entries}
              use={use}
              guests={guests}
              onBusy={(next) => {
                setBusy(next);
                onBusy(next);
              }}
              onClose={onClose}
              onAdded={onAdded}
            />
          )}
        </div>
      </div>
    </div>
  );
}

/** The same panel, for someone who is already on the list. */
export function EditGuest({
  person,
  trip,
  entries,
  use,
  guests,
  onClose,
}: {
  person: Guest | null;
  trip: AdminPilgrimage;
  entries: Entry[];
  use: SeatUse;
  guests: GuestList;
  onClose: () => void;
}) {
  const [locked, setLocked] = useState(false);
  return (
    <Panel
      open={!!person}
      label="Mudar pessoa"
      locked={locked}
      onClose={onClose}
    >
      {person && (
        <AddPerson
          key={person.id}
          asked={{ person }}
          start={null}
          trip={trip}
          entries={entries}
          waiting={0}
          use={use}
          guests={guests}
          onBusy={setLocked}
          onClose={onClose}
          onAdded={onClose}
          onWaitlist={onClose}
          onSite={onClose}
        />
      )}
    </Panel>
  );
}
