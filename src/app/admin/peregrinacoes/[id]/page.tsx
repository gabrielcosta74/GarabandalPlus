"use client";

import { Suspense } from "react";
import { useParams } from "next/navigation";
import AdminLayout from "../../../../components/admin/AdminLayout";
import { NewTrip } from "../../../../components/admin/trip/site/NewTrip";
import { Loading, TripPage } from "../../../../components/admin/trip/TripPage";

export default function AdminPilgrimagePage() {
  const id = String(useParams().id);
  return (
    <AdminLayout title="Peregrinação" hideHeader tight className="bg-white!">
      <Suspense fallback={<Loading />}>
        {id === "nova" ? <NewTrip /> : <TripPage key={id} id={id} />}
      </Suspense>
    </AdminLayout>
  );
}
