import { normalizeQuotaStatus } from "../membership-status";
import { isPaymentAwaitingReceiptValidation } from "../pilgrimage-payments";
import { allRows, type DashboardDatabase } from "./query";
import {
  bookingEmail,
  bookingName,
  contact,
  isCancelled,
  loadBookings,
  nextPayment,
  overdueItem,
  owed,
  type TripBooking as Booking,
} from "./trips";
import {
  bookingHref,
  civilDay,
  shiftDay,
  isTestPilgrimage,
  type AttentionItem,
  type OperationsData,
  type TaskGroup,
  type UpcomingPilgrimage,
} from "./model";

type Order = {
  id: string;
  order_ref: string;
  buyer_name: string;
  buyer_email: string | null;
  created_at: string;
  has_physical: boolean;
  shipping_status: string;
  invoice_sent_at: string | null;
  status: string;
  total_amount: number;
};
type Member = {
  id: string;
  nome: string;
  email: string | null;
  estado_quota: string;
  proxima_quota: string | null;
  is_membro: boolean;
  numero_socio: number;
};
type Trip = {
  id: string;
  title: string;
  start_date: string;
  status: string;
  total_vacancies: number;
  confirmed_pax: number;
  pending_pax: number;
  effective_vacancies: number;
  current_vacancies: number;
  cover_image: string | null;
};
type Document = {
  id: string;
  status: string;
  created_at: string;
  source_reference: string | null;
  source_type: string | null;
  amount: number | null;
  email_to: string | null;
  last_error: string | null;
  last_error_code: string | null;
  email_last_error: string | null;
  fiscal_snapshot: { customer?: { name?: string } } | null;
  source_snapshot: Record<string, unknown> | null;
};
type Subscription = {
  id: string;
  status: string;
  amount_cents: number;
  donor_name: string | null;
  donor_email: string | null;
  past_due_since: string | null;
  updated_at: string;
};
type Lead = {
  id: string;
  pilgrimage_id: string;
  name: string | null;
  email: string | null;
  updated_at: string;
  pilgrimage: { title: string } | null;
};

/** Renewals are announced this many days ahead. */
const RENEWAL_NOTICE_DAYS = 45;
const GOOD_PAYMENT = ["succeeded", "verified", "paid", "manual"];
const invoiceSubject: Record<string, string> = {
  pilgrimage: "Peregrinação",
  donation: "Donativo",
  quota: "Quota",
  store: "Loja",
};
const longDay = (day: string) =>
  new Intl.DateTimeFormat("pt-PT", {
    timeZone: "Europe/Lisbon",
    day: "numeric",
    month: "long",
  }).format(new Date(`${day}T12:00:00Z`));
const text = (value: unknown) =>
  typeof value === "string" && value.trim() ? value.trim() : undefined;

export async function loadOperations(
  db: DashboardDatabase,
  now = new Date(),
): Promise<OperationsData> {
  const errors: string[] = [];
  async function section<T>(
    label: string,
    query: Promise<T>,
  ): Promise<T | null> {
    try {
      return await query;
    } catch (error) {
      console.error(`Dashboard ${label}`, error);
      errors.push(label);
      return null;
    }
  }
  const today = civilDay(now);
  const daysAgo = (days: number) =>
    new Date(now.getTime() - days * 86400000).toISOString();
  const [
    orders,
    bookings,
    trips,
    members,
    documents,
    lowStock,
    subscriptions,
    leads,
  ] = await Promise.all([
    section(
      "Encomendas",
      allRows<Order>((a, b) =>
        db
          .from("store_orders")
          .select(
            "id,order_ref,buyer_name,buyer_email,created_at,has_physical,shipping_status,invoice_sent_at,status,total_amount",
          )
          .in("status", ["paid", "pago", "succeeded", "delivered"])
          .order("id")
          .range(a, b),
      ),
    ),
    section(
      "Reservas e pagamentos",
      loadBookings(db),
    ),
    section(
      "Peregrinações",
      allRows<Trip>((a, b) =>
        db
          .from("v_pilgrimages_with_occupancy")
          .select(
            "id,title,start_date,status,total_vacancies,confirmed_pax,pending_pax,effective_vacancies,current_vacancies,cover_image",
          )
          .gte("start_date", today)
          .order("start_date")
          .order("id")
          .range(a, b),
      ),
    ),
    section(
      "Membros",
      allRows<Member>((a, b) =>
        db
          .from("membros")
          .select(
            "id,nome,email,estado_quota,proxima_quota,is_membro,numero_socio",
          )
          .not("numero_socio", "is", null)
          .order("id")
          .range(a, b),
      ),
    ),
    section(
      "Faturação",
      allRows<Document>((a, b) =>
        db
          .from("factpt_documents")
          .select(
            "id,status,created_at,source_reference,source_type,amount,email_to,last_error,last_error_code,email_last_error,fiscal_snapshot,source_snapshot",
          )
          .eq("environment", "production")
          .in("status", [
            "awaiting_approval",
            "needs_data",
            "failed",
            "email_failed",
          ])
          .order("id")
          .range(a, b),
      ),
    ),
    section(
      "Stock",
      allRows<{ id: string; name: string; stock: number }>((a, b) =>
        db
          .from("store_products")
          .select("id,name,stock")
          .lt("stock", 10)
          .order("stock")
          .order("id")
          .range(a, b),
      ),
    ),
    section(
      "Donativos mensais",
      allRows<Subscription>((a, b) =>
        db
          .from("donation_subscriptions")
          .select(
            "id,status,amount_cents,donor_name,donor_email,past_due_since,updated_at",
          )
          .in("status", ["active", "past_due"])
          // Subscriptions with a short interval are our own billing tests.
          .is("test_interval_days", null)
          .order("id")
          .range(a, b),
      ),
    ),
    section(
      "Inscrições a meio",
      allRows<Lead>((a, b) =>
        db
          .from("booking_leads")
          .select(
            "id,pilgrimage_id,name,email,updated_at,pilgrimage:pilgrimages(title)",
          )
          .eq("status", "draft")
          .not("email", "is", null)
          .gte("updated_at", daysAgo(14))
          .order("id")
          .range(a, b),
      ),
    ),
  ]);
  const tasks: AttentionItem[] = [];
  const soon: AttentionItem[] = [];
  let overdueAmount = 0;
  const counts: OperationsData["counts"] = {
    receipts: bookings ? 0 : null,
    overdue: bookings ? 0 : null,
    shipping: orders ? 0 : null,
    invoices: documents ? 0 : null,
    members: members ? 0 : null,
    renewals: members ? 0 : null,
    failed: bookings ? 0 : null,
    monthly: subscriptions ? 0 : null,
    // Without the bookings we cannot tell who finished the registration.
    leads: leads && bookings ? 0 : null,
    stock: lowStock ? 0 : null,
  };
  function add(item: AttentionItem) {
    tasks.push(item);
    counts[item.group] = (counts[item.group] || 0) + 1;
  }
  for (const order of orders || []) {
    if (
      order.has_physical &&
      !["enviado", "shipped", "delivered"].includes(
        (order.shipping_status || "").toLowerCase(),
      ) &&
      order.status !== "delivered"
    ) {
      add({
        id: `ship:${order.id}`,
        group: "shipping",
        title: order.buyer_name || "Encomenda por enviar",
        detail: `Encomenda ${order.order_ref} · Paga, por enviar`,
        href: `/admin/encomendas?order=${encodeURIComponent(order.order_ref)}`,
        action: "Abrir encomenda",
        since: order.created_at,
        amount: Number(order.total_amount),
        email: contact(order.buyer_email),
      });
    }
  }
  // Fiscal exceptions come from the invoicing workflow, not a duplicate order counter.
  const labels: Record<string, string> = {
    awaiting_approval: "Aguarda aprovação",
    needs_data: "Dados em falta",
    failed: "Emissão falhou",
    email_failed: "Entrega por email falhou",
  };
  for (const doc of documents || []) {
    const source = doc.source_snapshot || {};
    const what = invoiceSubject[doc.source_type || ""] || "Documento";
    add({
      id: `invoice:${doc.id}`,
      group: "invoices",
      title:
        text(doc.fiscal_snapshot?.customer?.name) ||
        text(source.billing_name) ||
        text(source.buyer_name) ||
        text(source.donor_name) ||
        doc.source_reference ||
        "Documento a rever",
      detail: `${what} · ${labels[doc.status] || "A rever"}`,
      href: "/admin/faturacao",
      action: "Abrir faturação",
      since: doc.created_at,
      amount: doc.amount == null ? undefined : Number(doc.amount),
      // This code means the invoice may already exist: issuing again would duplicate it.
      note:
        doc.last_error_code === "stale_processing_reconciliation_required"
          ? "Pode já ter sido emitida. Confirma na FACT.pt antes de repetir."
          : text(
              doc.status === "email_failed"
                ? doc.email_last_error
                : doc.last_error,
            ),
    });
  }
  const realBookings =
    bookings?.filter(
      (b) => !isCancelled(b) && !isTestPilgrimage(b.pilgrimage?.title),
    ) ?? null;
  const byTrip = new Map<
    string,
    { received: number; outstanding: number; receipts: number; overdue: number }
  >();
  const upcomingIds = new Set(
    (trips || []).filter((t) => !isTestPilgrimage(t.title)).map((t) => t.id),
  );
  const hasNotLeft = (booking: Booking) => {
    const start = booking.pilgrimage?.start_date;
    return start
      ? civilDay(new Date(start)) >= today
      : upcomingIds.has(booking.pilgrimage_id);
  };
  for (const booking of realBookings || []) {
    const totals = byTrip.get(booking.pilgrimage_id) || {
      received: 0,
      outstanding: 0,
      receipts: 0,
      overdue: 0,
    };
    totals.received += Number(booking.paid_amount || 0);
    totals.outstanding += owed(booking);
    const email = bookingEmail(booking);
    const name = bookingName(booking);
    for (const payment of booking.payments || []) {
      if (!isPaymentAwaitingReceiptValidation(payment)) continue;
      totals.receipts++;
      add({
        id: `receipt:${payment.id}`,
        group: "receipts",
        title: name,
        detail: `${booking.pilgrimage?.title || "Peregrinação"} · Comprovativo por validar`,
        href: bookingHref(booking.pilgrimage_id, booking.id),
        action: "Rever pagamento",
        since: payment.created_at || booking.created_at || now.toISOString(),
        amount: Number(payment.amount),
        email,
      });
    }
    const { obligation, late } = nextPayment(booking, now);
    if (obligation && late) {
      totals.overdue++;
      overdueAmount += obligation.remainingAmount;
      add(overdueItem(booking, obligation, now));
    } else if (hasNotLeft(booking) && owed(booking) > 0) {
      if (
        obligation &&
        civilDay(new Date(obligation.dueDate)) <= shiftDay(today, 30)
      )
        soon.push({
          id: `soon:${booking.id}`,
          group: "overdue",
          title: name,
          detail: `${booking.pilgrimage?.title || "Peregrinação"} · ${obligation.obligationLabel}`,
          href: bookingHref(booking.pilgrimage_id, booking.id),
          action: "Abrir reserva",
          since: obligation.dueDate,
          amount: obligation.remainingAmount,
          email,
        });
      // Many people retry until it works; only the last attempt matters.
      const attempts = (booking.payments || [])
        .filter((p) => p.created_at)
        .sort((a, b) => Date.parse(b.created_at!) - Date.parse(a.created_at!));
      const last = attempts.find((p) =>
        ["failed", ...GOOD_PAYMENT].includes(String(p.status).toLowerCase()),
      );
      if (
        last &&
        String(last.status).toLowerCase() === "failed" &&
        last.created_at! >= daysAgo(60)
      ) {
        add({
          id: `failed:${booking.id}`,
          group: "failed",
          title: name,
          detail: `${booking.pilgrimage?.title || "Peregrinação"} · Não voltou a tentar`,
          href: bookingHref(booking.pilgrimage_id, booking.id),
          action: "Abrir reserva",
          since: last.created_at!,
          amount: Number(last.amount),
          email,
        });
      }
    }
    byTrip.set(booking.pilgrimage_id, totals);
  }
  const actualMembers =
    members?.filter(
      (m) => m.is_membro || normalizeQuotaStatus(m.estado_quota) !== "pendente",
    ) ?? null;
  for (const member of actualMembers || []) {
    if (normalizeQuotaStatus(member.estado_quota) !== "expirado") continue;
    add({
      id: `member:${member.id}`,
      group: "members",
      title: member.nome || `Membro ${member.numero_socio}`,
      detail: "Quota por renovar",
      href: `/admin/membros/${encodeURIComponent(member.id)}`,
      action: "Consultar membro",
      since: member.proxima_quota || "",
      email: contact(member.email),
    });
  }
  const active =
    actualMembers?.filter(
      (m) => normalizeQuotaStatus(m.estado_quota) === "pago",
    ) ?? null;
  const renewals = new Map<string, number>();
  for (const member of active || []) {
    const day = member.proxima_quota?.slice(0, 10);
    if (day && day >= today && day <= shiftDay(today, RENEWAL_NOTICE_DAYS))
      renewals.set(day, (renewals.get(day) || 0) + 1);
  }
  for (const [day, count] of renewals) {
    const left = Math.round((Date.parse(day) - Date.parse(today)) / 86400000);
    add({
      id: `renewal:${day}`,
      group: "renewals",
      title: `${count} ${count === 1 ? "quota acaba" : "quotas acabam"} a ${longDay(day)}`,
      detail: `${left === 0 ? "É hoje" : left === 1 ? "É amanhã" : `Faltam ${left} dias`} · ${count} de ${active!.length} membros ativos`,
      href: "/admin/membros",
      action: "Ver membros",
      since: "",
    });
  }
  const monthly = subscriptions?.filter((s) => s.status === "active") ?? null;
  for (const subscription of subscriptions || []) {
    if (subscription.status !== "past_due") continue;
    add({
      id: `monthly:${subscription.id}`,
      group: "monthly",
      title: subscription.donor_name || "Donativo mensal",
      detail: "Donativo mensal · Última cobrança falhou",
      href: `/admin/doacoes?ver=mensais&mensal=${encodeURIComponent(subscription.id)}`,
      action: "Abrir donativo",
      since: subscription.past_due_since || subscription.updated_at,
      amount: Number(subscription.amount_cents) / 100,
      email: contact(subscription.donor_email),
    });
  }
  if (leads && bookings) {
    const key = (trip: string, email: string) =>
      `${trip}:${email.trim().toLowerCase()}`;
    // A finished registration does not always update its lead.
    const registered = new Set(
      bookings.flatMap((b) =>
        (b.pilgrims || []).flatMap((p) =>
          p.email ? [key(b.pilgrimage_id, p.email)] : [],
        ),
      ),
    );
    const seen = new Set<string>();
    for (const lead of leads) {
      if (!lead.email || isTestPilgrimage(lead.pilgrimage?.title)) continue;
      const id = key(lead.pilgrimage_id, lead.email);
      if (registered.has(id) || seen.has(id)) continue;
      seen.add(id);
      add({
        id: `lead:${lead.id}`,
        group: "leads",
        title: lead.name || lead.email,
        detail: `${lead.pilgrimage?.title || "Peregrinação"} · Não acabou a inscrição`,
        href: bookingHref(lead.pilgrimage_id),
        action: "Abrir peregrinação",
        since: lead.updated_at,
        email: lead.email,
      });
    }
  }
  for (const product of lowStock || [])
    add({
      id: `stock:${product.id}`,
      group: "stock",
      title: product.name,
      detail:
        product.stock > 0
          ? `${product.stock} ${product.stock === 1 ? "unidade" : "unidades"} em stock`
          : "Sem stock",
      href: "/admin/loja",
      action: "Abrir loja",
      since: "",
    });
  const upcoming: UpcomingPilgrimage[] = (trips || [])
    .filter(
      (t) =>
        !isTestPilgrimage(t.title) &&
        !["draft", "cancelled", "canceled"].includes(t.status),
    )
    .slice(0, 3)
    .map((t) => {
      const finance = byTrip.get(t.id);
      return {
        id: t.id,
        title: t.title,
        startDate: t.start_date,
        cover: t.cover_image || null,
        status: t.status,
        capacity: Math.max(0, Number(t.total_vacancies || 0)),
        confirmed: Math.max(0, Number(t.confirmed_pax || 0)),
        reserved: Math.max(0, Number(t.pending_pax || 0)),
        available: Math.max(
          0,
          Number(t.effective_vacancies ?? t.current_vacancies ?? 0),
        ),
        received: bookings ? finance?.received || 0 : null,
        outstanding: bookings ? finance?.outstanding || 0 : null,
        pendingReceipts: bookings ? finance?.receipts || 0 : null,
        overdueBookings: bookings ? finance?.overdue || 0 : null,
      };
    });
  const priority: Record<TaskGroup, number> = {
    receipts: 0,
    shipping: 1,
    failed: 2,
    overdue: 3,
    monthly: 4,
    renewals: 5,
    invoices: 6,
    members: 7,
    leads: 8,
    stock: 9,
  };
  tasks.sort(
    (a, b) =>
      priority[a.group] - priority[b.group] ||
      (Date.parse(a.since) || Infinity) - (Date.parse(b.since) || Infinity),
  );
  // Keep a useful sample from every group; the counts always represent all rows.
  const shown = new Map<TaskGroup, number>();
  const sample = tasks.filter((t) => {
    const count = shown.get(t.group) || 0;
    shown.set(t.group, count + 1);
    return count < 20;
  });
  soon.sort((a, b) => Date.parse(a.since) - Date.parse(b.since));
  return {
    due: bookings && {
      overdueAmount,
      soonCount: soon.length,
      soonAmount: soon.reduce((sum, item) => sum + item.amount!, 0),
      soon: soon.slice(0, 40),
    },
    tasks: sample,
    counts,
    upcoming,
    activeMembers: active?.length ?? null,
    outstanding: realBookings
      ? realBookings.filter(hasNotLeft).reduce((sum, b) => sum + owed(b), 0)
      : null,
    confirmedBookings: realBookings
      ? realBookings.filter((b) => b.status === "confirmed" && hasNotLeft(b))
          .length
      : null,
    monthlyDonations: monthly && {
      count: monthly.length,
      amount: monthly.reduce((sum, s) => sum + Number(s.amount_cents), 0) / 100,
    },
    errors,
    updatedAt: now.toISOString(),
  };
}
