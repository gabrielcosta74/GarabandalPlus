import type { SupabaseClient } from "@supabase/supabase-js";
import {
  changedColumns,
  dayRow,
  listChanges,
  memberRow,
  mergePricing,
  readDraft,
  stopRow,
  type Draft,
  type Row,
} from "./draft";

type Database = Pick<SupabaseClient, "from">;

export async function loadSite(db: Database, id: string): Promise<Draft> {
  const list = (table: string) =>
    db.from(table).select("*").eq("pilgrimage_id", id);
  const [trip, days, stops, team] = await Promise.all([
    db.from("pilgrimages").select("*").eq("id", id).single(),
    list("pilgrimage_itinerary_items")
      .order("day_number", { ascending: true })
      .order("display_order", { ascending: true }),
    list("pilgrimage_stages").order("display_order"),
    list("pilgrimage_team_members").order("display_order"),
  ]);
  // A list that failed to load must never look like an empty one.
  const error = trip.error || days.error || stops.error || team.error;
  if (error) throw error;
  return readDraft(trip.data, days.data || [], stops.data || [], team.data || []);
}

const reason = (error: { code?: string; message: string }) =>
  error.code === "23505"
    ? "Já existe outra peregrinação com esse endereço."
    : error.code === "PGRST116" || error.code === "42501"
      ? "A sessão de administrador expirou. Entre outra vez e guarde."
      : error.message;

/**
 * Writes what changed, one table after another. `onSaved` hears about each
 * piece as soon as it is stored, so a failure half way leaves the editor
 * knowing exactly what is still to save.
 */
export async function saveSite(
  db: Database,
  id: string,
  base: Draft,
  now: Draft,
  onSaved: (piece: Partial<Draft>) => void,
  recount: () => Promise<unknown>,
) {
  const columns = changedColumns(base.form, now.form);
  if (mergePricing({}, base.form, now.form)) {
    const { data, error } = await db
      .from("pilgrimages")
      .select("pricing_config")
      .eq("id", id)
      .single();
    if (error) throw new Error(reason(error));
    columns.pricing_config = mergePricing(
      data.pricing_config,
      base.form,
      now.form,
    );
  }
  if (Object.keys(columns).length) {
    const { error } = await db
      .from("pilgrimages")
      .update(columns)
      .eq("id", id)
      .select("id")
      .single();
    if (error) throw new Error(reason(error));
    onSaved({ form: now.form });
  }
  // Right after the seats are stored, so that a later failure cannot skip it.
  const stale =
    "total_vacancies" in columns &&
    !(await recount().then(
      () => true,
      () => false,
    ));

  const sync = async (
    table: string,
    name: string,
    changes: { save: Row[]; remove: string[] } | null,
    piece: Partial<Draft>,
  ) => {
    if (!changes) return;
    // New and changed rows first: if this fails, nothing has been removed.
    if (changes.save.length) {
      const { data, error } = await db
        .from(table)
        .upsert(changes.save, { onConflict: "id" })
        .select("id");
      if (error || data?.length !== changes.save.length)
        throw new Error(
          `Não foi possível guardar ${name}. ${error ? reason(error) : "Entre outra vez e guarde."}`,
        );
    }
    if (changes.remove.length) {
      const { error } = await db.from(table).delete().in("id", changes.remove);
      if (error)
        throw new Error(
          `Não foi possível retirar o que tirou de ${name}. ${reason(error)}`,
        );
    }
    onSaved(piece);
  };
  await sync(
    "pilgrimage_itinerary_items",
    "o programa",
    listChanges(base.days, now.days, id, dayRow),
    { days: now.days },
  );
  await sync(
    "pilgrimage_stages",
    "o mapa",
    listChanges(base.stops, now.stops, id, stopRow),
    { stops: now.stops },
  );
  await sync(
    "pilgrimage_team_members",
    "a equipa",
    listChanges(base.team, now.team, id, memberRow),
    { team: now.team },
  );

  if (stale)
    throw new Error(
      "Ficou tudo guardado, mas os lugares livres não foram recalculados. Mude os lugares e guarde outra vez.",
    );
}
