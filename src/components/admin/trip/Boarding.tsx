"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  Camera,
  CameraOff,
  Check,
  Keyboard,
  LoaderCircle,
  Search,
  TriangleAlert,
  X,
} from "lucide-react";
import useSWR from "swr";
import { adminFetch } from "../../../lib/admin-fetch";
import { getDietaryInfo } from "../../../lib/pilgrimage-dietary";
import { getBrowserAccessToken } from "../../../lib/supabase-browser";
import { normalize } from "../pilgrimages/list";
import { flightLabel, initials, properName, roomLabel } from "./model";
import s from "./boarding.module.css";

type Detector = {
  detect(source: CanvasImageSource): Promise<{ rawValue: string }[]>;
};
type Passenger = {
  pass_id: string;
  name: string;
  phone?: string | null;
  room_type?: string | null;
  flight_option?: string | null;
  checked_in: boolean;
  checked_in_at?: string | null;
};
type Result = {
  status: "accepted" | "duplicate" | "rejected" | "invalid";
  message: string;
  previous_checkin_at?: string;
  pass?: {
    pilgrim?: {
      full_name?: string;
      room_type?: string | null;
      flight_option?: string | null;
      allergies?: string | null;
      dietary_restrictions?: string | null;
      health_notes?: string | null;
      notes?: string | null;
    };
  };
};
const hour = (date: string) =>
  new Date(date).toLocaleTimeString("pt-PT", {
    hour: "2-digit",
    minute: "2-digit",
  });

async function sendScan(
  id: string,
  input: { payload?: string; passId?: string },
): Promise<Result> {
  const response = await fetch("/api/admin/pilgrimage-checkins/scan", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${await getBrowserAccessToken(1)}`,
    },
    body: JSON.stringify({
      pilgrimageId: id,
      checkpointType: "bus_boarding",
      ...input,
    }),
  });
  const data = await response.json().catch(() => null);
  // A refused pass also comes back as an error, with its reason.
  if (!data?.status)
    throw new Error(data?.error || "Não foi possível validar o passe.");
  return data;
}

export function Boarding({
  id,
  title,
  onClose,
}: {
  id: string;
  title: string;
  onClose: () => void;
}) {
  const still = useReducedMotion();
  const dialog = useRef<HTMLDialogElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const frame = useRef(0);
  const busy = useRef(false);
  const seen = useRef({ value: "", at: 0 });
  const alive = useRef(true);

  const list = useSWR<{ people: Passenger[] }>(
    `/api/admin/pilgrimage-checkins/${id}?checkpoint=bus_boarding`,
    adminFetch,
    { shouldRetryOnError: false },
  );
  const [camera, setCamera] = useState<"off" | "opening" | "on">("off");
  const [problem, setProblem] = useState("");
  const [result, setResult] = useState<(Result & { at: number }) | null>(null);
  const [sending, setSending] = useState("");
  const [query, setQuery] = useState("");
  const [typing, setTyping] = useState(false);
  const [code, setCode] = useState("");
  const [inside, setInside] = useState(false);

  const stop = useCallback(() => {
    cancelAnimationFrame(frame.current);
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
    if (alive.current) setCamera("off");
  }, []);
  useEffect(() => {
    alive.current = true;
    const element = dialog.current;
    if (element && !element.open) element.showModal();
    return () => {
      alive.current = false;
      stop();
    };
  }, [stop]);

  const { mutate } = list;
  const scan = useCallback(
    async (input: { payload?: string; passId?: string }) => {
      if (busy.current) return;
      busy.current = true;
      setSending(input.passId || "code");
      try {
        const answer = await sendScan(id, input);
        if (!alive.current) return;
        setResult({ ...answer, at: Date.now() });
        navigator.vibrate?.(answer.status === "accepted" ? 80 : [80, 60, 80]);
        await mutate();
      } catch (error) {
        if (alive.current)
          setResult({
            status: "invalid",
            message:
              error instanceof Error
                ? error.message
                : "Não foi possível validar o passe.",
            at: Date.now(),
          });
      } finally {
        busy.current = false;
        if (alive.current) setSending("");
      }
    },
    [id, mutate],
  );

  const start = async () => {
    setProblem("");
    setResult(null);
    setCamera("opening");
    try {
      if (!navigator.mediaDevices?.getUserMedia)
        throw new Error(
          window.isSecureContext
            ? "Este browser não dá acesso à câmara."
            : "A câmara só funciona numa página segura (https).",
        );
      const [media, { default: jsQR }] = await Promise.all([
        navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: "environment" },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        }),
        import("jsqr"),
      ]);
      const screen = video.current;
      if (!alive.current || !screen) {
        media.getTracks().forEach((track) => track.stop());
        return;
      }
      stream.current = media;
      screen.srcObject = media;
      await screen.play();
      setCamera("on");

      const Native = (
        window as unknown as {
          BarcodeDetector?: new (options: { formats: string[] }) => Detector;
        }
      ).BarcodeDetector;
      let native: Detector | null = null;
      try {
        native = Native ? new Native({ formats: ["qr_code"] }) : null;
      } catch {
        native = null;
      }
      const canvas = document.createElement("canvas");
      const pen = canvas.getContext("2d", { willReadFrequently: true });
      let last = 0;
      const look = async (now: number) => {
        if (stream.current !== media) return;
        // Eight looks per second are enough, and keep the phone cool.
        if (pen && screen.readyState >= 2 && !busy.current && now - last > 125) {
          last = now;
          canvas.width = screen.videoWidth;
          canvas.height = screen.videoHeight;
          pen.drawImage(screen, 0, 0);
          let value = "";
          try {
            value = (await native?.detect(canvas))?.[0]?.rawValue || "";
          } catch {
            native = null;
          }
          if (!value) {
            const image = pen.getImageData(0, 0, canvas.width, canvas.height);
            value =
              jsQR(image.data, image.width, image.height, {
                inversionAttempts: "attemptBoth",
              })?.data || "";
          }
          const time = Date.now();
          if (
            value &&
            (value !== seen.current.value || time - seen.current.at > 3500)
          ) {
            seen.current = { value, at: time };
            await scan({ payload: value });
            seen.current.at = Date.now();
          }
        }
        if (stream.current === media)
          frame.current = requestAnimationFrame(look);
      };
      frame.current = requestAnimationFrame(look);
    } catch (error) {
      stop();
      if (!alive.current) return;
      setProblem(
        error instanceof DOMException && error.name === "NotAllowedError"
          ? "O acesso à câmara está bloqueado. Autoriza-o nas definições do browser."
          : error instanceof DOMException && error.name === "NotFoundError"
            ? "Não encontrei nenhuma câmara neste aparelho."
            : error instanceof Error && !(error instanceof DOMException)
              ? error.message
              : "Não foi possível abrir a câmara.",
      );
    }
  };

  const people = list.data?.people || [];
  const entered = people.filter((person) => person.checked_in).length;
  const shown = people
    .filter(
      (person) =>
        person.checked_in === inside &&
        normalize(query)
          .split(" ")
          .every((word) =>
            normalize(`${person.name} ${person.phone || ""}`).includes(word),
          ),
    )
    .sort((a, b) => a.name.localeCompare(b.name, "pt-PT"));
  const pilgrim = result?.pass?.pilgrim;
  const care = pilgrim
    ? [
        getDietaryInfo(pilgrim).details,
        pilgrim.health_notes,
        pilgrim.notes,
      ].filter(Boolean)
    : [];

  return (
    <dialog
      ref={dialog}
      className={s.boarding}
      aria-label={`Embarque de ${title}`}
      onClose={onClose}
    >
      <div className={s.inner}>
        <header>
          <div>
            <h2>Embarque</h2>
            <p>{title}</p>
          </div>
          <p className={s.count}>
            <b>{entered}</b> de {people.length}
          </p>
          <button
            type="button"
            aria-label="Fechar o embarque"
            onClick={() => dialog.current?.close()}
          >
            <X size={21} />
          </button>
        </header>
        <div className={s.progress} aria-hidden>
          <i
            style={{
              transform: `scaleX(${people.length ? entered / people.length : 0})`,
            }}
          />
        </div>

        <div className={s.view} data-on={camera === "on" || undefined}>
          <video ref={video} playsInline muted />
          {camera === "on" ? (
            <>
              <span className={s.aim} aria-hidden />
              <button type="button" className={s.stop} onClick={stop}>
                <CameraOff size={17} />
                Parar
              </button>
            </>
          ) : (
            <div className={s.ask}>
              <button
                type="button"
                onClick={() => void start()}
                disabled={camera === "opening"}
              >
                {camera === "opening" ? (
                  <LoaderCircle size={22} className={s.spin} />
                ) : (
                  <Camera size={22} />
                )}
                Ler passes
              </button>
              <p role={problem ? "alert" : undefined}>
                {problem || "Aponta a câmara ao código do passe de cada pessoa."}
              </p>
            </div>
          )}
          <div aria-live="assertive" className={s.answerBox}>
            <AnimatePresence mode="popLayout">
              {result && (
                <motion.button
                  type="button"
                  key={result.at}
                  className={s.answer}
                  data-status={result.status}
                  aria-label={`${result.message} ${pilgrim?.full_name || ""}. Fechar`}
                  onClick={() => setResult(null)}
                  initial={still ? false : { opacity: 0, y: 40, scale: 0.94 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, transition: { duration: 0.12 } }}
                  transition={{ type: "spring", stiffness: 430, damping: 27 }}
                >
                  <i>
                    {result.status === "accepted" ? (
                      <Check size={26} strokeWidth={2.6} />
                    ) : result.status === "duplicate" ? (
                      <TriangleAlert size={24} />
                    ) : (
                      <X size={26} strokeWidth={2.6} />
                    )}
                  </i>
                  <span>
                    <b>
                      {pilgrim?.full_name
                        ? properName(pilgrim.full_name)
                        : result.message}
                    </b>
                    <small>
                      {result.status === "accepted"
                        ? `Pode entrar · Quarto ${roomLabel(pilgrim?.room_type).toLowerCase()} · ${flightLabel(pilgrim?.flight_option)}`
                        : result.status === "duplicate"
                          ? `Já tinha entrado${result.previous_checkin_at ? ` às ${hour(result.previous_checkin_at)}` : ""}`
                          : pilgrim?.full_name
                            ? result.message
                            : "Tenta outra vez ou procura pelo nome."}
                    </small>
                    {care.length > 0 && <em>{care.join(" · ")}</em>}
                  </span>
                </motion.button>
              )}
            </AnimatePresence>
          </div>
        </div>

        <div className={s.tools}>
          <label>
            <Search size={18} />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Procurar pelo nome"
              aria-label="Procurar pelo nome"
            />
          </label>
          <button
            type="button"
            aria-pressed={typing}
            aria-label="Escrever o código do passe"
            title="Escrever o código"
            onClick={() => setTyping(!typing)}
          >
            <Keyboard size={20} />
          </button>
        </div>
        {typing && (
          <form
            className={s.code}
            onSubmit={(e) => {
              e.preventDefault();
              if (!code.trim()) return;
              void scan({ payload: code.trim() });
              setCode("");
            }}
          >
            <input
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="Código ou link do passe"
              aria-label="Código ou link do passe"
              autoComplete="off"
              autoFocus
            />
            <button type="submit" disabled={!code.trim() || !!sending}>
              Validar
            </button>
          </form>
        )}

        <div className={s.tabs} role="group" aria-label="Pessoas">
          <button
            type="button"
            aria-pressed={!inside}
            onClick={() => setInside(false)}
          >
            Faltam <span>{people.length - entered}</span>
          </button>
          <button
            type="button"
            aria-pressed={inside}
            onClick={() => setInside(true)}
          >
            Já entraram <span>{entered}</span>
          </button>
        </div>
        {!list.data ? (
          list.error ? (
            <p role="alert" className={s.empty}>
              Não foi possível carregar a lista.{" "}
              <button type="button" onClick={() => void mutate()}>
                Tentar outra vez
              </button>
            </p>
          ) : (
            <p role="status" className={s.empty}>
              <LoaderCircle size={24} className={s.spin} aria-label="A carregar" />
            </p>
          )
        ) : shown.length ? (
          <ul>
            <AnimatePresence initial={false} mode="popLayout">
              {shown.map((person) => (
                <motion.li
                  key={person.pass_id}
                  layout={still ? false : "position"}
                  exit={{ opacity: 0, x: still ? 0 : 60 }}
                  transition={{ type: "spring", stiffness: 400, damping: 36 }}
                >
                  <span aria-hidden>{initials(person.name)}</span>
                  <div>
                    <b>{properName(person.name)}</b>
                    <small>
                      {roomLabel(person.room_type)} ·{" "}
                      {flightLabel(person.flight_option)}
                    </small>
                  </div>
                  {person.checked_in ? (
                    <small className={s.when}>
                      <Check size={16} />
                      {person.checked_in_at && hour(person.checked_in_at)}
                    </small>
                  ) : (
                    <button
                      type="button"
                      disabled={!!sending}
                      aria-label={`Marcar a entrada de ${person.name}`}
                      onClick={() => void scan({ passId: person.pass_id })}
                    >
                      {sending === person.pass_id ? (
                        <LoaderCircle size={17} className={s.spin} />
                      ) : (
                        "Entrou"
                      )}
                    </button>
                  )}
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        ) : (
          <p role="status" className={s.empty}>
            {query
              ? `Ninguém com «${query}».`
              : people.length
                ? inside
                  ? "Ainda ninguém entrou."
                  : "Já entraram todos."
                : "Ainda não há passes. São criados quando a inscrição fica toda paga."}
          </p>
        )}
      </div>
    </dialog>
  );
}
