import {
  Bell,
  Gavel,
  HandCoins,
  Heart,
  House,
  Mail,
  MapPin,
  ShoppingBag,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { PaymentMethodKey } from "../../../lib/payment-method";
import PaymentMark from "../PaymentMark";

const icons: Record<string, LucideIcon> = {
  booking: MapPin,
  member: Users,
  order: ShoppingBag,
  donation: Heart,
  auction: Gavel,
  house_booking: House,
  email: Mail,
  salary: HandCoins,
};

/** The payment logo when we know it, otherwise what the notice is about. */
export function ActivityIcon({
  kind,
  method,
}: {
  kind: string;
  method?: PaymentMethodKey;
}) {
  if (method && method !== "other") return <PaymentMark method={method} />;
  const Icon = icons[kind] ?? Bell;
  return (
    <span
      aria-hidden="true"
      className="flex h-8 w-[46px] shrink-0 items-center justify-center rounded-[7px] border border-line bg-white text-ink-soft"
    >
      <Icon size={18} strokeWidth={1.75} />
    </span>
  );
}
