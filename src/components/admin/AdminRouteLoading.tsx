"use client";
import { usePathname } from "next/navigation";
import AdminLayout from "./AdminLayout";
import AdminLoading from "./AdminLoading";
import { currentPage } from "./sidebar/menu";

/** These areas are in the menu but have their own full-screen layout. */
const OWN_LAYOUT = [
  "/admin/cms",
  "/admin/email",
  "/admin/marketing",
];

/** Between two pages the menu stays where it is. */
export default function AdminRouteLoading() {
  const pathname = usePathname();
  const page = currentPage(pathname);
  if (
    !page ||
    OWN_LAYOUT.some((area) => page === area || page.startsWith(`${area}/`))
  )
    return <AdminLoading />;
  return (
    <AdminLayout hideHeader isLoading>
      {null}
    </AdminLayout>
  );
}
