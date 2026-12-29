"use client";

import { useState } from "react";
import useSWR from "swr";
import AdminLayout from "../../../components/admin/AdminLayout";
import { adminFetch } from "../../../lib/admin-fetch";
import DashboardView from "../../../components/admin/dashboard/DashboardView";
import {
  civilDay,
  shiftDay,
  type AccountingData,
  type FinanceData,
  type OperationsData,
} from "../../../lib/admin-dashboard/model";

export default function AdminDashboardPage() {
  const [range, setRange] = useState("30");
  const [custom, setCustom] = useState(() => ({
    from: shiftDay(civilDay(new Date()), -29),
    to: civilDay(new Date()),
  }));
  const params = new URLSearchParams({ range });
  if (range === "custom") {
    params.set("from", custom.from);
    params.set("to", custom.to);
  }
  const options = {
    refreshInterval: 60000,
    revalidateOnFocus: true,
    refreshWhenHidden: false,
    shouldRetryOnError: false,
  };
  const operations = useSWR<OperationsData>(
    "/api/admin/dashboard/operations",
    adminFetch,
    options,
  );
  // Never display the previous range under a newly selected range while it is loading.
  const finance = useSWR<FinanceData>(
    `/api/admin/dashboard?${params}`,
    adminFetch,
    options,
  );
  // Same request as the default period, so it is only sent once.
  const recent = useSWR<FinanceData>(
    "/api/admin/dashboard?range=30",
    adminFetch,
    options,
  );
  const accounting = useSWR<AccountingData>(
    "/api/admin/dashboard/accounting",
    adminFetch,
    { ...options, refreshInterval: 300000 },
  );
  const refresh = () => {
    void Promise.allSettled([
      operations.mutate(),
      finance.mutate(),
      recent.mutate(),
      accounting.mutate(),
    ]);
  };
  return (
    <AdminLayout title="Resumo" hideHeader tight className="bg-white!">
      <DashboardView
        operations={operations.data}
        finance={finance.data}
        operationsError={operations.error?.message}
        financeError={finance.error?.message}
        recent={recent.data}
        recentError={recent.error?.message}
        accounting={accounting.data}
        accountingError={accounting.error?.message}
        onRefresh={refresh}
        range={range}
        onRange={setRange}
        customFrom={custom.from}
        customTo={custom.to}
        onCustom={(from, to) => setCustom({ from, to })}
      />
    </AdminLayout>
  );
}
