import {
  resolvePaymentMethod,
  resolveStorePaymentMethod,
  type PaymentMethodInfo,
} from "../payment-method";
import { money } from "./model";
import type { DashboardDatabase } from "./query";

type Notice = {
  id: string;
  type: string;
  title: string;
  message: string;
  link: string | null;
  created_at: string;
};
export type NoticeExtra = {
  title?: string;
  message?: string;
  paymentAmount?: string;
  method?: PaymentMethodInfo;
};

/** "Maria Silva - EUR 25.00" and "Maria Silva - 25€", as the payment handlers write them. */
export function readNotice(message: string) {
  const match = message.match(
    /^(.*?)\s+[-·]\s+(?:EUR\s+(\d+(?:[.,]\d+)?)|(\d+(?:[.,]\d+)?)\s*€)$/i,
  );
  if (!match) return null;
  return {
    name: match[1].trim(),
    cents: Math.round(Number((match[2] || match[3]).replace(",", ".")) * 100),
  };
}
const orderRef = (link: string | null) => {
  const query = link?.match(/^\/admin\/encomendas\?(.+)$/)?.[1];
  const params = new URLSearchParams(query || "");
  return params.get("search") || params.get("order") || undefined;
};

type Paid = {
  name: string;
  cents: number;
  at: number;
  method: PaymentMethodInfo;
};
/** Only the same name and amount, closest in time. Otherwise no logo is shown. */
export function closest(notice: Notice, paid: Paid[], within: number) {
  const read = readNotice(notice.message);
  if (!read) return undefined;
  const at = Date.parse(notice.created_at);
  return paid
    .filter(
      (p) =>
        p.name === read.name &&
        p.cents === read.cents &&
        Math.abs(p.at - at) <= within,
    )
    .sort((a, b) => Math.abs(a.at - at) - Math.abs(b.at - at))[0]?.method;
}

const DAY = 86400000;
/** How each donation, fee and order was paid. A failure here only costs the logo. */
export async function noticeMethods(
  db: DashboardDatabase,
  notices: Notice[],
): Promise<Map<string, NoticeExtra>> {
  const result = new Map<string, NoticeExtra>();
  const of = (type: string) => notices.filter((n) => n.type === type);
  const since = (list: Notice[]) =>
    new Date(
      Math.min(...list.map((n) => Date.parse(n.created_at))) - 2 * DAY,
    ).toISOString();
  const attempt = async (work: () => Promise<void>) => {
    try {
      await work();
    } catch (error) {
      console.error("Notification payment methods unavailable", error);
    }
  };
  await Promise.all([
    attempt(async () => {
      const list = of("donation");
      if (!list.length) return;
      const { data, error } = await db
        .from("donations")
        .select("donor_name,amount_cents,created_at,method,metadata")
        .eq("status", "succeeded")
        .gte("created_at", since(list));
      if (error) throw error;
      const paid = (data || []).map((d) => ({
        name: String(d.donor_name || "Anon").trim(),
        cents: Number(d.amount_cents),
        at: Date.parse(d.created_at),
        method: resolvePaymentMethod({
          method: d.method,
          solution: d.metadata?.reduniqSolution,
          transactionId: d.metadata?.reduniqTransactionId,
          choice: d.metadata?.reduniq_method,
          provider: d.metadata?.provider,
        }),
      }));
      for (const n of list)
        result.set(n.id, { method: closest(n, paid, 2 * DAY) });
    }),
    attempt(async () => {
      const list = of("member");
      if (!list.length) return;
      const { data, error } = await db
        .from("pagamentos_quotas")
        .select("valor,data_pagamento,user_id,metodo_pagamento")
        .in("estado", ["pago", "paid"])
        .gte("data_pagamento", since(list).slice(0, 10));
      if (error) throw error;
      const ids = [
        ...new Set((data || []).map((q) => q.user_id).filter(Boolean)),
      ];
      if (!ids.length) return;
      const members = await db.from("membros").select("id,nome").in("id", ids);
      if (members.error) throw members.error;
      const names = new Map(
        (members.data || []).map((m) => [m.id, String(m.nome || "").trim()]),
      );
      const paid = (data || []).map((q) => ({
        name: names.get(q.user_id) || "",
        cents: Math.round(Number(q.valor) * 100),
        at: Date.parse(String(q.data_pagamento).slice(0, 10) + "T12:00:00Z"),
        method: resolvePaymentMethod({ method: q.metodo_pagamento }),
      }));
      for (const n of list)
        result.set(n.id, { method: closest(n, paid, 2 * DAY) });
    }),
    attempt(async () => {
      const list = of("order");
      const refs = [
        ...new Set(list.map((n) => orderRef(n.link)).filter(Boolean)),
      ];
      if (!refs.length) return;
      const { data, error } = await db
        .from("store_orders")
        .select("order_ref,buyer_name,total_amount,payment_method")
        .in("order_ref", refs as string[]);
      if (error) throw error;
      const orders = new Map((data || []).map((o) => [o.order_ref, o]));
      for (const n of list) {
        const order = orders.get(orderRef(n.link));
        if (!order) continue;
        result.set(n.id, {
          title: order.buyer_name || "Nova encomenda",
          message: "Encomenda da loja",
          paymentAmount: money(Number(order.total_amount)),
          method: resolveStorePaymentMethod(order.payment_method),
        });
      }
    }),
  ]);
  return result;
}
