"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Menu, MenuButton, MenuItem, MenuItems } from "@headlessui/react";
import {
  Archive,
  Bus,
  ChevronLeft,
  ClipboardList,
  Copy,
  Ellipsis,
  Eye,
  LoaderCircle,
  MapPin,
  Menu as MenuIcon,
  Trash2,
} from "lucide-react";
import useSWR, { useSWRConfig } from "swr";
import { toast, Toaster } from "sonner";
import { adminFetch } from "../../../lib/admin-fetch";
import { civilDay } from "../../../lib/admin-dashboard/model";
import type { TripMoney } from "../../../lib/admin-dashboard/trips";
import { loadAdminPilgrimages } from "../../../lib/admin-pilgrimages";
import { supabaseBrowser } from "../../../lib/supabase-browser";
import { useAdminMenu } from "../AdminLayout";
import {
  countdown,
  dates,
  seats,
  shortTitle,
  stateLabel,
} from "../pilgrimages/list";
import { TripDialog, type Asked } from "../pilgrimages/TripDialog";
import menu from "../pilgrimages/pilgrimages.module.css";
import { Boarding } from "./Boarding";
import { BookingPanel } from "./BookingPanel";
import { Bookings } from "./Bookings";
import {
  describe,
  properName,
  totals,
  type AdminBooking,
  type WaitlistEntry,
} from "./model";
import { Confirm } from "./Confirm";
import { useGuests } from "./Guests";
import { readView, seatUse, tabAddress, type ListView } from "./order";
import { Photos } from "./Face";
import { Panel } from "./Panel";
import { PARTS, type Part } from "./site/draft";
import { pageHref } from "./site/Preview";
import { SitePage } from "./site/SitePage";
import { useSite } from "./site/useSite";
import { Travellers } from "./Travellers";
import s from "./trip.module.css";

const options = { shouldRetryOnError: false, revalidateOnFocus: true };
const NO_PHOTOS = {};
const AREAS = [
  { key: "bookings", label: "Inscrições" },
  { key: "travellers", label: "Viajantes" },
  { key: "site", label: "Página do site" },
] as const;
type Area = (typeof AREAS)[number]["key"];
/** Links from emails, the dashboard and the list still use the old tab names. */
const areaOf = (tab: string | null): Area =>
  tab === "site"
    ? "site"
    : tab === "travellers" ||
        tab === "dietary" ||
        tab === "checkin_data" ||
        tab === "scanner"
      ? "travellers"
      : "bookings";

export function Cover({ src }: { src?: string | null }) {
  const [failed, setFailed] = useState(false);
  return (
    <span className={s.cover} aria-hidden>
      {src && !failed ? (
        <img src={src} alt="" onError={() => setFailed(true)} />
      ) : (
        <MapPin size={20} />
      )}
    </span>
  );
}

export function TripPage({ id }: { id: string }) {
  const openMenu = useAdminMenu();
  const router = useRouter();
  const params = useSearchParams();
  const tab = params.get("tab");
  const area = areaOf(tab);
  const { mutate } = useSWRConfig();

  const trips = useSWR(
    "admin-pilgrimages",
    () => loadAdminPilgrimages(supabaseBrowser),
    options,
  );
  const bookings = useSWR<{ bookings: AdminBooking[] }>(
    `/api/admin/bookings/${id}`,
    adminFetch,
    options,
  );
  const waiting = useSWR<{ waitlist: WaitlistEntry[] }>(
    `/api/admin/pilgrimages/${id}/waitlist`,
    adminFetch,
    options,
  );
  const photos = useSWR<{ photos: Record<string, string> }>(
    `/api/admin/pilgrimages/${id}/photos`,
    adminFetch,
    { shouldRetryOnError: false, revalidateOnFocus: false },
  );
  const trip = trips.data?.find((item) => item.id === id);
  const start = trip?.start_date;
  const end = trip?.end_date;
  const entries = useMemo(
    () =>
      (bookings.data?.bookings || []).map((booking) =>
        describe(booking, { start_date: start, end_date: end }),
      ),
    [bookings.data, start, end],
  );

  const [asked, setAsked] = useState<Asked | null>(null);
  const [leaving, setLeaving] = useState<WaitlistEntry | null>(null);
  const [open, setOpen] = useState<{ id: string; person?: string } | null>(null);
  const [among, setAmong] = useState<string[]>([]);
  const [locked, setLocked] = useState(false);
  const entry = entries.find((item) => item.id === open?.id);

  // A link can ask for one booking; it is opened once and leaves the address.
  const wanted = params.get("booking");
  const view = useMemo(() => readView(params), [params]);
  const opened = useRef<string | null>(null);
  useEffect(() => {
    if (!wanted || !bookings.data || opened.current === wanted) return;
    opened.current = wanted;
    if (entries.some((item) => item.id === wanted)) setOpen({ id: wanted });
    else toast.error("Essa reserva já não existe.");
    router.replace(tabAddress("bookings", view), { scroll: false });
  }, [wanted, bookings.data, entries, router, view]);

  // Edits to the page of the site stay here while the admin looks at the rest.
  const site = useSite(id, area === "site");
  const asPart = params.get("parte");
  const part = PARTS.find(({ key }) => key === asPart)?.key || "essencial";
  const show = (key: string, part?: Part) =>
    router.push(tabAddress(key, view, part), { scroll: false });
  // Straight to the address bar, so reloading or coming back finds it the same.
  const look = (change: Partial<ListView>) =>
    window.history.replaceState(
      null,
      "",
      tabAddress("bookings", { ...view, ...change }),
    );
  const refresh = () =>
    Promise.all([
      bookings.mutate(),
      trips.mutate(),
      mutate("/api/admin/pilgrimages"),
    ]);

  const guests = useGuests(id, () => trips.mutate());

  if (!trip)
    return (
      <div className={s.page}>
        <div className={s.crumb}>
          <button
            type="button"
            className={`${s.round} ${s.burger}`}
            aria-label="Abrir menu"
            onClick={openMenu}
          >
            <MenuIcon size={20} />
          </button>
          <Link href="/admin/peregrinacoes" className={s.back}>
            <ChevronLeft size={20} />
            Peregrinações
          </Link>
        </div>
        {trips.data || trips.error ? (
          <div role="alert" className={s.empty}>
            <p>
              {trips.error
                ? "Não foi possível carregar a peregrinação."
                : "Esta peregrinação já não existe."}
            </p>
            {trips.error && (
              <button type="button" onClick={() => void trips.mutate()}>
                Tentar outra vez
              </button>
            )}
          </div>
        ) : (
          <Loading />
        )}
      </div>
    );

  const label = stateLabel(trip.status);
  const sum = totals(entries);
  const use = seatUse(seats(trip), entries, guests.data);
  const count = entries.filter((item) => item.kind !== "cancelled").length;
  return (
    <Photos.Provider value={photos.data?.photos || NO_PHOTOS}>
    <div className={s.page}>
      <Toaster position="bottom-right" />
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
            href="/admin/peregrinacoes"
            className={s.back}
            aria-label="Voltar às peregrinações"
          >
            <ChevronLeft size={22} />
          </Link>
        </div>
        <Cover key={trip.cover_image} src={trip.cover_image} />
        <div className={s.title}>
          <h1>{shortTitle(trip.title)}</h1>
          <p>
            {dates(trip)} <b>{countdown(trip, civilDay(new Date()))}</b>
            {label && <span className={s.tag}>{label}</span>}
          </p>
        </div>
        <div className={s.links}>
          {trip.slug && (
            <a
              href={pageHref(id, trip)}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Ver a página no site"
            >
              <Eye size={18} />
              <span>Ver página</span>
            </a>
          )}
          <Link
            href={`/admin/peregrinacoes/${id}/logistica`}
            aria-label="Logística"
          >
            <ClipboardList size={18} />
            <span>Logística</span>
          </Link>
          <Menu>
            <MenuButton className={s.round} aria-label="Mais opções">
              <Ellipsis size={20} />
            </MenuButton>
            <MenuItems anchor="bottom end" transition className={menu.menu}>
              <MenuItem>
                <button type="button" onClick={() => show("scanner")}>
                  <Bus size={17} />
                  Embarque
                </button>
              </MenuItem>
              <MenuItem>
                <Link href="/admin/peregrinacoes/checkin-arquivo">
                  <Archive size={17} />
                  Arquivo de check-in
                </Link>
              </MenuItem>
              <hr />
              <MenuItem>
                <button
                  type="button"
                  onClick={() => setAsked({ kind: "duplicate", item: trip })}
                >
                  <Copy size={17} />
                  Duplicar
                </button>
              </MenuItem>
              <MenuItem>
                <button
                  type="button"
                  data-danger
                  onClick={() => setAsked({ kind: "delete", item: trip })}
                >
                  <Trash2 size={17} />
                  Eliminar
                </button>
              </MenuItem>
            </MenuItems>
          </Menu>
        </div>
      </header>

      <nav className={s.areas} aria-label="Partes da peregrinação">
        {AREAS.map(({ key, label }) => (
          <button
            key={key}
            type="button"
            aria-current={area === key ? "page" : undefined}
            onClick={() => show(key)}
          >
            {label}
            {key === "site" && site.dirty && (
              <i role="img" aria-label="por guardar" />
            )}
          </button>
        ))}
      </nav>

      {area === "site" ? (
        <SitePage
          id={id}
          site={site}
          part={part}
          use={bookings.data && guests.data && use}
          onGuests={() =>
            router.push(tabAddress("bookings", { ...view, filter: "guests" }), {
              scroll: false,
            })
          }
          // Straight to the address bar: changing part asks the server nothing.
          onPart={(next) =>
            window.history.replaceState(null, "", tabAddress("site", view, next))
          }
          onSaved={() => void refresh()}
        />
      ) : !bookings.data ? (
        bookings.error ? (
          <div role="alert" className={s.empty}>
            <p>Não foi possível carregar as inscrições.</p>
            <button type="button" onClick={() => void bookings.mutate()}>
              Tentar outra vez
            </button>
          </div>
        ) : (
          <Loading />
        )
      ) : area === "bookings" ? (
        <Bookings
          trip={trip}
          entries={entries}
          waitlist={waiting.data?.waitlist || []}
          view={view}
          onView={look}
          use={use}
          guests={guests}
          onOpen={(id, list) => {
            setAmong(list);
            setOpen({ id });
          }}
          onRemove={setLeaving}
          onSite={() => show("site", "essencial")}
        />
      ) : (
        <Travellers
          trip={trip}
          entries={entries}
          start={tab}
          onOpen={(id, person) => {
            setAmong([]);
            setOpen({ id, person });
          }}
          onBoarding={() => show("scanner")}
          onSite={() => show("site", "viagem")}
          use={use}
          guests={guests}
          onGuests={() => {
            router.push(tabAddress("bookings", { ...view, filter: "guests" }), {
              scroll: false,
            });
          }}
        />
      )}

      <Panel
        open={!!entry}
        label={entry ? `Reserva de ${entry.title}` : "Reserva"}
        locked={locked}
        onClose={() => setOpen(null)}
      >
        {entry && (
          <BookingPanel
            entry={entry}
            trip={trip}
            person={open?.person}
            among={among}
            onMove={(id) => setOpen({ id })}
            onClose={() => setOpen(null)}
            onLocked={setLocked}
            onChange={refresh}
            onDeleted={(message) => {
              const gone = entry.id;
              setOpen(null);
              toast.success(message);
              void bookings.mutate(
                (data) =>
                  data && {
                    bookings: data.bookings.filter((b) => b.id !== gone),
                  },
              );
              void trips.mutate();
              void mutate("/api/admin/pilgrimages");
            }}
          />
        )}
      </Panel>
      {tab === "scanner" && (
        <Boarding
          id={id}
          title={shortTitle(trip.title)}
          onClose={() => router.replace(tabAddress("travellers", view), { scroll: false })}
        />
      )}
      <Confirm
        open={!!leaving}
        title={`Tirar ${leaving ? properName(leaving.full_name) : ""} da lista de espera?`}
        text="O contacto desaparece desta lista. Não é possível recuperar."
        action="Tirar"
        onClose={() => setLeaving(null)}
        onConfirm={async () => {
          const { error } = await supabaseBrowser
            .from("pilgrimage_waitlists")
            .delete()
            .eq("id", leaving!.id);
          if (error) throw new Error("Não foi possível tirar da lista.");
          await waiting.mutate();
        }}
      />
      <TripDialog
        asked={asked}
        money={
          {
            bookings: count,
            received: sum.received,
            outstanding: sum.owed,
            overdue: [],
          } satisfies TripMoney
        }
        onClose={() => setAsked(null)}
        onDelete={async (id) => {
          await adminFetch(`/api/admin/pilgrimages/${id}`, {
            method: "DELETE",
          });
          router.push("/admin/peregrinacoes");
          void trips.mutate((rows) => rows?.filter((row) => row.id !== id), {
            revalidate: false,
          });
        }}
        onDuplicate={async (id) => {
          const body = await adminFetch<{
            pilgrimage: { id: string };
            summary?: Record<string, { skippedDuplicates?: number }>;
          }>(`/api/admin/pilgrimages/${id}/duplicate`, { method: "POST" });
          void trips.mutate();
          return {
            id: body.pilgrimage.id,
            removed:
              Number(body.summary?.stages?.skippedDuplicates || 0) +
              Number(body.summary?.itinerary?.skippedDuplicates || 0),
          };
        }}
      />
    </div>
    </Photos.Provider>
  );
}

export function Loading() {
  return (
    <div role="status" aria-label="A carregar" className={s.loading}>
      <LoaderCircle size={26} />
    </div>
  );
}
