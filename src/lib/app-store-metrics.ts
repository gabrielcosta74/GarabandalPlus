export type StoreDay = {
  day: string;
  platform: "ios" | "android";
  acquisitions: number;
};
export type StoreData = { start: string; end: string; rows: StoreDay[] };
export const csvHeader = "data,plataforma,primeiras_aquisicoes";
export const lisbonDate = (d: Date) =>
  new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Europe/Lisbon",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
export function shiftDay(day: string, n: number) {
  const d = new Date(day + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export function parseStoreDays(
  csv: string,
  today = lisbonDate(new Date()),
): StoreDay[] {
  if (typeof csv !== "string" || csv.length > 50000)
    throw Error("Use um ficheiro de até 50 mil caracteres.");
  const lines = csv.trim().split(/\r?\n/);
  const seen = new Set<string>();
  const result: StoreDay[] = [];
  if (lines.length > 733) throw Error("Importe até 732 linhas de cada vez.");
  for (const [i, line] of lines.entries()) {
    if (
      !line.trim() ||
      (!i && line.trim().toLowerCase().replace(/;/g, ",") === csvHeader)
    )
      continue;
    const [day, platform, value, ...extra] = line
      .split(/[,;\t]/)
      .map((s) => s.trim().toLowerCase());
    const issue = "Linha " + (i + 1) + " · ";
    if (
      extra.length ||
      !/^20\d\d-\d\d-\d\d$/.test(day) ||
      !Number.isFinite(Date.parse(day)) ||
      shiftDay(day, 0) !== day ||
      day >= today
    )
      throw Error(
        issue +
          "indique uma data válida anterior a hoje, no formato AAAA-MM-DD.",
      );
    if (platform !== "ios" && platform !== "android")
      throw Error(issue + "use ios ou android.");
    if (!/^\d{1,9}$/.test(value ?? ""))
      throw Error(
        issue +
          "indique uma contagem inteira, incluindo zero quando aplicável.",
      );
    const key = day + platform;
    if (seen.has(key))
      throw Error(issue + "a data e a plataforma estão repetidas.");
    seen.add(key);
    result.push({ day, platform, acquisitions: Number(value) });
  }
  if (result.length > 732) throw Error("Importe até 732 linhas de cada vez.");
  if (!result.length) throw Error("Adicione pelo menos um dia.");
  return result;
}
export function storeTotals(rows: StoreDay[], platform: StoreDay["platform"]) {
  const values = rows.filter((r) => r.platform === platform);
  return {
    count: values.length,
    total: values.length
      ? values.reduce((sum, r) => sum + r.acquisitions, 0)
      : null,
  };
}
