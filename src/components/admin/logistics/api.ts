import { adminFetch } from "../../../lib/admin-fetch";

type Values = Record<string, unknown>;
const json = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

/** Every write of the logistics pages, in one place. */
export function logisticsApi(id: string) {
  const base = `/api/admin/logistics/${id}`;
  const table = (name: "stays" | "costs" | "quotes" | "rooms" | "seats" | "withdrawals") => ({
    create: (values: Values) =>
      adminFetch<{ id: string }>(`${base}/${name}`, json("POST", values)),
    change: (row: string, values: Values) =>
      adminFetch(`${base}/${name}`, json("PATCH", { id: row, ...values })),
    remove: (row: string) =>
      adminFetch(`${base}/${name}?id=${encodeURIComponent(row)}`, { method: "DELETE" }),
  });
  const plan = (stay: string) => `${base}/stays/${stay}/installments`;
  return {
    stays: table("stays"),
    costs: table("costs"),
    quotes: table("quotes"),
    rooms: table("rooms"),
    seats: table("seats"),
    withdrawals: table("withdrawals"),
    merge: (keepId: string, dropId: string) =>
      adminFetch(`${base}/stays/merge`, json("POST", { keepId, dropId })),
    plan: {
      add: (stay: string, items: { label: string; dueDate: string; amount: number }[]) =>
        adminFetch(plan(stay), json("POST", { items })),
      change: (stay: string, row: string, values: Values) =>
        adminFetch(plan(stay), json("PATCH", { id: row, ...values })),
      remove: (stay: string, row: string) =>
        adminFetch(`${plan(stay)}?installmentId=${encodeURIComponent(row)}`, { method: "DELETE" }),
    },
    bank: {
      link: (values: Values) => adminFetch<{ id: string }>(`${base}/bank`, json("POST", values)),
      outside: (agreementId: string, outside: number) =>
        adminFetch(`${base}/bank`, json("PATCH", { agreementId, outside })),
    },
    place: (person: { id: string; kind: string }, roomId: string | null) =>
      adminFetch(
        `${base}/rooms/members`,
        json("PUT", {
          personId: person.id,
          kind: person.kind === "pilgrim" ? "pilgrim" : "seat",
          roomId,
        }),
      ),
    generate: () =>
      adminFetch<{ rooms: number; placed: number }>(
        `${base}/rooms/generate`,
        json("POST", { replace: true }),
      ),
  };
}
export type LogisticsApi = ReturnType<typeof logisticsApi>;

export type AgreementDetail = {
  agreement: {
    id: string;
    supplier: string;
    description: string | null;
    total: number;
    paidOutsideBank: number;
    paid: number;
    remaining: number;
  };
  payments: {
    id: string;
    booking_date: string;
    amount: number;
    description_raw: string | null;
  }[];
  documents: { id: string; fileName: string | null; kind: string; url: string | null }[];
};

/** The agreement lives in the accounting; these are its own routes. */
const ledger = "/api/admin/contabilidade";
export const agreements = {
  url: (id: string) => `${ledger}/acordos/${id}`,
  create: (values: Values) =>
    adminFetch<{ id: string }>(`${ledger}/acordos`, json("POST", values)),
  change: (id: string, values: Values) =>
    adminFetch(`${ledger}/acordos/${id}`, json("PATCH", values)),
  cancel: (id: string) => adminFetch(`${ledger}/acordos/${id}`, { method: "DELETE" }),
  link: (movement: string, agreementId: string) =>
    adminFetch(`${ledger}/movimentos/${movement}/acordo`, json("POST", { agreementId })),
  unlink: (movement: string) =>
    adminFetch(`${ledger}/movimentos/${movement}/acordo`, { method: "DELETE" }),
  attach: (id: string, file: File, kind: "proforma" | "fatura") => {
    const form = new FormData();
    form.append("file", file);
    form.append("kind", kind);
    return adminFetch(`${ledger}/acordos/${id}/documentos`, { method: "POST", body: form });
  },
};
