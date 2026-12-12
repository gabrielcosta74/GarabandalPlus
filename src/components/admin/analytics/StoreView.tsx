import { useState } from "react";
import { Download, UploadCloud, Store, Smartphone, Info } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { getBrowserAccessToken } from "../../../lib/supabase-browser";
import {
  csvHeader,
  parseStoreDays,
  storeTotals,
  type StoreData,
  type StoreDay,
} from "../../../lib/app-store-metrics";
import { DataTable, Empty, Panel } from "./app-dashboard-ui";
import { fmt, shortDay } from "./primitives";
import styles from "./app-analytics.module.css";

function ImportStore({ refresh }: { refresh: () => Promise<unknown> }) {
  const [csv, setCsv] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  let rows: StoreDay[] = [],
    error = "";
  if (csv.trim())
    try {
      rows = parseStoreDays(csv);
    } catch (e) {
      error = e instanceof Error ? e.message : "Ficheiro inválido.";
    }
  const load = async () => {
    if (!rows.length || busy) return;
    setBusy(true);
    setStatus("");
    try {
      const token = await getBrowserAccessToken();
      const res = await fetch("/api/admin/app-usage", {
        method: "POST",
        headers: {
          Authorization: "Bearer " + token,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ report: "stores", csv }),
      });
      if (!res.ok) throw Error();
      const { saved } = await res.json();
      setCsv("");
      setStatus(fmt(saved) + " linhas guardadas.");
      await refresh();
    } catch {
      setStatus("Falha ao importar. Verifique a sessão e tente novamente.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div>
      <button
        className={styles.primary}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <UploadCloud size={16} /> Importar dados
      </button>
      {open && (
        <div className={styles.importBox}>
          <h3 className="font-semibold">Importar totais diários</h3>
          <p>
            Use uma linha por dia e plataforma. Para iOS, indique os primeiros
            descarregamentos. Para Android, indique os novos utilizadores.
            Exclua reinstalações e o dia de hoje. Não inclua dados pessoais.
          </p>
          <a
            download="modelo-lojas.csv"
            className={styles.action}
            href={
              "data:text/csv;charset=utf-8," +
              encodeURIComponent(csvHeader + "\n")
            }
          >
            <Download size={15} /> Descarregar modelo CSV
          </a>
          <input
            aria-label="Ficheiro CSV"
            type="file"
            accept=".csv,text/csv"
            disabled={busy}
            onChange={async (e) => {
              const f = e.currentTarget.files?.[0];
              e.currentTarget.value = "";
              if (!f) return;
              setStatus("");
              setCsv("");
              if (f.size > 50000) {
                setStatus("O ficheiro excede 50 KB.");
                return;
              }
              try {
                setCsv(await f.text());
              } catch {
                setStatus("Não foi possível ler o ficheiro.");
              }
            }}
          />
          <textarea
            aria-label="Dados diários"
            disabled={busy}
            placeholder={
              csvHeader + "\nAAAA-MM-DD,ios,12\nAAAA-MM-DD,android,24"
            }
            rows={4}
            maxLength={50000}
            value={csv}
            onChange={(e) => {
              setStatus("");
              setCsv(e.target.value);
            }}
          />
          {error && <p role="alert">{error}</p>}
          {rows.length > 0 && (
            <>
              <p>
                <strong>{fmt(rows.length)} linhas</strong> · iOS{" "}
                {fmt(storeTotals(rows, "ios").total)} · Android{" "}
                {fmt(storeTotals(rows, "android").total)}. A importação
                substitui valores existentes para as mesmas datas e plataformas.
              </p>
              <button className={styles.primary} disabled={busy} onClick={load}>
                {busy ? "A guardar…" : "Confirmar importação"}
              </button>
            </>
          )}
          <span role="status">{status}</span>
        </div>
      )}
    </div>
  );
}

export function StoreView({
  report,
  days,
  refresh,
}: {
  report: StoreData;
  days: number;
  refresh: () => Promise<unknown>;
}) {
  const dates = new Map<
    string,
    { day: string; ios?: number; android?: number }
  >();
  for (const row of report.rows)
    dates.set(row.day, {
      ...dates.get(row.day),
      day: row.day,
      [row.platform]: row.acquisitions,
    });
  const points = [...dates.values()];
  return (
    <div className="space-y-4">
      <Panel
        title="Descarregamentos nas lojas"
        detail={
          shortDay(report.start) +
          " a " +
          shortDay(report.end) +
          " · Totais importados por data da loja, sem o dia de hoje."
        }
      >
        <div className="grid gap-3 md:grid-cols-2">
          {(["ios", "android"] as const).map((platform) => {
            const { count, total } = storeTotals(report.rows, platform);
            const apple = platform === "ios";
            return (
              <div key={platform} className={styles.store}>
                <h3>
                  {apple ? <Store size={18} /> : <Smartphone size={18} />}
                  {apple ? "App Store" : "Google Play"}
                </h3>
                <strong>{fmt(total)}</strong>
                <p>
                  {apple ? "Primeiros descarregamentos" : "Novos utilizadores"}
                </p>
                <div className={styles.meter}>
                  <i style={{ width: (100 * count) / days + "%" }} />
                </div>
                <span className={styles.caption}>
                  {count === 0
                    ? "Sem dados importados"
                    : fmt(count) +
                      " de " +
                      days +
                      " dias · " +
                      (count === days ? "período completo" : "total parcial")}
                </span>
              </div>
            );
          })}
        </div>
        <div className={styles.note}>
          <Info size={16} /> Cada loja usa a sua unidade de aquisição. Uma
          primeira atividade na app pode vir de uma instalação antiga. Os dias
          sem informação ficam em branco.
        </div>
        <ImportStore refresh={refresh} />
      </Panel>
      {points.length ? (
        <Panel
          title="Aquisições por data"
          detail="App Store a azul e Google Play a verde. Só aparecem datas com dados importados."
        >
          <div className={styles.chart}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={points}>
                <CartesianGrid vertical={false} stroke="#e9edf4" />
                <XAxis
                  dataKey="day"
                  tickFormatter={shortDay}
                  tickLine={false}
                  axisLine={false}
                  minTickGap={25}
                />
                <YAxis width={40} allowDecimals={false} />
                <Tooltip />
                <Bar
                  name="App Store"
                  dataKey="ios"
                  fill="#4355dc"
                  maxBarSize={24}
                  radius={[4, 4, 0, 0]}
                />
                <Bar
                  name="Google Play"
                  dataKey="android"
                  fill="#109475"
                  maxBarSize={24}
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <details>
            <summary className={styles.action}>
              Consultar totais diários
            </summary>
            <DataTable
              label="Dados importados por dia"
              headers={["Dia", "App Store", "Google Play"]}
            >
              {[...points].reverse().map((p) => (
                <tr key={p.day}>
                  <td>{p.day}</td>
                  <td>{fmt(p.ios)}</td>
                  <td>{fmt(p.android)}</td>
                </tr>
              ))}
            </DataTable>
          </details>
        </Panel>
      ) : (
        <Empty>
          Importe as contagens diárias do App Store Connect e da Play Console
          para ver a evolução das aquisições.
        </Empty>
      )}
    </div>
  );
}
