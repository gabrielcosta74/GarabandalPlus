"use client";
import { createContext, useContext, useState } from "react";
import s from "./trip.module.css";

/** Profile photos by pilgrim id. They arrive after the list and never hold it. */
export const Photos = createContext<Record<string, string>>({});

export function Face({
  people,
  initials,
  large,
}: {
  people: { id: string }[];
  initials: string;
  large?: boolean;
}) {
  const photos = useContext(Photos);
  const [broken, setBroken] = useState("");
  const found = people.map((person) => photos[person.id]).find(Boolean);
  // Google sends a tiny picture unless a size is asked for.
  const photo = found?.replace(/=s\d+-c$/, large ? "=s256-c" : "=s128-c");
  return (
    <span className={s.face} aria-hidden>
      {initials}
      {photo && photo !== broken && (
        <img
          src={photo}
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setBroken(photo)}
        />
      )}
    </span>
  );
}
