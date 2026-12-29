import {
  BedDouble,
  Bus,
  Landmark,
  Plane,
  Receipt,
  Utensils,
  WalletCards,
  DoorOpen,
  type LucideIcon,
} from "lucide-react";
import type { Line, Todo } from "./model";
import s from "./logistics.module.css";

export const ICONS: Record<Todo["kind"], LucideIcon> = {
  hotel: BedDouble,
  restaurant: Utensils,
  transport: Bus,
  museum: Landmark,
  flight: Plane,
  other: Receipt,
  rooms: DoorOpen,
  money: WalletCards,
};

/** What it is, inside how much of it is already paid. */
export function Mark({ line, large }: { line: Line; large?: boolean }) {
  const Icon = ICONS[line.kind];
  const share = line.total > 0 ? Math.min(1, line.paid / line.total) : 0;
  return (
    <span className={s.mark} data-large={large || undefined} aria-hidden>
      <svg viewBox="0 0 48 48">
        <circle cx="24" cy="24" r="21.5" />
        {share > 0 && (
          <circle
            cx="24"
            cy="24"
            r="21.5"
            pathLength={100}
            strokeDasharray={`${Math.max(4, share * 100)} 200`}
            data-paid={line.left > 0.5 ? "part" : "all"}
          />
        )}
      </svg>
      <Icon size={large ? 32 : 19} />
    </span>
  );
}
