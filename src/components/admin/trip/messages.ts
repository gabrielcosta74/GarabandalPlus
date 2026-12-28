import type { AdminPilgrimage } from "../../../lib/admin-pilgrimages";
import { money } from "../../../lib/admin-dashboard/model";
import { dayTitle } from "../dashboard/format";
import { shortTitle } from "../pilgrimages/list";
import { firstName, type Entry } from "./model";

/** The text WhatsApp or the email opens with. Whoever sends it can still change it. */
export function reminder(entry: Entry, trip: AdminPilgrimage) {
  const name = entry.people[0] ? ` ${firstName(entry.people[0].full_name)}` : "";
  const hello = `Olá${name}! Aqui é do Apostolado de Garabandal.`;
  const where = `da sua inscrição na peregrinação ${shortTitle(trip.title)}`;
  const day = (date: string) => dayTitle(date, "0000-00-00");
  if (entry.kind === "cancelled" || entry.kind === "receipt") return hello;
  if (entry.late)
    return `${hello} Está por acertar o valor de ${money(entry.late.amount)} ${where}, com vencimento em ${day(entry.late.since)}. Se já pagou, pode nos enviar o comprovativo por aqui. Qualquer dúvida, estamos à disposição.`;
  if (entry.next?.due)
    return `${hello} Lembramos que o próximo pagamento ${where} é de ${money(entry.next.missing)}, até ${day(entry.next.due)}. Qualquer dúvida, estamos à disposição.`;
  return hello;
}
