"use client";
import { useRef, useState } from "react";
import Link from "next/link";
import { Menu, MenuButton, MenuItem, MenuItems } from "@headlessui/react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  Archive,
  ChevronRight,
  Ellipsis,
  Menu as MenuIcon,
  Plus,
  Search,
  X,
} from "lucide-react";
import type { AdminPilgrimage } from "../../../lib/admin-pilgrimages";
import type { TripMoney } from "../../../lib/admin-dashboard/trips";
import { civilDay, money as amount } from "../../../lib/admin-dashboard/model";
import { useAdminMenu } from "../AdminLayout";
import { Cases } from "../dashboard/Attention";
import { Drawer } from "../dashboard/Drawer";
import dashboard from "../dashboard/dashboard.module.css";
import { groupTrips, shortTitle } from "./list";
import { TripCard, TripRow, type MoneyState } from "./Trip";
import { TripDialog, type Asked, type Copied } from "./TripDialog";
import { tripHref } from "./TripMenu";
import s from "./pilgrimages.module.css";

export function PilgrimageList({
  trips,
  failed,
  money,
  moneyFailed,
  onRetry,
  onDelete,
  onDuplicate,
}: {
  trips?: AdminPilgrimage[];
  failed: boolean;
  money?: Record<string, TripMoney>;
  moneyFailed: boolean;
  onRetry: () => void;
  onDelete: (id: string) => Promise<void>;
  onDuplicate: (id: string) => Promise<Copied>;
}) {
  const openMenu = useAdminMenu();
  const still = useReducedMotion();
  const input = useRef<HTMLInputElement>(null);
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState("");
  const [showTests, setShowTests] = useState(false);
  const [asked, setAsked] = useState<Asked | null>(null);
  const [lateId, setLateId] = useState<string | null>(null);

  const today = civilDay(new Date());
  const { ahead, over, tests } = groupTrips(trips || [], today, query);
  const found = ahead.length + over.length + tests.length;
  const testsOpen = showTests || !!query.trim();
  const state: MoneyState = money
    ? "ready"
    : moneyFailed
      ? "failed"
      : "loading";
  const act = (kind: Asked["kind"], item: AdminPilgrimage) =>
    setAsked({ kind, item });
  const late = trips?.find((trip) => trip.id === lateId);
  const lateItems = ((lateId && money?.[lateId]?.overdue) || []).map(
    // The panel already says which trip it is.
    (item) => ({ ...item, detail: item.detail.split(" · ").at(-1)! }),
  );

  const closeSearch = () => {
    setQuery("");
    setSearching(false);
    input.current?.blur();
  };
  const leaving = still
    ? { opacity: 0 }
    : { opacity: 0, height: 0, overflow: "hidden" };
  const line = (item: AdminPilgrimage) => (
    <motion.li key={item.id} exit={leaving}>
      <div className={s.line}>
        <TripRow
          item={item}
          money={money?.[item.id]}
          state={state}
          onAction={act}
        />
      </div>
    </motion.li>
  );
  return (
    <div className={s.page}>
      <header className={s.top}>
        <button
          type="button"
          className={`${s.round} ${s.burger}`}
          aria-label="Abrir menu"
          onClick={openMenu}
        >
          <MenuIcon size={20} />
        </button>
        <h1>Peregrinações</h1>
        <div className={s.tools}>
          <div className={s.search} data-open={searching || undefined}>
            <button
              type="button"
              aria-label="Procurar peregrinação"
              aria-expanded={searching}
              onClick={() => {
                setSearching(true);
                input.current?.focus();
              }}
            >
              <Search size={19} />
            </button>
            <input
              ref={input}
              value={query}
              placeholder="Procurar"
              aria-label="Procurar peregrinação"
              tabIndex={searching ? 0 : -1}
              onChange={(e) => setQuery(e.target.value)}
              onFocus={() => setSearching(true)}
              onBlur={() => {
                if (!query) setSearching(false);
              }}
              onKeyDown={(e) => {
                if (e.key === "Escape") closeSearch();
              }}
            />
            {query && (
              <button
                type="button"
                aria-label="Limpar"
                onMouseDown={(e) => e.preventDefault()}
                onClick={closeSearch}
              >
                <X size={17} />
              </button>
            )}
          </div>
          <Menu>
            <MenuButton className={s.round} aria-label="Mais opções">
              <Ellipsis size={20} />
            </MenuButton>
            <MenuItems anchor="bottom end" transition className={s.menu}>
              <MenuItem>
                <Link href="/admin/peregrinacoes/checkin-arquivo">
                  <Archive size={17} />
                  Arquivo de check-in
                </Link>
              </MenuItem>
            </MenuItems>
          </Menu>
          <Link
            href="/admin/peregrinacoes/nova"
            className={`${s.solid} ${s.create}`}
            aria-label="Nova peregrinação"
          >
            <Plus size={19} />
            <span>Nova peregrinação</span>
          </Link>
        </div>
      </header>

      {trips && moneyFailed && !money && (
        <p role="alert" className={s.notice}>
          Não foi possível ler os pagamentos.{" "}
          <button type="button" onClick={onRetry}>
            Tentar outra vez
          </button>
        </p>
      )}
      {!trips ? (
        failed ? (
          <div role="alert" className={s.empty}>
            <p>Não foi possível carregar as peregrinações.</p>
            <button type="button" onClick={onRetry}>
              Tentar outra vez
            </button>
          </div>
        ) : (
          <div role="status" aria-label="A carregar" className={s.loading}>
            <span />
            <span />
          </div>
        )
      ) : !found ? (
        <div role="status" className={s.empty}>
          <p>
            {query
              ? `Nenhuma peregrinação com «${query.trim()}».`
              : "Ainda não há peregrinações."}
          </p>
          {query && (
            <button type="button" onClick={closeSearch}>
              Ver todas
            </button>
          )}
        </div>
      ) : (
        <>
          {!query && !ahead.length && (
            <p className={s.none}>Não há viagens marcadas.</p>
          )}
          <ul className={s.cards}>
            <AnimatePresence initial={false}>
              {ahead.map((item, i) => (
                <motion.li
                  key={item.id}
                  exit={leaving}
                  style={{ "--i": i } as React.CSSProperties}
                >
                  <article className={s.card}>
                    <TripCard
                      item={item}
                      today={today}
                      money={money?.[item.id]}
                      state={state}
                      onAction={act}
                      onOverdue={() => setLateId(item.id)}
                    />
                  </article>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
          <div>
            {over.length > 0 && (
              <section aria-labelledby="over">
                <h2 id="over" className={s.heading}>
                  Terminadas
                </h2>
                <ul>
                  <AnimatePresence initial={false}>
                    {over.map(line)}
                  </AnimatePresence>
                </ul>
              </section>
            )}
            {tests.length > 0 && (
              <section aria-label="Peregrinações de teste" className={s.tests}>
                <button
                  type="button"
                  aria-expanded={testsOpen}
                  aria-controls="tests"
                  onClick={() => setShowTests(!testsOpen)}
                >
                  <ChevronRight size={17} />
                  {tests.length === 1
                    ? "1 peregrinação de teste"
                    : `${tests.length} peregrinações de teste`}
                </button>
                <motion.div
                  id="tests"
                  className={s.fold}
                  data-open={testsOpen || undefined}
                  initial={false}
                  animate={{ height: testsOpen ? "auto" : 0 }}
                  transition={
                    still
                      ? { duration: 0 }
                      : testsOpen
                        ? {
                            type: "spring",
                            stiffness: 340,
                            damping: 26,
                            mass: 0.9,
                          }
                        : { duration: 0.24, ease: [0.4, 0, 0.2, 1] }
                  }
                >
                  <ul>
                    <AnimatePresence initial={false}>
                      {tests.map(line)}
                    </AnimatePresence>
                  </ul>
                </motion.div>
              </section>
            )}
          </div>
        </>
      )}

      <TripDialog
        asked={asked}
        money={asked ? money?.[asked.item.id] : undefined}
        onClose={() => setAsked(null)}
        onDelete={onDelete}
        onDuplicate={onDuplicate}
      />
      <div className={dashboard.dashboard}>
        <Drawer
          open={!!late}
          onClose={() => setLateId(null)}
          title="Reservas em atraso"
        >
          {late && (
            <Cases
              items={lateItems}
              count={lateItems.length}
              hint={`${shortTitle(late.title)} · ${amount(lateItems.reduce((sum, item) => sum + (item.amount || 0), 0))} já deviam ter sido pagos.`}
              href={`${tripHref(late.id)}?tab=bookings`}
              all="Abrir inscrições"
            />
          )}
        </Drawer>
      </div>
    </div>
  );
}
