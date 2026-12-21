import { currencyInfo } from './currencyData';
import { activeSlot, convertsDisplay, getDisplay } from './display';

export const UNAVAILABLE = 'Unavailable';

const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 });
const inrWhole = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });

/** An amount in any currency, western grouping: S$1,234.50, €12.00, ¥3,400, AED 99.00. */
export function formatInCurrency(value: number, code: string, opts: { whole?: boolean; signed?: boolean } = {}): string {
  const { symbol, decimals } = currencyInfo(code);
  const places = opts.whole ? 0 : decimals;
  const body = Math.abs(value).toLocaleString('en-US', { minimumFractionDigits: places, maximumFractionDigits: places });
  const sign = value < 0 ? '-' : opts.signed && value > 0 ? '+' : '';
  return `${sign}${symbol}${body}`;
}

/**
 * A ₹ amount as the app shows it: ₹1,23,456.78 (Indian grouping), or converted at today's rate to your default
 * currency (or, on the Budget page, your budget currency) from Settings, e.g. S$1,234.50. null → "Unavailable".
 */
export function formatINR(value: number | null | undefined, opts: { whole?: boolean; signed?: boolean } = {}): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return UNAVAILABLE;
  if (convertsDisplay()) {
    const d = getDisplay(activeSlot());
    return formatInCurrency(value * d.perInr!, d.currency, opts);
  }
  const text = (opts.whole ? inrWhole : inr).format(value);
  return opts.signed && value > 0 ? `+${text}` : text;
}

/** Short form for chart axes: ₹1.2L, ₹3.4Cr; in another currency S$12.3K, S$3.40M. */
export function formatINRCompact(value: number): string {
  if (convertsDisplay()) {
    const d = getDisplay(activeSlot());
    const v = value * d.perInr!;
    const abs = Math.abs(v);
    const sign = v < 0 ? '-' : '';
    const sym = currencyInfo(d.currency).symbol;
    if (abs >= 1e9) return `${sign}${sym}${(abs / 1e9).toFixed(2)}B`;
    if (abs >= 1e6) return `${sign}${sym}${(abs / 1e6).toFixed(2)}M`;
    if (abs >= 1e3) return `${sign}${sym}${(abs / 1e3).toFixed(1)}K`;
    return `${sign}${sym}${abs.toFixed(0)}`;
  }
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
