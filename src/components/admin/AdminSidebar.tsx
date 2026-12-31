"use client";
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type MouseEvent,
} from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LayoutGroup, motion, useReducedMotion } from "framer-motion";
import {
  ArrowUpRight,
  ChevronRight,
  ExternalLink,
  LogOut,
  PanelLeft,
  Pin,
  Search,
  X,
} from "lucide-react";
import { useAdminNotifications } from "../../context/AdminNotificationContext";
import { supabaseBrowser } from "../../lib/supabase-browser";
import {
  MENU,
  currentPage,
  entryWith,
  searchMenu,
  type MenuEntry,
} from "./sidebar/menu";
import s from "./sidebar/sidebar.module.css";

// Every page draws its own menu. What it remembers here makes it look like one.
const memory = { open: null as string | null, scroll: 0, peek: false };

const PIN_KEY = "admin:sidebar-pinned";
const pinListeners = new Set<() => void>();
let pinFallback = false;
const readPin = () => {
  try {
    return localStorage.getItem(PIN_KEY) === "1";
  } catch {
    return pinFallback;
  }
};
function setPin(pinned: boolean) {
  pinFallback = pinned;
  try {
    localStorage.setItem(PIN_KEY, pinned ? "1" : "0");
  } catch {}
  pinListeners.forEach((listener) => listener());
}
const watchPin = (listener: () => void) => {
  pinListeners.add(listener);
  return () => void pinListeners.delete(listener);
};

// Below this width the open menu always goes over the page.
const MEDIUM = "(min-width: 768px) and (max-width: 1279px)";
const watchMedium = (listener: () => void) => {
  const media = matchMedia(MEDIUM);
  media.addEventListener("change", listener);
  return () => media.removeEventListener("change", listener);
};

const isPlainClick = (e: MouseEvent) =>
  e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;

/** Follows an area while it unfolds, so its pages never open out of sight. */
function follow(row: HTMLElement) {
  const nav = row.closest("nav");
  const item = row.closest("li");
  if (!nav || !item) return;
  const end = performance.now() + 700;
  const step = () => {
    const view = nav.getBoundingClientRect();
    const box = item.getBoundingClientRect();
    const hidden = box.bottom + 24 - view.bottom;
    const room = box.top - 8 - view.top;
    if (hidden > 0 && room > 0) nav.scrollTop += Math.min(hidden, room);
    if (performance.now() < end) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

function Count({ value }: { value: number }) {
  return value > 0 ? (
    <span className={s.count}>{value > 99 ? "99+" : value}</span>
  ) : null;
}

function Menu({
  rail,
  pinned,
  onPin,
  onOpen,
  onLeave,
  onGo,
}: {
  /** Only the icons are showing. */
  rail: boolean;
  pinned?: boolean;
  /** Missing where there is no room to keep it open. */
  onPin?: () => void;
  onOpen?: () => void;
  /** Set when the menu can be closed: the sheet, or the column on tablets. */
  onLeave?: () => void;
  onGo?: () => void;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const reduced = useReducedMotion();
  const group = useId();
  const { counts } = useAdminNotifications();
  const here = currentPage(pathname);
  // The mark moves with the click, before the page has loaded.
  const [going, setGoing] = useState<string | null>(null);
  const active = going ?? here;
  const [open, setOpen] = useState(() =>
    rail ? null : (entryWith(here) ?? memory.open),
  );
  const [query, setQuery] = useState("");
  const search = useRef<HTMLInputElement>(null);
  const results = searchMenu(query);
  const railNow = useRef(rail);
  useEffect(() => {
    railNow.current = rail;
    if (!rail) return;
    // It opens folded, so nothing moves away from under the cursor.
    setOpen(null);
    setQuery("");
    search.current?.blur();
  }, [rail]);

  useEffect(() => {
    setGoing(null);
    const owner = entryWith(currentPage(pathname));
    if (owner && !railNow.current) setOpen(owner);
  }, [pathname]);
  useEffect(() => {
    memory.open = open;
  }, [open]);
  useEffect(() => {
    if (!onOpen) return;
    const focusSearch = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        e.key !== "/" ||
        e.metaKey ||
        e.ctrlKey ||
        target?.closest("input, textarea, select, dialog") ||
        target?.isContentEditable ||
        !search.current?.offsetParent
      )
        return;
      e.preventDefault();
      onOpen();
      search.current.focus();
    };
    window.addEventListener("keydown", focusSearch);
    return () => window.removeEventListener("keydown", focusSearch);
  }, [onOpen]);

  function go(href: string, newTab?: boolean) {
    return (e: MouseEvent) => {
      if (!isPlainClick(e)) return;
      if (!newTab) setGoing(href);
      setQuery("");
      onGo?.();
    };
  }
  async function logout() {
    await supabaseBrowser.auth.signOut();
    router.replace("/");
  }
  const mark = (
    <motion.i
      layoutId="mark"
      layoutDependency={active}
      className={s.mark}
      transition={
        reduced
          ? { duration: 0 }
          : { type: "spring", stiffness: 480, damping: 30 }
      }
    />
  );

  function entryRow(entry: MenuEntry) {
    const { icon: Icon, label, href, pages } = entry;
    const isOpen = !rail && open === label;
    const inside = pages?.some((page) => page.href === active);
    const marked = active === href || (!!inside && !isOpen);
    // Once open, the page that owns the number shows it.
    const handed = isOpen && pages?.some((page) => page.count === entry.count);
    const badge = entry.count && !handed ? counts[entry.count] : 0;
    const content = (
      <>
        <Icon size={20} strokeWidth={1.75} />
        <span className={s.label}>{label}</span>
        <Count value={badge} />
      </>
    );
    const toggle = (e: MouseEvent<HTMLElement>) => {
      if (!isOpen) follow(e.currentTarget);
      if (rail) {
        onOpen?.();
        setOpen(label);
      } else setOpen(isOpen ? null : label);
    };
    return (
      <li key={label}>
        <div
          className={s.row}
          data-on={marked || inside || undefined}
        >
          {marked && mark}
          {href ? (
            <Link
              href={href}
              className={s.main}
              aria-current={active === href ? "page" : undefined}
              onClick={go(href)}
            >
              {content}
            </Link>
          ) : (
            <button
              type="button"
              className={s.main}
              aria-expanded={isOpen}
              onClick={toggle}
            >
              {content}
              <ChevronRight size={16} className={s.chevron} />
            </button>
          )}
          {href && pages && (
            <button
              type="button"
              className={s.more}
              tabIndex={rail ? -1 : undefined}
              aria-expanded={isOpen}
              aria-label={`Mais em ${label}`}
              onClick={toggle}
            >
              <ChevronRight size={16} className={s.chevron} />
            </button>
          )}
        </div>
        {pages && (
          <motion.div
            className={s.fold}
            data-open={isOpen || undefined}
            initial={false}
            animate={{ height: isOpen ? "auto" : 0 }}
            transition={
              reduced
                ? { duration: 0 }
                : isOpen
                  ? // The rows below give a little and settle.
                    { type: "spring", stiffness: 340, damping: 21, mass: 0.9 }
                  : { duration: 0.24, ease: [0.4, 0, 0.2, 1] }
            }
          >
            <ul>
              {pages.map((page, i) => (
                <li
                  key={page.href}
                  className={s.page}
                  data-on={page.href === active || undefined}
                  style={{ "--i": i } as CSSProperties}
                >
                  {page.href === active && isOpen && mark}
                  <Link
                    href={page.href}
                    target={page.newTab ? "_blank" : undefined}
                    aria-current={page.href === active ? "page" : undefined}
                    onClick={go(page.href, page.newTab)}
                  >
                    {page.label}
                    {page.newTab && <ArrowUpRight size={14} />}
                    {page.count && <Count value={counts[page.count]} />}
                  </Link>
                </li>
              ))}
            </ul>
          </motion.div>
        )}
      </li>
    );
  }

  return (
    <LayoutGroup id={group}>
      <div className={s.head}>
        <div className={s.search}>
          <Search size={17} strokeWidth={2} />
          <input
            ref={search}
            value={query}
            tabIndex={rail ? -1 : undefined}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape" && query) {
                e.preventDefault();
                setQuery("");
              }
              const first = results[0];
              if (e.key !== "Enter" || !first) return;
              setQuery("");
              onGo?.();
              if (first.newTab) window.open(first.href, "_blank", "noopener");
              else {
                setGoing(first.href);
                router.push(first.href);
              }
            }}
            placeholder="Procurar"
            aria-label="Procurar no menu"
          />
          {query ? (
            <button
              type="button"
              aria-label="Limpar"
              onClick={() => {
                setQuery("");
                search.current?.focus();
              }}
            >
              <X size={15} />
            </button>
          ) : (
            onOpen && <kbd>/</kbd>
          )}
        </div>
        {rail ? (
          <button
            type="button"
            className={s.toggle}
            aria-label="Abrir menu"
            onClick={onOpen}
          >
            <PanelLeft size={19} strokeWidth={1.75} />
          </button>
        ) : onPin ? (
          <button
            type="button"
            className={s.toggle}
            aria-pressed={pinned}
            aria-label="Manter o menu aberto"
            title={pinned ? "Encolher sozinho" : "Manter aberto"}
            onClick={onPin}
          >
            <Pin size={18} strokeWidth={1.75} />
          </button>
        ) : (
          <button
            type="button"
            className={s.toggle}
            aria-label="Fechar menu"
            onClick={onLeave}
          >
            <X size={20} />
          </button>
        )}
      </div>

      <motion.nav
        layoutScroll
        className={s.nav}
        aria-label="Menu do admin"
        ref={(element) => {
          if (element && !element.dataset.ready) {
            element.dataset.ready = "1";
            element.scrollTop = memory.scroll;
          }
        }}
        onScroll={(e) => {
          memory.scroll = e.currentTarget.scrollTop;
        }}
      >
        {query.trim() ? (
          results.length ? (
            <ul className={s.results}>
              {results.map(({ entry, ...page }) => (
                <li key={page.href}>
                  <Link
                    href={page.href}
                    target={page.newTab ? "_blank" : undefined}
                    onClick={go(page.href, page.newTab)}
                  >
                    <entry.icon size={20} strokeWidth={1.75} />
                    <span>
                      {page.label}
                      {page.label !== entry.label && (
                        <small>{entry.label}</small>
                      )}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className={s.empty}>Nada com “{query.trim()}”.</p>
          )
        ) : (
          MENU.map((section, i) => (
            <section key={i} aria-label={section.label ?? "Principal"}>
              {section.label && <h2>{section.label}</h2>}
              <ul>{section.entries.map(entryRow)}</ul>
            </section>
          ))
        )}
      </motion.nav>

      <div className={s.foot}>
        <Link href="/" title="Ver o site">
          <ExternalLink size={18} strokeWidth={1.75} />
          <span className={s.label}>Ver o site</span>
        </Link>
        <button type="button" onClick={() => void logout()} title="Sair">
          <LogOut size={18} strokeWidth={1.75} />
          <span className={s.label}>Sair</span>
        </button>
      </div>

    </LayoutGroup>
  );
}

/** The admin menu: a column on wide screens, a sheet from the left on small ones. */
export default function AdminSidebar({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const wantsPin = useSyncExternalStore(watchPin, readPin, () => false);
  const medium = useSyncExternalStore(
    watchMedium,
    () => matchMedia(MEDIUM).matches,
    () => false,
  );
  const pinned = wantsPin && !medium;
  // A page change draws the menu again: it must not close under the cursor.
  const [peek, setPeek] = useState(() => memory.peek);
  const rail = !pinned && !peek;
  const column = useRef<HTMLElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const show = useCallback(() => {
    clearTimeout(timer.current);
    setPeek(true);
  }, []);
  const hide = useCallback(() => {
    clearTimeout(timer.current);
    setPeek(false);
  }, []);
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    memory.peek = peek;
    if (!peek || pinned) return;
    let away = false;
    const leave = () => {
      if (away) return;
      away = true;
      clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        // Someone typing in the search has moved the mouse out of the way.
        if (!column.current?.querySelector("input:focus")) setPeek(false);
      }, 280);
    };
    const move = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      if (!column.current?.contains(e.target as Node)) return leave();
      if (away) clearTimeout(timer.current);
      away = false;
    };
    const press = (e: PointerEvent) => {
      if (!column.current?.contains(e.target as Node)) hide();
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented) hide();
    };
    const root = document.documentElement;
    document.addEventListener("pointermove", move);
    document.addEventListener("pointerdown", press);
    document.addEventListener("keydown", escape);
    root.addEventListener("mouseleave", leave);
    return () => {
      document.removeEventListener("pointermove", move);
      document.removeEventListener("pointerdown", press);
      document.removeEventListener("keydown", escape);
      root.removeEventListener("mouseleave", leave);
    };
  }, [peek, pinned, hide]);
  const dialog = useRef<HTMLDialogElement>(null);
  const [used, setUsed] = useState(false);
  if (open && !used) setUsed(true);
  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (open && !element.open) element.showModal();
    if (!open && element.open) element.close();
    if (!open) return;
    // On a wide screen the column is back and the sheet would only block the page.
    const wide = matchMedia("(min-width: 768px)");
    wide.addEventListener("change", onClose);
    return () => wide.removeEventListener("change", onClose);
  }, [open, onClose]);
  return (
    <>
      <aside
        ref={column}
        className={s.column}
        data-rail={rail || undefined}
        data-pinned={pinned || undefined}
        onPointerEnter={(e) => {
          if (e.pointerType !== "mouse" || !rail) return;
          // A short wait, so that crossing the edge does not open it.
          clearTimeout(timer.current);
          timer.current = setTimeout(() => setPeek(true), 110);
        }}
        onPointerLeave={() => {
          if (rail) clearTimeout(timer.current);
        }}
        onFocus={(e) => {
          if (rail && e.target.matches(":focus-visible")) show();
        }}
        onBlur={(e) => {
          const next = e.relatedTarget;
          if (peek && next && !e.currentTarget.contains(next)) hide();
        }}
      >
        <div className={s.menu}>
          <Menu
            rail={rail}
            pinned={pinned}
            onPin={
              medium
                ? undefined
                : () => {
                    setPin(!pinned);
                    setPeek(pinned);
                  }
            }
            onOpen={show}
            onLeave={hide}
            onGo={() => {
              // With a mouse it closes when the cursor leaves.
              if (!matchMedia("(hover: hover)").matches) hide();
            }}
          />
        </div>
      </aside>
      <dialog
        ref={dialog}
        className={s.sheet}
        aria-label="Menu"
        onClose={onClose}
        onMouseDown={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <div className={s.menu}>
          {used && <Menu rail={false} onLeave={onClose} onGo={onClose} />}
        </div>
      </dialog>
    </>
  );
}
