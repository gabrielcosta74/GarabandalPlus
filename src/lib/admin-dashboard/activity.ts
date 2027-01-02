import type { PaymentMethodInfo } from "../payment-method";
import { money } from "./model";
import type { AdminNotification } from "../../context/AdminNotificationContext";

export type Activity = {
  id: string;
  title: string;
  detail: string;
  date: string;
  href: string;
  type: AdminNotification["type"] | "email";
  amount?: string;
  method?: PaymentMethodInfo;
  /** Money that came in. False for cancellations, failures and other notices. */
  paid: boolean;
  unread: boolean;
  /** Quem escreveu, nos emails. */
  person?: { name: string; address: string; photo?: string };
};
// The titles payment-handlers.ts and monthly-donations.ts write for real income.
const income: Record<string, string> = {
  "Nova Doação": "Donativo",
  "Novo donativo mensal": "Primeiro donativo mensal",
  "Donativo mensal recebido": "Donativo mensal",
};
export function notificationItem(n: AdminNotification): Activity {
  let href = n.link?.startsWith("/admin/") ? n.link : "/admin/transacoes";
  if (href.startsWith("/admin/encomendas?search="))
    href = href.replace("?search=", "?order=");
  const title =
    n.type === "member"
      ? /renova/i.test(n.title)
        ? "Quota renovada"
        : "Novo membro"
      : n.type === "booking" && !n.paymentAmount && /pagamento/i.test(n.title)
        ? "Pagamento de peregrinação"
        : n.title;
  // Older quota and donation notices keep the euro amount in the message.
  const euros =
    n.type === "member" || n.type === "donation" || n.type === "salary"
      ? n.message.match(
          /\s+[-·]\s+(?:EUR\s+([0-9]+(?:[.,]\d+)?)|([0-9]+(?:[.,]\d+)?)\s*€)$/i,
        )
      : null;
  const cost = n.type === "salary";
  const amount = euros
    ? (cost ? "\u2212" : "") + money(Number((euros[1] || euros[2]).replace(",", ".")))
    : n.paymentAmount;
  const paid =
    n.type === "donation" ? n.title in income : n.type !== "system" && !cost && !!amount;
  // For money that came in, who paid is the headline and what for comes after.
  const name = paid && euros ? n.message.slice(0, euros.index).trim() : "";
  return {
    id: n.id,
    type: n.type,
    amount,
    paid,
    method: paid ? n.method : undefined,
    title: name || title,
    detail: name
      ? income[n.title] || title
      : euros
        ? n.message.slice(0, euros.index)
        : n.message.replace(/#([\da-f]{8})-[\da-f-]{27}/gi, "#$1"),
    href,
    date: n.created_at,
    unread: !n.read_at,
  };
}
// A first successful poll establishes a baseline. Older items that return to
// the window after a deletion must not trigger an arrival.
export function arrivals(
  previous: Activity[] | undefined,
  current: Activity[],
) {
  if (!previous) return [];
  const ids = new Set(previous.map((n) => n.id));
  const latest = Math.max(0, ...previous.map((n) => Date.parse(n.date)));
  return current.filter(
    (n) => !ids.has(n.id) && n.unread && Date.parse(n.date) >= latest,
  );
}
