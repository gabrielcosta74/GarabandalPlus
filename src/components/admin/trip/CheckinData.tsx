"use client";
import { useState } from "react";
import Link from "next/link";
import {
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  LoaderCircle,
} from "lucide-react";
import { toast } from "sonner";
import type { AdminPilgrimage } from "../../../lib/admin-pilgrimages";
import { adminDownload } from "../../../lib/admin-fetch";
import {
  checkinFormPath,
  documentTypeLabel,
} from "../../../lib/pilgrimage-checkin";
import { normalize } from "../pilgrimages/list";
import { dayLabel } from "../dashboard/format";
import { initials, properName } from "./model";
import s from "./trip.module.css";
import t from "./travellers.module.css";

type Submission = {
  id: number;
  full_name: string;
  nationality: string;
  document_type: string;
  document_number: string;
  document_issued_on: string;
  document_expires_on: string;
  birth_date: string;
  full_address: string;
  postal_code: string;
  city: string;
  phone: string;
  email: string;
  submitted_at: string;
};
export type CheckinAnswers = {
  pilgrimage: { checkin_form_enabled: boolean };
  submissions: Submission[];
  archives?: { id: string; title: string; count: number }[];
};
const day = (value: string) =>
  new Intl.DateTimeFormat("pt-PT", { timeZone: "UTC" }).format(
    new Date(`${value.slice(0, 10)}T00:00:00Z`),
  );

export function CheckinData({
  trip,
  query,
  answers,
  failed,
  onRetry,
  onSite,
}: {
  trip: AdminPilgrimage;
  query: string;
  answers?: CheckinAnswers;
  failed: boolean;
  onRetry: () => void;
  onSite: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);
  if (!answers)
    return failed ? (
      <div role="alert" className={s.empty}>
        <p>Não foi possível carregar os dados de check-in.</p>
        <button type="button" onClick={onRetry}>
          Tentar outra vez
        </button>
      </div>
    ) : (
      <div role="status" aria-label="A carregar" className={s.loading}>
        <LoaderCircle size={26} />
      </div>
    );
  const on = answers.pilgrimage.checkin_form_enabled;
  const link = window.location.origin + checkinFormPath(trip.id);
  const archives = (answers.archives || []).filter((item) => item.count > 0);
  const shown = answers.submissions.filter((item) =>
    normalize(query)
      .split(" ")
      .every((word) =>
        normalize(
          `${item.full_name} ${item.email} ${item.document_number} ${item.nationality}`,
        ).includes(word),
      ),
  );
  const excel = async () => {
    setSaving(true);
    try {
      await adminDownload(
        `/api/admin/pilgrimages/${trip.id}/checkin-data?format=xlsx`,
        "dados-check-in.xlsx",
      );
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Não foi possível exportar.",
      );
    } finally {
      setSaving(false);
    }
  };
  return (
    <section className={s.group}>
      <div className={t.link}>
        <div>
          <h3>Formulário de check-in</h3>
          {on ? (
            <p>{link.replace(/^https?:\/\//, "")}</p>
          ) : (
            <p>
              Está desligado, ninguém consegue responder.{" "}
              <button type="button" onClick={onSite}>
                Ligar na página do site
              </button>
            </p>
          )}
        </div>
        {on && (
          <>
            <button
              type="button"
              className={t.quiet}
              onClick={() =>
                navigator.clipboard.writeText(link).then(
                  () => {
                    setCopied(true);
                    window.setTimeout(() => setCopied(false), 1800);
                  },
                  () => toast.error("Não foi possível copiar"),
                )
              }
            >
              {copied ? <Check size={17} /> : <Copy size={17} />}
              {copied ? "Copiado" : "Copiar"}
            </button>
            <a
              className={t.quiet}
              href={link}
              target="_blank"
              rel="noopener noreferrer"
            >
              <ExternalLink size={17} />
              Abrir
            </a>
          </>
        )}
        <button
          type="button"
          className={t.quiet}
          onClick={() => void excel()}
          disabled={saving || !answers.submissions.length}
        >
          {saving ? (
            <LoaderCircle size={17} className={t.spin} />
          ) : (
            <Download size={17} />
          )}
          Excel
        </button>
      </div>
      {shown.length ? (
        <ul>
          {shown.map((item, i) => (
            <li
              key={item.id}
              style={{ "--i": Math.min(i, 12) } as React.CSSProperties}
            >
              <details className={t.answer}>
                <summary>
                  <span className={s.face} aria-hidden>
                    {initials(item.full_name)}
                  </span>
                  <div className={s.who}>
                    <h4>{properName(item.full_name)}</h4>
                    <p>
                      {item.nationality} · {documentTypeLabel(item.document_type)}{" "}
                      {item.document_number}
                    </p>
                  </div>
                  <ChevronDown size={18} />
                </summary>
                <dl>
                  {[
                    ["Nascimento", day(item.birth_date)],
                    ["Documento emitido a", day(item.document_issued_on)],
                    ["Válido até", day(item.document_expires_on)],
                    [
                      "Morada",
                      `${item.full_address}, ${item.postal_code} ${item.city}`,
                    ],
                    ["Telefone", item.phone],
                    ["Email", item.email],
                    ["Recebido", dayLabel(item.submitted_at)],
                  ].map(([name, value]) => (
                    <div key={name}>
                      <dt>{name}</dt>
                      <dd>{value}</dd>
                    </div>
                  ))}
                </dl>
              </details>
            </li>
          ))}
        </ul>
      ) : (
        <p role="status" className={s.empty}>
          {query ? `Ninguém com «${query}».` : "Ainda ninguém respondeu."}
        </p>
      )}
      {archives.length > 0 && (
        <div className={t.past}>
          <h3>Edições anteriores</h3>
          {archives.map((item) => (
            <Link
              key={item.id}
              href={`/admin/peregrinacoes/checkin-arquivo?arquivo=${encodeURIComponent(item.id)}`}
            >
              {item.title}
              <span>
                {item.count === 1 ? "1 resposta" : `${item.count} respostas`}
              </span>
              <ChevronRight size={18} />
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}
