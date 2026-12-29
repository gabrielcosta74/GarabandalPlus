"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { Languages, LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import { Confirm } from "../Confirm";
import { Essentials, Prices, Travel } from "./basics";
import {
  missing,
  missingInFull,
  PARTS,
  problems,
  TRANSLATED,
  untranslated,
  type Lang,
  type Part,
} from "./draft";
import { EditingContext, type Editing } from "./fields";
import { Launch } from "./Launch";
import { Program, Stops, Team } from "./lists";
import { Preview } from "./Preview";
import { translate } from "./translate";
import type { Site } from "./useSite";
import type { SeatUse } from "../order";
import s from "./site.module.css";

const names = (parts: Part[]) =>
  parts
    .map((key) => PARTS.find((part) => part.key === key)!.label)
    .join(", ")
    .replace(/, ([^,]+)$/, " e $1");

export function SitePage({
  id,
  site,
  part,
  onPart,
  use,
  onGuests,
  onSaved,
}: {
  id: string;
  site: Site;
  part: Part;
  onPart: (part: Part) => void;
  /** Who has the seats now. */
  use?: SeatUse;
  onGuests: () => void;
  onSaved: () => void;
}) {
  const { base, draft, change, changed, dirty, saving, discard } = site;
  const router = useRouter();
  const top = useRef<HTMLDivElement>(null);
  const [lang, setLang] = useState<Lang>("pt");
  const [translating, setTranslating] = useState(false);
  const [problem, setProblem] = useState("");
  const [undoing, setUndoing] = useState(false);
  const [leaving, setLeaving] = useState<string | null>(null);

  const english = TRANSLATED.includes(part) && lang === "en";
  const editing = useMemo<Editing | null>(
    () =>
      base && draft
        ? { base, draft, change, lang: english ? "en" : "pt" }
        : null,
    [base, draft, change, english],
  );
  const left = useMemo(() => (draft ? untranslated(draft) : []), [draft]);

  // On a phone the parts are in a row that slides: the open one stays in view.
  const ready = !!draft;
  const menu = useRef<HTMLElement>(null);
  useEffect(() => {
    const nav = menu.current;
    const open = nav?.querySelector<HTMLElement>("[aria-current]");
    if (nav && open)
      nav.scrollTo({
        left: open.offsetLeft - (nav.clientWidth - open.offsetWidth) / 2,
        behavior: "smooth",
      });
  }, [part, ready]);

  const go = (next: Part) => {
    onPart(next);
    // Long parts start at their top, without moving the page when it is there.
    if (top.current && top.current.getBoundingClientRect().top < 0)
      top.current.scrollIntoView({ behavior: "instant", block: "start" });
  };
  const save = async () => {
    if (!draft || saving) return;
    const [stop] = problems(draft);
    if (stop) {
      setProblem(stop.text);
      setLang("pt");
      if (stop.part !== part) go(stop.part);
      return;
    }
    setProblem("");
    try {
      await site.save();
      toast.success("Guardado");
    } catch (error) {
      setProblem(
        error instanceof Error ? error.message : "Não foi possível guardar.",
      );
    }
    onSaved();
  };
  useEffect(() => {
    if (!dirty) setProblem("");
  }, [dirty]);

  const saveNow = useRef(save);
  saveNow.current = save;
  useEffect(() => {
    if (!dirty) return;
    const keys = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        void saveNow.current();
      }
    };
    // A link to another page asks first. The browser's own back button does
    // not, but the edits are waiting when the admin returns.
    const links = (event: MouseEvent) => {
      const link = (event.target as Element).closest?.("a");
      if (
        !link?.href ||
        link.target === "_blank" ||
        event.button ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        new URL(link.href).origin !== location.origin ||
        new URL(link.href).pathname === location.pathname
      )
        return;
      event.preventDefault();
      event.stopPropagation();
      setLeaving(link.href);
    };
    window.addEventListener("keydown", keys);
    document.addEventListener("click", links, true);
    return () => {
      window.removeEventListener("keydown", keys);
      document.removeEventListener("click", links, true);
    };
  }, [dirty]);

  if (!editing || !base || !draft)
    return site.failed ? (
      <div role="alert" className={s.empty}>
        <p>Não foi possível carregar a página do site.</p>
        <button type="button" onClick={() => void site.load()}>
          Tentar outra vez
        </button>
      </div>
    ) : (
      <div role="status" aria-label="A carregar" className={s.loading}>
        <LoaderCircle size={26} className={s.spin} />
      </div>
    );

  const translateAll = async () => {
    setTranslating(true);
    try {
      const words = await translate(left);
      change((now) =>
        left.reduce((next, item, i) => item.apply(next, words[i]), now),
      );
      toast.success(
        `${left.length} ${left.length === 1 ? "texto traduzido" : "textos traduzidos"}. Reveja e guarde.`,
      );
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Não foi possível traduzir.",
      );
    } finally {
      setTranslating(false);
    }
  };
  const note = (key: Part) => {
    if (lang === "en" && TRANSLATED.includes(key)) {
      const n = untranslated(draft, key).length;
      return n ? `${n} por traduzir` : "";
    }
    return missing(draft, key);
  };
  const publishing =
    base.form.status === "draft" && draft.form.status !== "draft";
  const hiding = base.form.status !== "draft" && draft.form.status === "draft";

  return (
    <EditingContext.Provider value={editing}>
      <div ref={top} className={s.site} data-wide={part === "ver" || undefined}>
        <nav ref={menu} className={s.parts} aria-label="Partes da página">
          {PARTS.map(({ key, label }) => (
            <button
              key={key}
              type="button"
              aria-current={part === key ? "page" : undefined}
              onClick={() => go(key)}
            >
              <b>
                {label}
                {changed.includes(key) && (
                  <i role="img" aria-label="por guardar" />
                )}
              </b>
              {note(key) && <small>{note(key)}</small>}
            </button>
          ))}
        </nav>
        <div key={part} className={s.part}>
          <header>
            <h2>{PARTS.find(({ key }) => key === part)!.label}</h2>
            {english && left.length > 0 && (
              <button
                type="button"
                className={s.all}
                disabled={translating}
                onClick={translateAll}
              >
                {translating ? (
                  <LoaderCircle size={17} className={s.spin} />
                ) : (
                  <Languages size={17} />
                )}
                {translating
                  ? "A traduzir"
                  : `Traduzir o que falta (${left.length})`}
              </button>
            )}
            {TRANSLATED.includes(part) && (
              <div className={s.toggle} role="group" aria-label="Língua">
                <button
                  type="button"
                  aria-pressed={lang === "pt"}
                  onClick={() => setLang("pt")}
                >
                  Português
                </button>
                <button
                  type="button"
                  aria-pressed={lang === "en"}
                  onClick={() => setLang("en")}
                >
                  Inglês
                </button>
              </div>
            )}
          </header>
          {!english && missingInFull(draft, part) && (
            <p className={s.gaps}>{missingInFull(draft, part)}</p>
          )}
          {part === "essencial" && <Essentials use={use} onGuests={onGuests} />}
          {part === "precos" && <Prices />}
          {part === "viagem" && <Travel />}
          {part === "programa" && <Program />}
          {part === "mapa" && <Stops />}
          {part === "equipa" && <Team />}
          {part === "lancamento" && <Launch id={id} />}
          {part === "ver" && <Preview id={id} dirty={dirty} saves={site.saves} />}
        </div>
      </div>
      <div className={s.dock}>
        <AnimatePresence>
          {dirty && (
            <motion.div
              className={s.save}
              role="region"
              aria-label="Alterações por guardar"
              initial={{ y: 90, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 90, opacity: 0 }}
              transition={{ type: "spring", duration: 0.5, bounce: 0.22 }}
            >
              <p role={problem ? "alert" : undefined} data-bad={!!problem}>
                {problem || (
                  <>
                    <b>Por guardar</b> {names(changed)}
                  </>
                )}
              </p>
              <button
                type="button"
                disabled={saving}
                onClick={() => setUndoing(true)}
              >
                Anular
              </button>
              <button
                type="button"
                className={s.solid}
                disabled={saving}
                onClick={() => void save()}
              >
                {saving && <LoaderCircle size={17} className={s.spin} />}
                {publishing
                  ? "Guardar e publicar"
                  : hiding
                    ? "Guardar e esconder"
                    : "Guardar"}
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <Confirm
        open={undoing}
        title="Anular as alterações?"
        text={`Volta tudo ao que está guardado em ${names(changed)}.`}
        action="Anular"
        cancel="Continuar a editar"
        onClose={() => setUndoing(false)}
        onConfirm={discard}
      />
      <Confirm
        open={!!leaving}
        title="Sair sem guardar?"
        text="As alterações desta página perdem-se."
        action="Sair sem guardar"
        cancel="Continuar a editar"
        onClose={() => setLeaving(null)}
        onConfirm={() => {
          discard();
          const url = new URL(leaving!);
          router.push(url.pathname + url.search);
        }}
      />
    </EditingContext.Provider>
  );
}
