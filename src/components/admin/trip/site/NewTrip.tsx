"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft, LoaderCircle, Menu as MenuIcon } from "lucide-react";
import { useSWRConfig } from "swr";
import { adminFetch } from "../../../../lib/admin-fetch";
import { supabaseBrowser } from "../../../../lib/supabase-browser";
import { serializeCivilDateForStorage } from "../../../../lib/utils";
import { useAdminMenu } from "../../AdminLayout";
import t from "../trip.module.css";
import { slugify } from "./draft";
import { Figure, Line, price as written, When } from "./fields";
import s from "./site.module.css";

/** Only what a trip cannot exist without. The rest is written in the editor,
 * and nobody outside the team sees it until it is published. */
export function NewTrip() {
  const openMenu = useAdminMenu();
  const router = useRouter();
  const { mutate } = useSWRConfig();
  const [title, setTitle] = useState("");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [price, setPrice] = useState<number | null>(null);
  const [fee, setFee] = useState<number | null>(500);
  const [seats, setSeats] = useState<number | null>(50);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const create = async () => {
    const wrong = !title.trim()
      ? "Escreva o título."
      : !slugify(title)
        ? "O título precisa de letras."
        : !start || !end
          ? "Escolha a partida e o regresso."
          : end < start
            ? "O regresso é antes da partida."
            : price === null
              ? "Escreva o valor da peregrinação."
              : fee === null
                ? "Escreva a taxa de inscrição, mesmo que seja 0."
                : seats === null
                  ? "Escreva quantos lugares há."
                  : "";
    setProblem(wrong);
    if (wrong) return;
    setBusy(true);
    const row = {
      title: title.trim(),
      status: "draft",
      start_date: serializeCivilDateForStorage(start),
      end_date: serializeCivilDateForStorage(end),
      base_price: price,
      deposit_value: fee,
      total_vacancies: seats,
      current_vacancies: seats,
    };
    const insert = (slug: string) =>
      supabaseBrowser
        .from("pilgrimages")
        .insert({ ...row, slug })
        .select("id")
        .single();
    let made = await insert(slugify(title));
    // The same title was used before: the address gets an ending of its own.
    if (made.error?.code === "23505")
      made = await insert(
        `${slugify(title)}-${crypto.randomUUID().slice(0, 4)}`,
      );
    if (made.error) {
      setBusy(false);
      return setProblem(
        made.error.code === "42501"
          ? "A sessão de administrador expirou. Entre outra vez."
          : "Não foi possível criar a peregrinação. Tente outra vez.",
      );
    }
    const { id } = made.data;
    await adminFetch(`/api/admin/pilgrimages/${id}/vacancies`, {
      method: "POST",
    }).catch(() => null);
    await mutate("admin-pilgrimages");
    router.replace(`/admin/peregrinacoes/${id}?tab=site`);
  };
  return (
    <div className={t.page}>
      <div className={t.crumb}>
        <button
          type="button"
          className={`${t.round} ${t.burger}`}
          aria-label="Abrir menu"
          onClick={openMenu}
        >
          <MenuIcon size={20} />
        </button>
        <Link href="/admin/peregrinacoes" className={t.back}>
          <ChevronLeft size={20} />
          Peregrinações
        </Link>
      </div>
      <form
        className={s.create}
        onChange={() => setProblem("")}
        onSubmit={(event) => {
          event.preventDefault();
          if (!busy) void create();
        }}
      >
        <h1>Nova peregrinação</h1>
        <p className={s.lead}>
          Começa como rascunho, que só a equipa vê. O programa, as fotos e o
          resto escreve a seguir.
        </p>
        <div className={s.fields}>
          <Line
            label="Título"
            value={title}
            onChange={setTitle}
            example="Peregrinação a Garabandal, outubro de 2027"
            hint={
              slugify(title) ? `/peregrinacoes/${slugify(title)}` : undefined
            }
          />
          <div className={s.columns}>
            <When label="Partida" value={start} onChange={setStart} />
            <When label="Regresso" value={end} min={start} onChange={setEnd} />
          </div>
          <div className={s.columns}>
            <Figure
              label="Valor por pessoa"
              unit="€"
              value={price}
              onChange={setPrice}
            />
            <Figure
              label="Taxa de inscrição"
              unit="€"
              value={fee}
              onChange={setFee}
              hint={
                price !== null && fee !== null
                  ? `Total: ${written(price + fee)}`
                  : undefined
              }
            />
            <Figure whole label="Lugares" value={seats} onChange={setSeats} />
          </div>
        </div>
        {problem && (
          <p role="alert" className={s.bad}>
            {problem}
          </p>
        )}
        <button type="submit" className={s.solid} disabled={busy}>
          {busy && <LoaderCircle size={18} className={s.spin} />}
          Criar rascunho
        </button>
      </form>
    </div>
  );
}
