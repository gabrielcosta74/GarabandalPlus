"use client";
import {
  createContext,
  useContext,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { ImagePlus, Languages, LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import {
  isRichTextEmpty,
  richTextToPlain,
} from "../../../../lib/rich-text";
import { supabaseBrowser } from "../../../../lib/supabase-browser";
import RichTextField from "../../RichTextField";
import { price } from "../../dashboard/format";
import { readAmount } from "../PaymentForms";
import type { Draft, Form, Lang } from "./draft";
import { translate } from "./translate";
import s from "./site.module.css";

export type Editing = {
  lang: Lang;
  base: Draft;
  draft: Draft;
  change: (edit: (draft: Draft) => Draft) => void;
};
export const EditingContext = createContext<Editing | null>(null);
export function useEditing() {
  const editing = useContext(EditingContext)!;
  const set = <K extends keyof Form>(key: K, value: Form[K]) =>
    editing.change((draft) => ({
      ...draft,
      form: { ...draft.form, [key]: value },
    }));
  return { ...editing, form: editing.draft.form, set };
}

type WordKey = {
  [K in keyof Form]: Form[K] extends string ? K : never;
}[keyof Form];

export function Group({
  title,
  note,
  children,
}: {
  title: string;
  note?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className={s.group}>
      <h3>{title}</h3>
      {note && <p className={s.note}>{note}</p>}
      <div className={s.fields}>{children}</div>
    </section>
  );
}

/** Words that exist in Portuguese and in English: shows one at a time. */
export function Words({
  label,
  pt,
  en,
  onPt,
  onEn,
  kind = "line",
  rows = 4,
  hint,
  example,
  stale,
}: {
  label: string;
  pt: string;
  en: string;
  onPt: (value: string) => void;
  onEn: (value: string) => void;
  kind?: "line" | "rich" | "list";
  rows?: number;
  hint?: ReactNode;
  example?: string;
  /** The Portuguese changed and the English stayed as it was. */
  stale?: boolean;
}) {
  const { lang } = useContext(EditingContext)!;
  const id = useId();
  const [busy, setBusy] = useState(false);
  const english = lang === "en";
  const value = english ? en : pt;
  const write = english ? onEn : onPt;
  const run = async () => {
    setBusy(true);
    try {
      onEn((await translate([{ source: pt, list: kind === "list" }]))[0]);
      if (!english) toast.success("Inglês atualizado");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Não foi possível traduzir.",
      );
    } finally {
      setBusy(false);
    }
  };
  const source = !isRichTextEmpty(pt);
  const offer = english ? source : !!stale;
  return (
    <div className={s.field}>
      <div className={s.label}>
        <label htmlFor={id}>{label}</label>
        {offer && (
          <button type="button" onClick={run} disabled={busy}>
            {busy ? (
              <LoaderCircle size={15} className={s.spin} />
            ) : (
              <Languages size={15} />
            )}
            {english
              ? isRichTextEmpty(en)
                ? "Traduzir"
                : "Traduzir outra vez"
              : "Atualizar o inglês"}
          </button>
        )}
      </div>
      {kind === "rich" ? (
        <div className={s.rich}>
          <RichTextField
            key={lang}
            value={value}
            onChange={write}
            minRows={rows}
            placeholder={(!english && example) || ""}
            ariaLabel={label}
          />
        </div>
      ) : kind === "list" ? (
        <textarea
          id={id}
          rows={rows}
          style={{ "--rows": rows } as CSSProperties}
          value={value}
          placeholder={english ? "" : example}
          onChange={(e) => write(e.target.value)}
        />
      ) : (
        <input
          id={id}
          value={value}
          placeholder={english ? "" : example}
          onChange={(e) => write(e.target.value)}
        />
      )}
      {english ? (
        source ? (
          <p className={s.original}>
            {kind === "list" ? pt : richTextToPlain(pt)}
          </p>
        ) : (
          <p className={s.hint}>Ainda não está escrito em português.</p>
        )
      ) : (
        hint && <p className={s.hint}>{hint}</p>
      )}
    </div>
  );
}

/** The same, for words kept in the trip itself. */
export function FormWords({
  pt,
  en,
  ...rest
}: {
  pt: WordKey;
  en: WordKey;
} & Omit<
  Parameters<typeof Words>[0],
  "pt" | "en" | "onPt" | "onEn" | "stale"
>) {
  const { form, base, set } = useEditing();
  return (
    <Words
      {...rest}
      pt={form[pt]}
      en={form[en]}
      onPt={(value) => set(pt, value)}
      onEn={(value) => set(en, value)}
      stale={isStale(base.form, form, pt, en)}
    />
  );
}
export const isStale = <T,>(
  base: T | undefined,
  now: T,
  pt: keyof T,
  en: keyof T,
) =>
  !!base &&
  base[pt] !== now[pt] &&
  base[en] === now[en] &&
  !isRichTextEmpty(String(now[en] ?? ""));

export function Line({
  label,
  value,
  onChange,
  hint,
  example,
  before,
  maxLength,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  hint?: ReactNode;
  example?: string;
  before?: string;
  maxLength?: number;
}) {
  const id = useId();
  return (
    <div className={s.field}>
      <div className={s.label}>
        <label htmlFor={id}>{label}</label>
      </div>
      <div className={s.box}>
        {before && <span>{before}</span>}
        <input
          id={id}
          value={value}
          placeholder={example}
          maxLength={maxLength}
          onChange={(e) => onChange(e.target.value)}
        />
      </div>
      {hint && <p className={s.hint}>{hint}</p>}
    </div>
  );
}

export { price };
export const readFigure = (typed: string) =>
  /^0+([.,]0*)?$/.test(typed.trim()) ? 0 : readAmount(typed);
/** A number typed as people write it: "1.850", "1850,50". */
export function Figure({
  label,
  value,
  onChange,
  unit,
  whole,
  hint,
  example,
  bare,
}: {
  label: string;
  value: number | null;
  onChange: (value: number | null) => void;
  unit?: string;
  whole?: boolean;
  hint?: ReactNode;
  example?: string;
  /** Only the box: the label is read out but not shown. */
  bare?: boolean;
}) {
  const id = useId();
  const [typed, setTyped] = useState<string | null>(null);
  const box = (
    <div className={s.box} data-figure>
      <input
        id={id}
        aria-label={bare ? label : undefined}
        inputMode={whole ? "numeric" : "decimal"}
        placeholder={example}
        value={typed ?? (value === null ? "" : String(value).replace(".", ","))}
        onChange={(e) => {
          const text = e.target.value.replace(whole ? /\D/g : /[^\d.,]/g, "");
          setTyped(text);
          onChange(readFigure(text));
        }}
        onBlur={() => setTyped(null)}
      />
      {unit && <span>{unit}</span>}
    </div>
  );
  if (bare) return box;
  return (
    <div className={s.field}>
      <div className={s.label}>
        <label htmlFor={id}>{label}</label>
      </div>
      {box}
      {hint && <p className={s.hint}>{hint}</p>}
    </div>
  );
}

export function When({
  label,
  value,
  onChange,
  min,
  time,
  hint,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  min?: string;
  time?: boolean;
  hint?: ReactNode;
}) {
  const id = useId();
  return (
    <div className={s.field}>
      <div className={s.label}>
        <label htmlFor={id}>{label}</label>
      </div>
      <input
        id={id}
        type={time ? "datetime-local" : "date"}
        value={value}
        min={min || undefined}
        onChange={(e) => onChange(e.target.value)}
      />
      {hint && <p className={s.hint}>{hint}</p>}
    </div>
  );
}

export function Switch({
  label,
  note,
  checked,
  onChange,
}: {
  label: string;
  note?: ReactNode;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <label className={s.switch}>
      <span>
        <b>{label}</b>
        {note && <small>{note}</small>}
      </span>
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      <i aria-hidden />
    </label>
  );
}

const PICTURES = "image/jpeg,image/png,image/webp,image/avif,image/gif";
/** Stores a picture and returns its address. The one it replaces is kept:
 * a duplicated trip may still be showing it. */
async function upload(file: File, folder: string) {
  if (!PICTURES.split(",").includes(file.type))
    throw new Error("Escolha uma foto em JPG, PNG ou WebP.");
  const kind = file.type.split("/")[1].replace("jpeg", "jpg");
  const path = `pilgrimages/${folder}/${crypto.randomUUID()}.${kind}`;
  const bucket = supabaseBrowser.storage.from("site-content");
  const { error } = await bucket.upload(path, file, { contentType: file.type });
  if (error) throw new Error("Não foi possível enviar a foto. Tente outra vez.");
  return bucket.getPublicUrl(path).data.publicUrl;
}

/** Opens the file picker, sends what was chosen and hands over the addresses. */
export function Upload({
  folder,
  many,
  onDone,
  className,
  children,
  label,
}: {
  folder: string;
  many?: boolean;
  onDone: (urls: string[]) => void;
  className?: string;
  children: ReactNode;
  label?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [left, setLeft] = useState(0);
  const send = async (files: File[]) => {
    setLeft(files.length);
    const urls: string[] = [];
    try {
      for (const file of files) {
        urls.push(await upload(file, folder));
        setLeft((n) => n - 1);
      }
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setLeft(0);
      // The ones that did arrive are kept even if a later one failed.
      if (urls.length) onDone(urls);
    }
  };
  return (
    <>
      <button
        type="button"
        className={className}
        aria-label={label}
        disabled={left > 0}
        onClick={() => input.current?.click()}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          const files = [...e.dataTransfer.files];
          if (files.length) void send(many ? files : files.slice(0, 1));
        }}
      >
        {left > 0 ? (
          <>
            <LoaderCircle size={18} className={s.spin} />
            {many && left > 1 ? `Faltam ${left}` : "A enviar"}
          </>
        ) : (
          children
        )}
      </button>
      <input
        ref={input}
        type="file"
        hidden
        multiple={many}
        accept={PICTURES}
        onChange={(e) => {
          const files = [...(e.target.files || [])];
          e.target.value = "";
          if (files.length) void send(files);
        }}
      />
    </>
  );
}

/** One picture: shown as it is, with what can be done to it right below. */
export function Picture({
  label,
  value,
  onChange,
  folder,
  shape,
  empty = "Escolher foto",
  hint,
}: {
  label: string;
  value: string;
  onChange: (url: string) => void;
  folder: string;
  shape: "poster" | "wide" | "round";
  empty?: string;
  hint?: ReactNode;
}) {
  const [linking, setLinking] = useState(false);
  return (
    <div className={s.picture} data-shape={shape}>
      <Upload
        folder={folder}
        className={s.frame}
        label={value ? `${label}: trocar` : `${label}: escolher`}
        onDone={([url]) => onChange(url)}
      >
        {value ? (
          <img src={value} alt="" />
        ) : (
          <span>
            <ImagePlus size={22} />
            {empty}
          </span>
        )}
      </Upload>
      <div className={s.under}>
        {linking ? (
          <input
            autoFocus
            aria-label={`${label}: endereço`}
            placeholder="https://"
            defaultValue={value}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.currentTarget.blur();
              if (e.key === "Escape") setLinking(false);
            }}
            onBlur={(e) => {
              onChange(e.target.value.trim());
              setLinking(false);
            }}
          />
        ) : (
          <>
            <button type="button" onClick={() => setLinking(true)}>
              Usar um link
            </button>
            {value && (
              <button type="button" onClick={() => onChange("")}>
                Retirar
              </button>
            )}
          </>
        )}
        {hint && <p className={s.hint}>{hint}</p>}
      </div>
    </div>
  );
}
