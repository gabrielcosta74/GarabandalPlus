export const dateLabel = (
  date: string,
  options: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" },
) =>
  new Intl.DateTimeFormat("pt-PT", { timeZone: "Europe/Lisbon", ...options })
    .format(new Date(date.length === 10 ? `${date}T12:00:00Z` : date))
    .replace(".", "");
/** "27 dez", never "27/12". */
export const dayLabel = (date: string) => {
  const at = new Date(date.length === 10 ? `${date}T12:00:00Z` : date);
  const parts = new Intl.DateTimeFormat("pt-PT", {
    timeZone: "Europe/Lisbon",
    day: "numeric",
    month: "long",
  }).formatToParts(at);
  const part = (type: string) =>
    parts.find((p) => p.type === type)?.value || "";
  return `${part("day")} ${part("month").slice(0, 3)}`;
};
export const numberLabel = (value: number | null | undefined) =>
  value == null ? "—" : new Intl.NumberFormat("pt-PT").format(value);
/** Whole euros, for figures that are read at a glance. */
export const euros = (value: number | null | undefined) =>
  value == null
    ? "—"
    : new Intl.NumberFormat("pt-PT", {
        style: "currency",
        currency: "EUR",
        maximumFractionDigits: 0,
        useGrouping: true,
      }).format(value);
export const tripName = (title: string) =>
  title
    .replace(/^Peregrinação\s+(a|à|ao|aos|às)\s+/i, "")
    .replace(/\s+-\s+/g, " · ");
/** "Hoje", "Ontem" or "24 de dezembro". */
export function dayTitle(day: string, today: string) {
  const days = Math.round((Date.parse(today) - Date.parse(day)) / 86400000);
  if (days === 0) return "Hoje";
  if (days === 1) return "Ontem";
  return new Intl.DateTimeFormat("pt-PT", {
    timeZone: "Europe/Lisbon",
    day: "numeric",
    month: "long",
  }).format(new Date(`${day}T12:00:00Z`));
}
export function ago(date: string, now = Date.now()) {
  const minutes = Math.floor((now - Date.parse(date)) / 60000);
  if (minutes < 1) return "agora";
  if (minutes < 60) return `há ${minutes} min`;
  if (minutes < 1440) return `há ${Math.floor(minutes / 60)} h`;
  return dayLabel(date);
}
export const monthName = (period: string, style: "long" | "short" = "long") =>
  new Intl.DateTimeFormat("pt-PT", { month: style, timeZone: "UTC" })
    .format(new Date(`${period}-15T12:00:00Z`))
    .replace(".", "");
/** Exact to the cent, because this is what people are charged. */
export const price = (value: number) =>
  new Intl.NumberFormat("pt-PT", {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
    maximumFractionDigits: 2,
    useGrouping: true,
  }).format(value);
