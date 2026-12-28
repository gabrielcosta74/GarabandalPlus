"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ChevronLeft,
  Menu as MenuIcon,
  UsersRound,
} from "lucide-react";
import useSWR from "swr";
import { Toaster } from "sonner";
import { adminFetch } from "../../../lib/admin-fetch";
import { civilDay } from "../../../lib/admin-dashboard/model";
import { loadAdminPilgrimages } from "../../../lib/admin-pilgrimages";
import type { LogisticsAccounts } from "../../../lib/logistics-accounts";
import { supabaseBrowser } from "../../../lib/supabase-browser";
import { useAdminMenu } from "../AdminLayout";
import { countdown, dates, shortTitle } from "../pilgrimages/list";
import { Photos } from "../trip/Face";
import { Panel } from "../trip/Panel";
import { Cover, Loading } from "../trip/TripPage";
import s from "../trip/trip.module.css";
import l from "./logistics.module.css";
import { Accounts } from "./Accounts";
import { Journey } from "./Journey";
import { LinePanel, type Opened } from "./LinePanel";
import { linesOf, todosOf, type Kind } from "./model";
import { RoomPlan } from "./RoomPlan";

const AREAS = [
  { key: "viagem", label: "Viagem" },
  { key: "quartos", label: "Quartos" },
  { key: "contas", label: "Contas" },
] as const;
type Area = (typeof AREAS)[number]["key"];
const options = { shouldRetryOnError: false, revalidateOnFocus: true };
const NO_PHOTOS = {};

export function LogisticsPage({ id }: { id: string }) {
  const openMenu = useAdminMenu();
  const router = useRouter();
  const asked = useSearchParams().get("tab");
  const area: Area = AREAS.find(({ key }) => key === asked)?.key || "viagem";
  const [filter, setFilter] = useState<Kind | "all">("all");
  const [opened, setOpened] = useState<Opened | null>(null);
  const [locked, setLocked] = useState(false);

  const trips = useSWR(
    "admin-pilgrimages",
    () => loadAdminPilgrimages(supabaseBrowser),
    options,
  );
  const trip = trips.data?.find((item) => item.id === id);
  const { data, error, mutate } = useSWR<LogisticsAccounts>(
    `/api/admin/logistics/${id}/accounts`,
    adminFetch,
    options,
  );
  const photos = useSWR<{ photos: Record<string, string> }>(
    `/api/admin/pilgrimages/${id}/photos`,
    adminFetch,
    { shouldRetryOnError: false, revalidateOnFocus: false },
  );
  const today = civilDay(new Date());
  const lines = useMemo(() => (data ? linesOf(data, today) : []), [data, today]);
  const todos = useMemo(
    () => (data ? todosOf(data, lines, today) : []),
    [data, lines, today],
  );
  const show = (key: Area) => router.push(`?tab=${key}`, { scroll: false });
  useEffect(() => {
    document.querySelector("main")?.scrollTo({ top: 0 });
  }, [area]);

  return (
    <Photos.Provider value={photos.data?.photos || NO_PHOTOS}>
      <div className={s.page}>
        <Toaster position="bottom-center" visibleToasts={1} toastOptions={{ unstyled: true, className: l.toast }} />
        <header className={s.top}>
          <div className={s.crumb}>
            <button
              type="button"
              className={`${s.round} ${s.burger}`}
              aria-label="Abrir menu"
              onClick={openMenu}
            >
              <MenuIcon size={20} />
            </button>
            <Link
              href={`/admin/peregrinacoes/${id}`}
              className={s.back}
              aria-label="Voltar à peregrinação"
            >
              <ChevronLeft size={22} />
            </Link>
          </div>
          <Cover key={trip?.cover_image} src={trip?.cover_image} />
          <div className={s.title}>
            <h1>Logística</h1>
            <p>
              {shortTitle(trip?.title || data?.pilgrimage.title || "")}{" "}
              {trip && (
                <>
                  <span>{dates(trip)}</span> <b>{countdown(trip, today)}</b>
                </>
              )}
            </p>
          </div>
          <div className={s.links}>
            <Link
              href={`/admin/peregrinacoes/${id}`}
              aria-label="Ver as inscrições"
            >
              <UsersRound size={18} />
              <span>Inscrições</span>
            </Link>
          </div>
        </header>

        <nav className={s.areas} aria-label="Partes da logística">
          {AREAS.map(({ key, label }) => (
            <button
              key={key}
              type="button"
              aria-current={area === key ? "page" : undefined}
              onClick={() => show(key)}
            >
              {label}
            </button>
          ))}
        </nav>

        {!data ? (
          error ? (
            <div role="alert" className={s.empty}>
              <p>Não foi possível carregar a logística.</p>
              <button type="button" onClick={() => void mutate()}>
                Tentar outra vez
              </button>
            </div>
          ) : (
            <Loading />
          )
        ) : area === "quartos" ? (
          <RoomPlan id={id} accounts={data} trip={trip} mutate={mutate} />
        ) : area === "contas" ? (
          <Accounts
            id={id}
            accounts={data}
            lines={lines}
            today={today}
            onOpen={(key) => setOpened({ line: key })}
            onKind={(kind) => {
              setFilter(kind);
              show("viagem");
            }}
            onChange={() => mutate()}
          />
        ) : (
          <Journey
            id={id}
            accounts={data}
            lines={lines}
            todos={todos}
            today={today}
            filter={filter}
            onFilter={setFilter}
            onOpen={setOpened}
            onRooms={() => show("quartos")}
            onAccounts={() => show("contas")}
            onChange={() => mutate()}
          />
        )}

        <Panel
          open={!!opened && !!data}
          label="Detalhes"
          locked={locked}
          onClose={() => setOpened(null)}
        >
          {opened && data && (
            <LinePanel
              id={id}
              accounts={data}
              lines={lines}
              today={today}
              opened={opened}
              onOpen={setOpened}
              onClose={() => setOpened(null)}
              onLocked={setLocked}
              onChange={() => mutate()}
            />
          )}
        </Panel>
      </div>
    </Photos.Provider>
  );
}
