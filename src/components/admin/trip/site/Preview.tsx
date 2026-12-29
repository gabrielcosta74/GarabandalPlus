"use client";
import { useState } from "react";
import { ExternalLink, Laptop, RefreshCw, Smartphone } from "lucide-react";
import { useEditing } from "./fields";
import s from "./site.module.css";

export const pageHref = (id: string, form: { status: string; slug: string }) =>
  form.status === "draft" || !form.slug
    ? `/peregrinacoes/preview-admin?previewId=${encodeURIComponent(id)}`
    : `/peregrinacoes/${encodeURIComponent(form.slug)}`;

export function Preview({
  id,
  dirty,
  saves,
}: {
  id: string;
  dirty: boolean;
  /** How many times it was saved: each one asks for the page again. */
  saves: number;
}) {
  const { base } = useEditing();
  const [phone, setPhone] = useState(false);
  const [round, setRound] = useState(0);
  const src = pageHref(id, base.form);
  return (
    <>
      <div className={s.viewing}>
        <p className={s.hint}>
          {dirty
            ? "Mostra a última versão guardada. As alterações aparecem depois de guardar."
            : base.form.status === "draft"
              ? "Está em rascunho: só a equipa consegue ver."
              : "É assim que as pessoas veem a página."}
        </p>
        <div className={s.toggle} role="group" aria-label="Tamanho do ecrã">
          <button
            type="button"
            aria-pressed={!phone}
            onClick={() => setPhone(false)}
          >
            <Laptop size={17} />
            Computador
          </button>
          <button
            type="button"
            aria-pressed={phone}
            onClick={() => setPhone(true)}
          >
            <Smartphone size={17} />
            Telemóvel
          </button>
        </div>
        <button
          type="button"
          className={s.icon}
          aria-label="Atualizar"
          onClick={() => setRound((n) => n + 1)}
        >
          <RefreshCw size={18} />
        </button>
        <a
          className={s.icon}
          href={src}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Abrir noutro separador"
        >
          <ExternalLink size={18} />
        </a>
      </div>
      <div className={s.screen} data-phone={phone || undefined}>
        <iframe
          key={`${src}-${round}-${saves}`}
          src={src}
          title="Página da peregrinação"
        />
      </div>
    </>
  );
}
