"use client";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { LoaderCircle } from "lucide-react";
import type { AdminPilgrimage } from "../../../lib/admin-pilgrimages";
import type { TripMoney } from "../../../lib/admin-dashboard/trips";
import { euros } from "../dashboard/format";
import { dates, normalize, shortTitle } from "./list";
import { tripHref } from "./TripMenu";
import s from "./pilgrimages.module.css";

export type Asked = { kind: "duplicate" | "delete"; item: AdminPilgrimage };
export type Copied = { id: string; removed: number };

/** Asks before copying or deleting a trip, and says how it went. */
export function TripDialog({
  asked,
  money,
  onClose,
  onDelete,
  onDuplicate,
}: {
  asked: Asked | null;
  money?: TripMoney;
  onClose: () => void;
  onDelete: (id: string) => Promise<void>;
  onDuplicate: (id: string) => Promise<Copied>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useId();
  // The last content stays in place while the window closes.
  const last = useRef({ asked, money });
  if (asked) last.current = { asked, money };
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copy, setCopy] = useState<Copied | null>(null);
  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (asked && !element.open) {
      setTyped("");
      setError("");
      setCopy(null);
      element.showModal();
    }
    if (!asked && element.open) element.close();
  }, [asked]);

  const shown = last.current.asked;
  const name = shown ? shortTitle(shown.item.title) : "";
  const deleting = shown?.kind === "delete";
  const matches = !!name && normalize(typed) === normalize(name);
  const bookings = last.current.money?.bookings || 0;
  const received = last.current.money?.received || 0;

  async function confirm(e: FormEvent) {
    e.preventDefault();
    if (!shown || busy || (deleting && !matches)) return;
    setBusy(true);
    setError("");
    try {
      if (deleting) {
        await onDelete(shown.item.id);
        onClose();
      } else setCopy(await onDuplicate(shown.item.id));
    } catch (problem) {
      setError(
        problem instanceof Error
          ? problem.message
          : "Não foi possível concluir. Tenta outra vez.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <dialog
      ref={dialog}
      className={s.dialog}
      aria-labelledby={heading}
      onCancel={(e) => {
        if (busy) e.preventDefault();
      }}
      onClose={onClose}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <form onSubmit={confirm}>
        {copy ? (
          <>
            <h2 id={heading}>Cópia criada</h2>
            <p>
              {name} tem agora uma cópia com as inscrições fechadas. Muda-lhe as
              datas e o nome antes de a abrires.
              {copy.removed > 0 &&
                ` ${copy.removed === 1 ? "Foi retirado 1 passo repetido" : `Foram retirados ${copy.removed} passos repetidos`} do roteiro.`}
            </p>
            <div className={s.answers}>
              <button type="button" onClick={onClose}>
                Fechar
              </button>
              <Link href={tripHref(copy.id)} className={s.solid}>
                Abrir cópia
              </Link>
            </div>
          </>
        ) : (
          <>
            <h2 id={heading}>
              {deleting ? "Eliminar" : "Duplicar"} {name}?
            </h2>
            {/* Two editions can share the short name */}
            {shown && <p className={s.when}>{dates(shown.item)}</p>}
            {deleting ? (
              <>
                <p>
                  {bookings > 0
                    ? `Apaga também ${bookings === 1 ? "1 reserva" : `${bookings} reservas`} e o registo de ${euros(received)} recebidos. `
                    : "Apaga também o roteiro, a equipa e as reservas que tiver. "}
                  Não é possível recuperar.
                </p>
                <label>
                  <span>
                    Para confirmar, escreve <b>{name}</b>
                  </span>
                  <input
                    value={typed}
                    onChange={(e) => setTyped(e.target.value)}
                    autoComplete="off"
                    autoFocus
                    disabled={busy}
                  />
                </label>
              </>
            ) : (
              <p>
                Copia a página, os preços, o roteiro e a equipa. As reservas não
                são copiadas, e a cópia fica com as inscrições fechadas.
              </p>
            )}
            {error && (
              <p role="alert" className={s.problem}>
                {error}
              </p>
            )}
            <div className={s.answers}>
              <button type="button" onClick={onClose} disabled={busy}>
                Cancelar
              </button>
              <button
                type="submit"
                className={deleting ? s.danger : s.solid}
                disabled={busy || (deleting && !matches)}
              >
                {busy && <LoaderCircle size={17} className={s.spin} />}
                {deleting ? "Eliminar" : "Duplicar"}
              </button>
            </div>
          </>
        )}
      </form>
    </dialog>
  );
}
