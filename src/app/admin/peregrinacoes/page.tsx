"use client";

import useSWR from "swr";
import AdminLayout from "../../../components/admin/AdminLayout";
import { PilgrimageList } from "../../../components/admin/pilgrimages/PilgrimageList";
import type { TripMoney } from "../../../lib/admin-dashboard/trips";
import { adminFetch } from "../../../lib/admin-fetch";
import { loadAdminPilgrimages } from "../../../lib/admin-pilgrimages";
import { supabaseBrowser } from "../../../lib/supabase-browser";

type Copy = {
  pilgrimage: { id: string };
  summary?: Record<string, { skippedDuplicates?: number }>;
};
const options = { shouldRetryOnError: false, revalidateOnFocus: true };

export default function AdminPilgrimagesPage() {
  const trips = useSWR(
    "admin-pilgrimages",
    () => loadAdminPilgrimages(supabaseBrowser),
    options,
  );
  const money = useSWR<Record<string, TripMoney>>(
    "/api/admin/pilgrimages",
    adminFetch,
    options,
  );
  return (
    <AdminLayout title="Peregrinações" hideHeader tight className="bg-white!">
      <PilgrimageList
        trips={trips.data}
        failed={!!trips.error}
        money={money.data}
        moneyFailed={!!money.error}
        onRetry={() => {
          void trips.mutate();
          void money.mutate();
        }}
        onDelete={async (id) => {
          await adminFetch(`/api/admin/pilgrimages/${id}`, {
            method: "DELETE",
          });
          await trips.mutate((rows) => rows?.filter((row) => row.id !== id), {
            revalidate: false,
          });
        }}
        onDuplicate={async (id) => {
          const body = await adminFetch<Copy>(
            `/api/admin/pilgrimages/${id}/duplicate`,
            { method: "POST" },
          );
          void trips.mutate();
          const skipped = (part?: { skippedDuplicates?: number }) =>
            Number(part?.skippedDuplicates || 0);
          return {
            id: body.pilgrimage.id,
            removed:
              skipped(body.summary?.stages) + skipped(body.summary?.itinerary),
          };
        }}
      />
    </AdminLayout>
  );
}
