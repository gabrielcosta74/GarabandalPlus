import { resolvePaymentMethod, resolveStorePaymentMethod } from "../payment-method";
import { allRows, type DashboardDatabase } from "./query";
import {
  bookingHref,
  buildFinance,
  civilDay,
  lisbonMidnight,
  isTestPilgrimage,
  type FinanceData,
  type Transaction,
} from "./model";

type Order = {
  id: string;
  total_amount: number;
  created_at: string;
  buyer_name: string;
  order_ref: string;
  payment_method: string | null;
};
type Donation = {
  id: string;
  amount_cents: number;
  created_at: string;
  donor_name: string;
  method: string | null;
  metadata: Record<string, unknown> | null;
};
type Payment = {
  id: string;
  amount: number;
  created_at: string;
  booking_id: string;
  billing_name: string | null;
  method: string | null;
  transaction_id: string | null;
  booking: {
    pilgrimage_id: string;
    pilgrims: { full_name: string }[];
    pilgrimage: { title: string } | null;
  } | null;
};
type Quota = {
  id: string;
  valor: number;
  data_pagamento: string;
  user_id: string;
  metodo_pagamento: string | null;
};
export async function loadFinance(
  db: DashboardDatabase,
  period: FinanceData["period"],
) {
  const [orders, donations, payments, quotas] = await Promise.all([
    allRows<Order>((a, b) =>
      db
        .from("store_orders")
        .select(
          "id,total_amount,created_at,buyer_name,order_ref,payment_method",
        )
        .in("status", ["paid", "pago", "succeeded", "delivered"])
        .gte("created_at", period.previousFrom)
        .lt("created_at", period.to)
        .order("id")
        .range(a, b),
    ),
    allRows<Donation>((a, b) =>
      db
        .from("donations")
        .select("id,amount_cents,created_at,donor_name,method,metadata")
        .eq("status", "succeeded")
        .gte("created_at", period.previousFrom)
        .lt("created_at", period.to)
        .order("id")
        .range(a, b),
    ),
    allRows<Payment>((a, b) =>
      db
        .from("pilgrimage_payments")
        .select(
          "id,amount,created_at,booking_id,billing_name,method,transaction_id,booking:bookings(pilgrimage_id,pilgrims(full_name),pilgrimage:pilgrimages(title))",
        )
        .in("status", ["succeeded", "verified", "paid", "manual"])
        .gte("created_at", period.previousFrom)
        .lt("created_at", period.to)
        .order("id")
        .range(a, b),
    ),
    allRows<Quota>((a, b) =>
      db
        .from("pagamentos_quotas")
        .select("id,valor,data_pagamento,user_id,metodo_pagamento")
        .in("estado", ["pago", "paid"])
        // SQL DATE drops the time. Include the last Lisbon day touched by [from, to).
        .gte("data_pagamento", civilDay(new Date(period.previousFrom)))
        .lte("data_pagamento", civilDay(new Date(Date.parse(period.to) - 1)))
        .order("id")
        .range(a, b),
    ),
  ]);
  const memberNames = new Map<string, string>();
  const ids = [...new Set(quotas.map((q) => q.user_id).filter(Boolean))];
  for (let i = 0; i < ids.length; i += 100) {
    const { data, error } = await db
      .from("membros")
      .select("id,nome")
      .in("id", ids.slice(i, i + 100));
    if (error) throw error;
    for (const member of data || [])
      memberNames.set(member.id, member.nome || "Membro");
  }
  const realPayments = payments.filter(
    (p) => !isTestPilgrimage(p.booking?.pilgrimage?.title),
  );
  const transactions: Transaction[] = [
    ...orders.map((o) => ({
      id: `store:${o.id}`,
      source: "store" as const,
      name: o.buyer_name || "Cliente",
      detail: `Encomenda ${o.order_ref}`,
      amount: Number(o.total_amount),
      date: o.created_at,
      href: `/admin/encomendas?order=${encodeURIComponent(o.order_ref)}`,
      method: resolveStorePaymentMethod(o.payment_method),
    })),
    ...donations.map((d) => ({
      id: `donation:${d.id}`,
      source: "donations" as const,
      name: d.donor_name || "Doador anónimo",
      detail: "Donativo",
      amount: Number(d.amount_cents) / 100,
      date: d.created_at,
      href: "/admin/doacoes",
      method: resolvePaymentMethod({
        method: d.method,
        solution: d.metadata?.reduniqSolution,
        transactionId: d.metadata?.reduniqTransactionId,
        choice: d.metadata?.reduniq_method,
        provider: d.metadata?.provider,
      }),
    })),
    ...realPayments.map((p) => ({
      id: `payment:${p.id}`,
      source: "pilgrimages" as const,
      name:
        p.billing_name?.trim() ||
        p.booking?.pilgrims?.[0]?.full_name ||
        "Peregrino",
      detail: p.booking?.pilgrimage?.title || "Pagamento de peregrinação",
      amount: Number(p.amount),
      date: p.created_at,
      href: p.booking?.pilgrimage_id
        ? bookingHref(p.booking.pilgrimage_id, p.booking_id)
        : "/admin/transacoes",
      method: resolvePaymentMethod({
        method: p.method,
        transactionId: p.transaction_id,
      }),
    })),
    ...quotas.map((q) => ({
      id: `quota:${q.id}`,
      source: "quotas" as const,
      name: memberNames.get(q.user_id) || "Membro",
      detail: "Quota anual",
      amount: Number(q.valor),
      date: lisbonMidnight(q.data_pagamento).toISOString(),
      href: q.user_id
        ? `/admin/membros/${encodeURIComponent(q.user_id)}`
        : "/admin/membros",
      method: resolvePaymentMethod({ method: q.metodo_pagamento }),
    })),
  ];
  if (
    transactions.some(
      (t) => !Number.isFinite(t.amount) || !Number.isFinite(Date.parse(t.date)),
    )
  )
    throw new Error("Registos financeiros inválidos.");
  return buildFinance(
    transactions,
    period,
    new Date().toISOString(),
    payments.length - realPayments.length,
  );
}
