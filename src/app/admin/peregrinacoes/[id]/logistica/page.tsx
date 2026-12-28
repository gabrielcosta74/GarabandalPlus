"use client";
import { Suspense } from "react";
import { useParams } from "next/navigation";
import AdminLayout from "../../../../../components/admin/AdminLayout";
import { LogisticsPage } from "../../../../../components/admin/logistics/LogisticsPage";
import { Loading } from "../../../../../components/admin/trip/TripPage";

export default function AdminLogisticsPage() {
  const id = String(useParams().id);
  return (
    <AdminLayout title="Logística" hideHeader tight className="bg-white!">
      <Suspense fallback={<Loading />}>
        <LogisticsPage key={id} id={id} />
      </Suspense>
    </AdminLayout>
  );
}
