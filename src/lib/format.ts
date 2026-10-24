export const UNAVAILABLE = 'Unavailable';

const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 });
const inrWhole = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });

/** ₹1,23,456.78 (Indian digit grouping). null → "Unavailable". */
export function formatINR(value: number | null | undefined, opts: { whole?: boolean; signed?: boolean } = {}): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return UNAVAILABLE;
  const text = (opts.whole ? inrWhole : inr).format(value);
  return opts.signed && value > 0 ? `+${text}` : text;
}

/** Short form for chart axes: ₹1.2L, ₹3.4Cr. */
export function formatINRCompact(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 1e7) return `${sign}₹${(abs / 1e7).toFixed(2)}Cr`;
  if (abs >= 1e5) return `${sign}₹${(abs / 1e5).toFixed(2)}L`;
  if (abs >= 1e3) return `${sign}₹${(abs / 1e3).toFixed(1)}K`;
  return `${sign}₹${abs.toFixed(0)}`;
}

export function formatPct(value: number | null | undefined, opts: { signed?: boolean } = {}): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return UNAVAILABLE;
  const text = `${value.toFixed(2)}%`;
  return opts.signed && value > 0 ? `+${text}` : text;
}

/** Share of a whole: never shows a non-zero share as "0.00%". */
export function formatShare(pct: number | null | undefined): string {
  if (pct === null || pct === undefined || !Number.isFinite(pct)) return UNAVAILABLE;
  if (pct === 0) return '0%';
  if (pct < 0.01) return '<0.01%';
  return `${pct.toFixed(2)}%`;
}

export function formatQuantity(value: number | null | undefined): string {
  if (value === null || value === undefined) return UNAVAILABLE;
  return new Intl.NumberFormat('en-IN', { maximumFractionDigits: 4 }).format(value);
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return 'Never';
  return new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso));
}

export function formatDate(isoDate: string | null | undefined): string {
  if (!isoDate) return UNAVAILABLE;
  return new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium' }).format(new Date(`${isoDate}T00:00:00`));
}

export type Trend = 'gain' | 'loss' | 'flat' | 'none';
export function trendOf(value: number | null | undefined): Trend {
  if (value === null || value === undefined) return 'none';
  return value > 0 ? 'gain' : value < 0 ? 'loss' : 'flat';
}
