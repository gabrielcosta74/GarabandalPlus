"use client";
import { useEffect, useState, type ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ChevronDown,
  ExternalLink,
  ImagePlus,
  LoaderCircle,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { isRichTextEmpty } from "../../../../lib/rich-text";
import {
  Figure,
  isStale,
  Line,
  Picture,
  Switch,
  Upload,
  Words,
  useEditing,
} from "./fields";
import type { Day, Draft, Member, Stop } from "./draft";
import s from "./site.module.css";

type Lists = { days: Day; stops: Stop; team: Member };
type Name = keyof Lists;

/** A list where one item opens at a time, in its place. */
function Rows<K extends Name>({
  list,
  lead,
  title,
  detail,
  add,
  make,
  one,
  children,
}: {
  list: K;
  lead: (item: Lists[K], index: number) => ReactNode;
  title: (item: Lists[K], index: number) => string;
  detail: (item: Lists[K], index: number) => ReactNode;
  add: string;
  make: (items: Lists[K][]) => Lists[K];
  /** What one item is called: "Dia retirado". */
  one: string;
  children: (
    item: Lists[K],
    edit: (patch: Partial<Lists[K]>) => void,
    before: Lists[K] | undefined,
  ) => ReactNode;
}) {
  const { lang, draft, base, change } = useEditing();
  const still = useReducedMotion();
  const [open, setOpen] = useState<string | null>(null);
  const items = draft[list] as Lists[K][];
  const put = (edit: (items: Lists[K][]) => Lists[K][]) =>
    change((d) => ({ ...d, [list]: edit(d[list] as Lists[K][]) }) as Draft);

  const move = (at: number, to: number) =>
    put((now) => {
      const next = [...now];
      [next[at], next[to]] = [next[to], next[at]];
      // The place keeps its day: only what happens on it moves.
      if (list === "days") {
        const a = next[at] as Day;
        const b = next[to] as Day;
        next[at] = { ...a, day_number: b.day_number } as Lists[K];
        next[to] = { ...b, day_number: a.day_number } as Lists[K];
      }
      return next;
    });
  const remove = (item: Lists[K], at: number) => {
    setOpen(null);
    put((now) => now.filter((other) => other.id !== item.id));
    toast(one, {
      action: {
        label: "Repor",
        onClick: () =>
          put((now) =>
            now.some((other) => other.id === item.id)
              ? now
              : [...now.slice(0, at), item, ...now.slice(at)],
          ),
      },
    });
  };
  return (
    <>
      <ol className={s.rows}>
        <AnimatePresence initial={false}>
          {items.map((item, i) => {
            const shown = open === item.id;
            return (
              <motion.li
                key={item.id}
                layout={still ? false : "position"}
                exit={{ opacity: 0 }}
                transition={{ type: "spring", duration: 0.45, bounce: 0.12 }}
                data-open={shown || undefined}
              >
                <button
                  type="button"
                  className={s.head}
                  aria-expanded={shown}
                  onClick={() => setOpen(shown ? null : item.id)}
                >
                  {lead(item, i)}
                  <span>
                    <b>{title(item, i)}</b>
                    <small>{detail(item, i)}</small>
                  </span>
                  <ChevronDown size={20} />
                </button>
                <AnimatePresence initial={false}>
                  {shown && (
                    <motion.div
                      className={s.inside}
                      initial={{ height: 0, opacity: 0, overflow: "hidden" }}
                      animate={{
                        height: "auto",
                        opacity: 1,
                        // The formatting bar floats above the words.
                        transitionEnd: { overflow: "visible" },
                      }}
                      exit={{ height: 0, opacity: 0, overflow: "hidden" }}
                      transition={
                        still
                          ? { duration: 0 }
                          : { type: "spring", duration: 0.42, bounce: 0 }
                      }
                    >
                      <div className={s.fields}>
                        {children(
                          item,
                          (patch) =>
                            put((now) =>
                              now.map((other) =>
                                other.id === item.id
                                  ? { ...other, ...patch }
                                  : other,
                              ),
                            ),
                          (base[list] as Lists[K][]).find(
                            (other) => other.id === item.id,
                          ),
                        )}
                        {lang === "pt" && (
                          <div className={s.order}>
                            <button
                              type="button"
                              disabled={!i}
                              onClick={() => move(i, i - 1)}
                            >
                              <ArrowUp size={17} />
                              Subir
                            </button>
                            <button
                              type="button"
                              disabled={i === items.length - 1}
                              onClick={() => move(i, i + 1)}
                            >
                              <ArrowDown size={17} />
                              Descer
                            </button>
                            <button
                              type="button"
                              data-danger
                              onClick={() => remove(item, i)}
                            >
                              <Trash2 size={17} />
                              Retirar
                            </button>
                          </div>
                        )}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.li>
            );
          })}
        </AnimatePresence>
      </ol>
      {lang === "pt" && (
        <button
          type="button"
          className={s.add}
          onClick={() => {
            const item = make(items);
            put((now) => [...now, item]);
            setOpen(item.id);
          }}
        >
          <Plus size={19} />
          {add}
        </button>
      )}
    </>
  );
}

const Thumb = ({ src, round }: { src?: string; round?: boolean }) => (
  <i className={s.thumb} data-round={round || undefined}>
    {src ? <img src={src} alt="" loading="lazy" /> : <ImagePlus size={17} />}
  </i>
);
const dayName = (start: string, day: number | null) => {
  if (!start || !day) return "";
  const date = new Date(`${start}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + day - 1);
  return new Intl.DateTimeFormat("pt-PT", {
    timeZone: "UTC",
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(date);
};
const photos = (n: number) =>
  n ? `${n} ${n === 1 ? "foto" : "fotos"}` : "Sem fotos";

export function Program() {
  const { lang, form } = useEditing();
  const en = lang === "en";
  return (
    <Rows
      list="days"
      add="Juntar um dia"
      one="Dia retirado"
      make={(days) => ({
        id: crypto.randomUUID(),
        day_number: Math.max(0, ...days.map((d) => d.day_number || 0)) + 1,
        title: "",
        title_en: "",
        description: "",
        description_en: "",
        images: [],
      })}
      lead={(day) => <Thumb src={day.images[0]} />}
      title={(day) =>
        `Dia ${day.day_number ?? "?"}${(en && day.title_en) || day.title ? `: ${(en && day.title_en) || day.title}` : ""}`
      }
      detail={(day) =>
        en
          ? (day.title && !day.title_en) ||
            (!isRichTextEmpty(day.description) &&
              isRichTextEmpty(day.description_en))
            ? "Por traduzir"
            : "Traduzido"
          : [
              dayName(form.start_date, day.day_number),
              isRichTextEmpty(day.description) && "Sem texto",
              photos(day.images.length),
            ]
              .filter(Boolean)
              .join(" · ")
      }
    >
      {(day, edit, before) => (
        <>
          <div className={s.numbered}>
            {!en && (
              <Figure
                whole
                label="Dia"
                value={day.day_number}
                onChange={(day_number) => edit({ day_number })}
              />
            )}
            <Words
              label="Título"
              pt={day.title}
              en={day.title_en}
              onPt={(title) => edit({ title })}
              onEn={(title_en) => edit({ title_en })}
              stale={isStale(before, day, "title", "title_en")}
              example="Chegada a Santander"
            />
          </div>
          <Words
            label="O que acontece"
            kind="rich"
            rows={5}
            pt={day.description}
            en={day.description_en}
            onPt={(description) => edit({ description })}
            onEn={(description_en) => edit({ description_en })}
            stale={isStale(before, day, "description", "description_en")}
          />
          {!en && (
            <Album
              images={day.images}
              onChange={(change) => edit({ images: change(day.images) })}
            />
          )}
        </>
      )}
    </Rows>
  );
}

function Album({
  images,
  onChange,
}: {
  images: string[];
  onChange: (change: (images: string[]) => string[]) => void;
}) {
  const [link, setLink] = useState("");
  const swap = (at: number, to: number) =>
    onChange((now) => {
      const next = [...now];
      [next[at], next[to]] = [next[to], next[at]];
      return next;
    });
  const addLink = () => {
    const url = link.trim();
    if (url) onChange((now) => [...now, url]);
    setLink("");
  };
  return (
    <div className={s.field}>
      <div className={s.label}>
        <span>Fotos</span>
      </div>
      <ul className={s.album}>
        {images.map((url, i) => (
          <li key={`${url}-${i}`}>
            <img src={url} alt={`Foto ${i + 1}`} loading="lazy" />
            {i === 0 && <em>Primeira</em>}
            <div>
              <button
                type="button"
                aria-label={`Foto ${i + 1}: mais cedo`}
                disabled={!i}
                onClick={() => swap(i, i - 1)}
              >
                <ArrowLeft size={16} />
              </button>
              <button
                type="button"
                aria-label={`Foto ${i + 1}: mais tarde`}
                disabled={i === images.length - 1}
                onClick={() => swap(i, i + 1)}
              >
                <ArrowRight size={16} />
              </button>
              <button
                type="button"
                aria-label={`Foto ${i + 1}: retirar`}
                onClick={() => onChange((now) => now.filter((_, k) => k !== i))}
              >
                <X size={16} />
              </button>
            </div>
          </li>
        ))}
        <li>
          <Upload
            many
            folder="itinerary"
            className={s.more}
            onDone={(urls) => onChange((now) => [...now, ...urls])}
          >
            <ImagePlus size={20} />
            Juntar fotos
          </Upload>
        </li>
      </ul>
      <input
        className={s.link}
        aria-label="Juntar uma foto por link"
        placeholder="Ou cole o link de uma foto"
        value={link}
        onChange={(e) => setLink(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") addLink();
        }}
        onBlur={addLink}
      />
    </div>
  );
}

type Found = { name?: string; display_name: string; lat: string; lon: string };
function Place({
  stop,
  onPick,
}: {
  stop: Stop;
  onPick: (patch: Partial<Stop>) => void;
}) {
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<Found[] | null>(null);
  const [state, setState] = useState<"idle" | "busy" | "failed">("idle");
  const placed = stop.lat !== null && stop.lng !== null;
  useEffect(() => {
    const text = query.trim();
    setFound(null);
    if (text.length < 3) return setState("idle");
    const stopAsking = new AbortController();
    setState("busy");
    const later = setTimeout(async () => {
      try {
        const response = await fetch(
          `https://nominatim.openstreetmap.org/search?${new URLSearchParams({ format: "json", limit: "5", "accept-language": "pt", q: text })}`,
          { signal: stopAsking.signal },
        );
        if (!response.ok) throw new Error();
        setFound(await response.json());
        setState("idle");
      } catch {
        if (!stopAsking.signal.aborted) setState("failed");
      }
    }, 500);
    return () => {
      clearTimeout(later);
      stopAsking.abort();
    };
  }, [query]);
  return (
    <div className={s.field}>
      <div className={s.label}>
        <span>Local no mapa</span>
        {placed && (
          <a
            href={`https://www.openstreetmap.org/?mlat=${stop.lat}&mlon=${stop.lng}#map=13/${stop.lat}/${stop.lng}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            <ExternalLink size={15} />
            Ver no mapa
          </a>
        )}
      </div>
      <div className={s.box}>
        {state === "busy" ? (
          <LoaderCircle size={18} className={s.spin} />
        ) : (
          <Search size={18} />
        )}
        <input
          aria-label="Procurar o local"
          placeholder={
            placed ? "Procurar outro local" : "Procurar: Santuário de Fátima"
          }
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      {found && (
        <ul className={s.found}>
          {found.map((place, i) => (
            <li key={i}>
              <button
                type="button"
                onClick={() => {
                  onPick({
                    lat: Number(place.lat),
                    lng: Number(place.lon),
                    title:
                      stop.title.trim() ||
                      place.name ||
                      place.display_name.split(",")[0],
                  });
                  setQuery("");
                }}
              >
                <b>{place.name || place.display_name.split(",")[0]}</b>
                <small>{place.display_name}</small>
              </button>
            </li>
          ))}
          {!found.length && <li className={s.hint}>Nenhum local com esse nome.</li>}
        </ul>
      )}
      {state === "failed" && (
        <p className={s.hint}>
          A procura não respondeu. Tente daqui a pouco ou escreva as coordenadas.
        </p>
      )}
      <details className={s.exact}>
        <summary>
          {placed ? `${stop.lat}, ${stop.lng}` : "Escrever as coordenadas"}
        </summary>
        <div className={s.columns}>
          <Coordinate
            label="Latitude"
            value={stop.lat}
            onChange={(lat) => onPick({ lat })}
          />
          <Coordinate
            label="Longitude"
            value={stop.lng}
            onChange={(lng) => onPick({ lng })}
          />
        </div>
      </details>
    </div>
  );
}
function Coordinate({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number | null;
  onChange: (value: number | null) => void;
}) {
  const [typed, setTyped] = useState<string | null>(null);
  return (
    <label className={s.field}>
      <span className={s.label}>{label}</span>
      <input
        inputMode="text"
        value={typed ?? value ?? ""}
        onChange={(e) => {
          const text = e.target.value.replace(",", ".");
          setTyped(text);
          onChange(
            text.trim() && Number.isFinite(Number(text)) ? Number(text) : null,
          );
        }}
        onBlur={() => setTyped(null)}
      />
    </label>
  );
}

export function Stops() {
  return (
    <Rows
      list="stops"
      add="Juntar uma paragem"
      one="Paragem retirada"
      make={() => ({
        id: crypto.randomUUID(),
        title: "",
        description: "",
        lat: null,
        lng: null,
        image_url: "",
      })}
      lead={(stop) => <Thumb src={stop.image_url} />}
      title={(stop, i) => `${i + 1}. ${stop.title || "Nova paragem"}`}
      detail={(stop) =>
        stop.lat === null || stop.lng === null
          ? "Falta o local"
          : stop.description || "Sem texto"
      }
    >
      {(stop, edit) => (
        <>
          <Place stop={stop} onPick={edit} />
          <div className={s.intro}>
            <Picture
              label="Foto da paragem"
              folder="stages"
              shape="wide"
              value={stop.image_url}
              onChange={(image_url) => edit({ image_url })}
            />
            <div className={s.fields}>
              <Line
                label="Nome"
                value={stop.title}
                onChange={(title) => edit({ title })}
              />
              <Text
                label="O que acontece aqui"
                value={stop.description}
                onChange={(description) => edit({ description })}
              />
            </div>
          </div>
        </>
      )}
    </Rows>
  );
}
function Text({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className={s.field}>
      <span className={s.label}>{label}</span>
      <textarea
        rows={3}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}

export function Team() {
  const { lang } = useEditing();
  const en = lang === "en";
  return (
    <Rows
      list="team"
      add="Juntar uma pessoa"
      one="Pessoa retirada"
      make={() => ({
        id: crypto.randomUUID(),
        name: "",
        role: "Guia espiritual",
        role_en: "",
        country: "PT",
        image_url: "",
        is_special_guest: false,
        description: "",
        description_en: "",
      })}
      lead={(member) => <Thumb round src={member.image_url} />}
      title={(member) => member.name || "Nova pessoa"}
      detail={(member) =>
        [
          (en && member.role_en) || member.role,
          member.is_special_guest && "Convidado especial",
          !en && isRichTextEmpty(member.description) && "Sem biografia",
        ]
          .filter(Boolean)
          .join(" · ")
      }
    >
      {(member, edit, before) => (
        <>
          <div className={en ? s.fields : s.intro}>
            {!en && (
              <Picture
                label="Fotografia"
                folder="team"
                shape="round"
                value={member.image_url}
                onChange={(image_url) => edit({ image_url })}
              />
            )}
            <div className={s.fields}>
              {!en && (
                <div className={s.named}>
                  <Line
                    label="Nome"
                    value={member.name}
                    onChange={(name) => edit({ name })}
                  />
                  <Line
                    label="País"
                    maxLength={2}
                    value={member.country}
                    onChange={(country) =>
                      edit({ country: country.toUpperCase() })
                    }
                  />
                </div>
              )}
              <Words
                label="Função"
                pt={member.role}
                en={member.role_en}
                onPt={(role) => edit({ role })}
                onEn={(role_en) => edit({ role_en })}
                stale={isStale(before, member, "role", "role_en")}
              />
              {!en && (
                <Switch
                  label="Convidado especial"
                  note="Aparece em destaque na página."
                  checked={member.is_special_guest}
                  onChange={(is_special_guest) => edit({ is_special_guest })}
                />
              )}
            </div>
          </div>
          <Words
            label="Biografia"
            kind="rich"
            pt={member.description}
            en={member.description_en}
            onPt={(description) => edit({ description })}
            onEn={(description_en) => edit({ description_en })}
            stale={isStale(before, member, "description", "description_en")}
          />
        </>
      )}
    </Rows>
  );
}
