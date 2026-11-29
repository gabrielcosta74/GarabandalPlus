export const fmt = (value: number | null | undefined, digits = 0) => (
  value === null || value === undefined || !Number.isFinite(value)
    ? '—'
    : value.toLocaleString('pt-PT', { maximumFractionDigits: digits, minimumFractionDigits: digits })
);
export const fmtPct = (value: number | null | undefined) => (value === null || value === undefined ? '—' : `${fmt(value)}%`);
export const shortDay = (value: string) => new Date(`${value}T12:00:00`).toLocaleDateString('pt-PT', { day: 'numeric', month: 'short' });
