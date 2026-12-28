"use client";
import { useState } from "react";
import { Copy, KeyRound, Link2, LoaderCircle, RefreshCw } from "lucide-react";
import useSWR from "swr";
import { toast } from "sonner";
import { adminFetch } from "../../../../lib/admin-fetch";
import { Confirm } from "../Confirm";
import { Group, Switch, When, useEditing } from "./fields";
import s from "./site.module.css";

const two = (n: number) => String(n).padStart(2, "0");
/** The admin types and reads the time of their own computer. */
const toLocal = (iso: string | null) => {
  const at = iso ? new Date(iso) : null;
  return at && Number.isFinite(at.getTime())
    ? `${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())}T${two(at.getHours())}:${two(at.getMinutes())}`
    : "";
};
const inFull = (iso: string) =>
  new Intl.DateTimeFormat("pt-PT", {
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));

export function Launch({ id }: { id: string }) {
  const { form, base, set } = useEditing();
  const url = `/api/admin/pilgrimages/${id}/early-access-code`;
  const { data, error, mutate } = useSWR<{ code: string | null }>(
    url,
    adminFetch,
    { shouldRetryOnError: false, revalidateOnFocus: false },
  );
  const [busy, setBusy] = useState(false);
  const [asked, setAsked] = useState<"generate" | "clear" | null>(null);
  const code = data?.code;
  const ahead = !!form.launch && Date.parse(form.launch) > Date.now();

  const act = async (action: "generate" | "clear") => {
    await mutate(
      await adminFetch<{ code: string | null }>(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      }),
      { revalidate: false },
    );
  };
  const copy = (text: string, what: string) =>
    navigator.clipboard.writeText(text).then(
      () => toast.success(`${what} copiado`),
      () => toast.error("Não foi possível copiar."),
    );
  const later = (hours: number) =>
    set("launch", new Date(Date.now() + hours * 3600000).toISOString());

  return (
    <>
      <p className={s.lead}>
        Mostre a peregrinação primeiro a quem tem o código, por exemplo no grupo
        de WhatsApp. Até à abertura, não aparece no site nem no Google.
      </p>
      <Switch
        label="Acesso antecipado"
        note={
          !form.early
            ? "Desligado: a página abre a todos."
            : !ahead
              ? form.launch
                ? `Abriu a todos em ${inFull(form.launch)}.`
                : "Falta escolher quando abre a todos."
              : code === null
                ? "Falta criar o código: ninguém consegue entrar."
                : `Só com código até ${inFull(form.launch!)}.`
        }
        checked={form.early}
        onChange={(value) => set("early", value)}
      />
      {form.early && (
        <>
          <Group title="Abre a todos">
            <div className={s.opening}>
              <When
                time
                label="Dia e hora"
                value={toLocal(form.launch)}
                onChange={(value) =>
                  set("launch", value ? new Date(value).toISOString() : null)
                }
              />
              <div className={s.quick}>
                <button type="button" onClick={() => later(48)}>
                  Daqui a 48 horas
                </button>
                <button type="button" onClick={() => later(72)}>
                  72 horas
                </button>
                <button type="button" onClick={() => later(168)}>
                  1 semana
                </button>
              </div>
            </div>
          </Group>
          <Group title="Código">
            {error ? (
              <p className={s.hint}>
                Não foi possível ver o código.{" "}
                <button type="button" onClick={() => void mutate()}>
                  Tentar outra vez
                </button>
              </p>
            ) : code ? (
              <div className={s.code}>
                <output>{code}</output>
                <div className={s.quick}>
                  <button type="button" onClick={() => copy(code, "Código")}>
                    <Copy size={16} />
                    Copiar código
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      copy(
                        `${location.origin}/peregrinacoes/${base.form.slug}`,
                        "Link",
                      )
                    }
                  >
                    <Link2 size={16} />
                    Copiar link
                  </button>
                  <button type="button" onClick={() => setAsked("generate")}>
                    <RefreshCw size={16} />
                    Criar outro
                  </button>
                  <button
                    type="button"
                    data-danger
                    onClick={() => setAsked("clear")}
                  >
                    Apagar
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                className={s.solid}
                disabled={busy || !data}
                onClick={async () => {
                  setBusy(true);
                  await act("generate").catch((problem: Error) =>
                    toast.error(problem.message),
                  );
                  setBusy(false);
                }}
              >
                {busy ? (
                  <LoaderCircle size={18} className={s.spin} />
                ) : (
                  <KeyRound size={18} />
                )}
                Criar código
              </button>
            )}
          </Group>
        </>
      )}
      <Confirm
        open={!!asked}
        title={asked === "clear" ? "Apagar o código?" : "Criar outro código?"}
        text="O código atual deixa logo de funcionar para quem já o recebeu."
        action={asked === "clear" ? "Apagar" : "Criar outro"}
        onClose={() => setAsked(null)}
        onConfirm={() => act(asked!)}
      />
    </>
  );
}
