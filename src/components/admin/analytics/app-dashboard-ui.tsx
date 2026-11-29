import type { ReactNode } from 'react';
import { fmt, fmtPct } from './primitives';
import styles from './app-analytics.module.css';

export function Panel({ title, detail, action, children }: {
  title: string;
  detail?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className={styles.panel}>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className={styles.sectionTitle}>{title}</h2>
          {detail && <p className={styles.caption + ' mt-1'}>{detail}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

export function Stat({ label, value, caption }: { label: string; value: ReactNode; caption: ReactNode }) {
  return (
    <div className={styles.stat}>
      <div className="text-xs font-semibold text-[#56625a]">{label}</div>
      <div className={styles.statNumber + ' my-2 tabular-nums'}>{value}</div>
      <div className={styles.caption}>{caption}</div>
    </div>
  );
}

export function DataTable({ headers, children, label }: {
  headers: string[];
  children: ReactNode;
  label: string;
}) {
  return (
    <div className="overflow-x-auto">
      <table className={styles.table} aria-label={label}>
        <thead><tr>{headers.map((header) => <th scope="col" key={header}>{header}</th>)}</tr></thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

export function Empty({ children = 'Sem dados neste período.' }: { children?: ReactNode }) {
  return <p className="rounded-xl bg-[#f3f6f4] px-4 py-5 text-sm text-[#56625a]">{children}</p>;
}

export function RankedBars({ rows, label, percentage = false }: {
  rows: { label: string; value: number; detail?: string }[];
  label: string;
  percentage?: boolean;
}) {
  const max = percentage ? 100 : Math.max(1, ...rows.map((row) => row.value));
  if (!rows.length) return <Empty />;
  return (
    <ul className="space-y-3.5" aria-label={label}>
      {rows.map((row) => (
        <li key={row.label}>
          <div className="mb-1.5 flex items-baseline justify-between gap-2 text-xs">
            <span className="font-semibold">{row.label}</span>
            <span className="text-right tabular-nums text-[#56625a]">
              {row.detail && <span className="mr-2">{row.detail}</span>}
              <strong className="text-[#17221c]">{percentage ? fmtPct(row.value) : fmt(row.value)}</strong>
            </span>
          </div>
          <div aria-hidden="true" className="h-[6px] overflow-hidden rounded-full bg-[#e8efe9]">
            <div className="h-full rounded-full bg-[#378168]" style={{ width: Math.min(100, row.value * 100 / max) + '%' }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
