import type { AdminPilgrimage } from "../../../lib/admin-pilgrimages";
import { isTestPilgrimage } from "../../../lib/admin-dashboard/model";
import { getCivilDateInputValue } from "../../../lib/utils";

const MONTHS =
  "janeiro|fevereiro|março|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro";
const DATE_IN_TITLE = new RegExp(
  `\\s*[-–·,]?\\s*(?:${MONTHS})\\s+(?:de\\s+)?20\\d\\d(?=\\s*(?:\\(|$))`,
  "i",
);
/** "Peregrinação a Garabandal - Caminho Mariano - Outubro 2027" → "Garabandal, Caminho Mariano". */
export function shortTitle(title: string) {
  const short = title
    .normalize("NFC")
    .replace(/^\s*Peregrinação\s+(?:a|à|ao|aos|às)\s+/i, "")
    .replace(DATE_IN_TITLE, "")
    .replace(/\s+[-–]\s+|\s*\+\s*/g, ", ")
    .replace(/\s+/g, " ")
    .trim();
  return short || title;
}
export const normalize = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();

const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(to) - Date.parse(from)) / 86400000);
/** "Faltam 98 dias", or where the trip is now. */
export function countdown(item: AdminPilgrimage, today: string) {
  const start = getCivilDateInputValue(item.start_date);
  if (!start) return "";
  const days = daysBetween(today, start);
  if (days > 1) return `Faltam ${days} dias`;
  if (days === 1) return "Parte amanhã";
  return days === 0 ? "Parte hoje" : "A decorrer";
}

const part = (day: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("pt-PT", { timeZone: "UTC", ...options }).format(
    new Date(`${day}T12:00:00Z`),
  );
/** "5 a 17 de abril de 2027". */
export function dates(item: AdminPilgrimage) {
  const start = getCivilDateInputValue(item.start_date);
  const end = getCivilDateInputValue(item.end_date);
  if (!start) return "Datas por definir";
  const month = { day: "numeric", month: "long" } as const;
  const full = { ...month, year: "numeric" } as const;
  if (!end || end === start) return part(start, full);
  const from =
    start.slice(0, 7) === end.slice(0, 7)
      ? String(Number(start.slice(8)))
      : part(start, start.slice(0, 4) === end.slice(0, 4) ? month : full);
  return `${from} a ${part(end, full)}`;
}

/** Only what is out of the ordinary: an open trip needs no label. */
export const stateLabel = (status: string) =>
  ({
    open: "",
    waitlist: "Lista de espera",
    closed: "Inscrições fechadas",
    draft: "Rascunho",
    cancelled: "Cancelada",
    canceled: "Cancelada",
  })[status] ?? status;

const count = (value: unknown) => Math.max(0, Number(value) || 0);
export function seats(item: AdminPilgrimage) {
  const total = count(item.total_vacancies);
  const pending = count(item.pending_pax);
  const known = [item.effective_vacancies, item.current_vacancies].find(
    (value) => value != null && Number.isFinite(Number(value)),
  );
  const free = Math.min(
    total,
    known == null
      ? count(total - count(item.confirmed_pax))
      : count(known),
  );
  return { total, free, pending, taken: total - free };
}

/** What is ahead comes first; what is over and the test trips step back. */
export function groupTrips(
  items: AdminPilgrimage[],
  today: string,
  query = "",
) {
  const words = normalize(query);
  const groups = {
    ahead: [] as AdminPilgrimage[],
    over: [] as AdminPilgrimage[],
    tests: [] as AdminPilgrimage[],
  };
  for (const item of items) {
    if (
      words &&
      ![item.title, shortTitle(item.title), item.slug, dates(item)].some(
        (text) => normalize(text || "").includes(words),
      )
    )
      continue;
    const last =
      getCivilDateInputValue(item.end_date) ||
      getCivilDateInputValue(item.start_date);
    if (isTestPilgrimage(item.title)) groups.tests.push(item);
    else if (last && last < today) groups.over.push(item);
    else groups.ahead.push(item);
  }
  const by = (a: AdminPilgrimage, b: AdminPilgrimage) =>
    (a.start_date || "9999").localeCompare(b.start_date || "9999");
  groups.ahead.sort(by);
  groups.over.sort((a, b) => by(b, a));
  groups.tests.sort(by);
  return groups;
}
