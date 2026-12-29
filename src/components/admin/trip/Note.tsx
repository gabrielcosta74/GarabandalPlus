"use client";
import { useEffect, useRef, useState } from "react";
import useSWR from "swr";
import { toast } from "sonner";
import { adminFetch } from "../../../lib/admin-fetch";
import type { Entry } from "./model";
import s from "./panel.module.css";

const options = { shouldRetryOnError: false, revalidateOnFocus: false };
const none: Record<string, string> = {};

/** Internal notes, kept by person. Only the team ever sees them. */
export function useNotes(trip: string) {
  const url = `/api/admin/logistics/${trip}/notes`;
  const { data, error, mutate } = useSWR<{ notes: Record<string, string> }>(url, adminFetch, options);
  const notes = data?.notes || none;
  const of = (entry: Entry) =>
    entry.people
      .map((person) => notes[person.id])
      .filter(Boolean)
      .join("\n");
  const save = async (entry: Entry, note: string) => {
    const [first, ...rest] = entry.people;
    const put = (personId: string, text: string) =>
      adminFetch(url, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ personId, kind: "pilgrim", note: text }),
      });
    // One note for the booking: written first, and only then the others go.
    await put(first.id, note);
    for (const person of rest) if (notes[person.id]) await put(person.id, "");
    const next = { ...notes, [first.id]: note };
    for (const person of rest) delete next[person.id];
    if (!note) delete next[first.id];
    await mutate({ notes: next }, { revalidate: false });
  };
  return { of, save, ready: !!data, failed: !!error };
}

export function Note({
  entry,
  trip,
  say,
}: {
  entry: Entry;
  trip: string;
  say: (text: string) => void;
}) {
  const notes = useNotes(trip);
  const saved = notes.of(entry);
  const [text, setText] = useState<string | null>(null);
  const sending = useRef(false);
  useEffect(() => setText(null), [entry.id]);
  if (!entry.people.length || (!notes.ready && !notes.failed)) return null;
  const keep = async () => {
    const note = text?.trim();
    if (note === undefined || note === saved || sending.current) return;
    sending.current = true;
    try {
      await notes.save(entry, note);
      setText(null);
      say("Nota guardada");
    } catch (error) {
      const problem = error instanceof Error ? error.message : "Tente outra vez.";
      say("A nota não ficou guardada");
      toast.error(`A nota de ${entry.title} não ficou guardada. ${problem}`);
    } finally {
      sending.current = false;
    }
  };
  return (
    <section>
      <h3>Nota interna</h3>
      {notes.failed ? (
        <p className={s.note}>Não foi possível ler as notas.</p>
      ) : (
        <label className={`${s.field} ${s.memo}`}>
          <span className="sr-only">Nota interna</span>
          <textarea
            rows={2}
            value={text ?? saved}
            placeholder="Só a equipa vê. Guarda sozinho."
            onChange={(e) => setText(e.target.value)}
            onBlur={() => void keep()}
            onKeyDown={(e) => e.key === "Escape" && e.currentTarget.blur()}
          />
        </label>
      )}
    </section>
  );
}
