"use client";
import Link from "next/link";
import { Menu, MenuButton, MenuItem, MenuItems } from "@headlessui/react";
import {
  ClipboardList,
  Copy,
  Ellipsis,
  FileCheck2,
  Pencil,
  Trash2,
  Users,
  Utensils,
} from "lucide-react";
import type { AdminPilgrimage } from "../../../lib/admin-pilgrimages";
import { shortTitle } from "./list";
import s from "./pilgrimages.module.css";

export const tripHref = (id: string) => `/admin/peregrinacoes/${id}`;
export const shortcuts = (item: AdminPilgrimage) => {
  const href = tripHref(item.id);
  return [
    { label: "Inscrições", href: `${href}?tab=bookings`, Icon: Users },
    { label: "Logística", href: `${href}/logistica`, Icon: ClipboardList },
    { label: "Alergias", href: `${href}?tab=dietary`, Icon: Utensils },
    ...(item.checkin_form_enabled
      ? [
          {
            label: "Check-in",
            href: `${href}?tab=checkin_data`,
            Icon: FileCheck2,
          },
        ]
      : []),
  ];
};
export type TripAction = (
  kind: "duplicate" | "delete",
  item: AdminPilgrimage,
) => void;

export function TripMenu({
  item,
  full,
  onAction,
}: {
  item: AdminPilgrimage;
  /** Small rows have no buttons of their own, so the menu brings them all. */
  full?: boolean;
  onAction: TripAction;
}) {
  return (
    <Menu>
      <MenuButton
        className={`${s.round} ${s.more}`}
        aria-label={`Opções de ${shortTitle(item.title)}`}
      >
        <Ellipsis size={20} />
      </MenuButton>
      <MenuItems anchor="bottom end" transition className={s.menu}>
        {full && (
          <>
            {shortcuts(item).map(({ label, href, Icon }) => (
              <MenuItem key={label}>
                <Link href={href}>
                  <Icon size={17} />
                  {label}
                </Link>
              </MenuItem>
            ))}
            <hr />
          </>
        )}
        <MenuItem>
          <Link href={`${tripHref(item.id)}?tab=site`}>
            <Pencil size={17} />
            Editar
          </Link>
        </MenuItem>
        <MenuItem>
          <button type="button" onClick={() => onAction("duplicate", item)}>
            <Copy size={17} />
            Duplicar
          </button>
        </MenuItem>
        <MenuItem>
          <button
            type="button"
            data-danger
            onClick={() => onAction("delete", item)}
          >
            <Trash2 size={17} />
            Eliminar
          </button>
        </MenuItem>
      </MenuItems>
    </Menu>
  );
}
