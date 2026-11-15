import type { FinancialTotals, Holding, Summary } from './api';
import { PHYSICAL_ASSET_TYPES } from '@/components/AllocationDonut';

export type SortKey =
  | 'assetName' | 'assetType' | 'quantity' | 'investedAmount' | 'currentValue' | 'profitLoss' | 'returnPct' | 'dayChange';
export type SortDir = 'asc' | 'desc';
export type Performance = 'all' | 'gainers' | 'losers' | 'no_cost';

export interface HoldingsQuery {
  search: string;
  assetType: string; // 'all' or a type
  /** 'all' or a broker name (see accountOf). */
  account?: string;
  performance?: Performance;
  sortKey: SortKey;
  sortDir: SortDir;
}

/** The account a holding sits in: its broker, or "Manual" for hand-entered ones. */
export const accountOf = (h: Holding) => h.broker ?? 'Not specified';

function matchesPerformance(h: Holding, p: Performance): boolean {
  if (p === 'gainers') return h.profitLoss !== null && h.profitLoss > 0;
  if (p === 'losers') return h.profitLoss !== null && h.profitLoss < 0;
  if (p === 'no_cost') return h.investedAmount === null;
  return true;
}

const FILLER = new Set(['ltd', 'limited', 'the', 'of', 'and', '&', 'co', 'pvt', 'private', 'inc', 'plc']);

/**
 * Initials of a name, so tickers people know find holdings INDmoney lists by full name:
 * "Indian Railway Finance Corporation Ltd" → "irfc", "State Bank of India" → "sbi".
 */
export function initialism(name: string): string {
  return name
    .toLowerCase()
    .split(/[^a-z0-9&]+/)
    .filter((w) => w && !FILLER.has(w))
    .map((w) => w[0])
    .join('');
}

/** Filter + sort. Missing values always sort last, whatever the direction. */
export function queryHoldings(holdings: Holding[], q: HoldingsQuery): Holding[] {
  const term = q.search.trim().toLowerCase();
  const filtered = holdings.filter(
    (h) =>
      (q.assetType === 'all' || h.assetType === q.assetType) &&
      (!q.account || q.account === 'all' || accountOf(h) === q.account) &&
      matchesPerformance(h, q.performance ?? 'all') &&
      (!term ||
        h.assetName.toLowerCase().includes(term) ||
        (h.symbol ?? '').toLowerCase().includes(term) ||
        (h.broker ?? '').toLowerCase().includes(term) ||
        (term.length >= 2 && !term.includes(' ') && initialism(h.assetName).startsWith(term))),
  );
  const dir = q.sortDir === 'asc' ? 1 : -1;
  return [...filtered].sort((a, b) => {
    const av = a[q.sortKey] ?? null;
    const bv = b[q.sortKey] ?? null;
    if (av === null && bv === null) return 0;
    if (av === null) return 1;
    if (bv === null) return -1;
    if (typeof av === 'string' && typeof bv === 'string') return av.localeCompare(bv) * dir;
    return ((av as number) - (bv as number)) * dir;
  });
}

export function assetTypesOf(holdings: Holding[]): string[] {
  return [...new Set(holdings.map((h) => h.assetType))].sort();
}

export function accountsOf(holdings: Holding[]): string[] {
  return [...new Set(holdings.map(accountOf))].sort();
}

/** Per-unit prices, derived exactly from the reported totals; null when units are unknown or zero. */
export function avgPrice(h: Holding): number | null {
  return h.quantity && h.investedAmount !== null ? h.investedAmount / h.quantity : null;
}
export function currentPrice(h: Holding): number | null {
  return h.quantity && h.currentValue !== null ? h.currentValue / h.quantity : null;
}

/** Day change as a % of yesterday's value. */
export function dayChangePct(h: Holding): number | null {
  if (h.dayChange == null || h.currentValue === null) return null;
  const yesterday = h.currentValue - h.dayChange;
  return yesterday > 0 ? (h.dayChange / yesterday) * 100 : null;
}

export function paginate<T>(rows: T[], page: number, size: number) {
  const pages = Math.max(1, Math.ceil(rows.length / size));
  const current = Math.min(Math.max(1, page), pages);
  const start = (current - 1) * size;
  return {
    rows: rows.slice(start, start + size),
    page: current,
    pages,
    from: rows.length ? start + 1 : 0,
    to: Math.min(start + size, rows.length),
    total: rows.length,
  };
}

/** Page numbers to show, with null for a gap: 1 … 4 5 6 … 12. */
export function pageList(page: number, pages: number): (number | null)[] {
  if (pages <= 7) return Array.from({ length: pages }, (_, i) => i + 1);
  const set = new Set([1, pages, page - 1, page, page + 1].filter((p) => p >= 1 && p <= pages));
  const sorted = [...set].sort((a, b) => a - b);
  const out: (number | null)[] = [];
  sorted.forEach((p, i) => {
    if (i && p - sorted[i - 1] > 1) out.push(null);
    out.push(p);
  });
  return out;
}

export interface TypeSummary {
  assetType: string;
  count: number;
  currentValue: number | null;
  investedCovered: number | null;
  profitLoss: number | null;
  returnPct: number | null;
}

/** Per-asset-type totals using the same rule as the backend: P&L only over holdings with both values. */
export function summarizeByType(holdings: Holding[]): TypeSummary[] {
  const groups = new Map<string, Holding[]>();
  for (const h of holdings.filter((x) => x.currency === 'INR')) {
    groups.set(h.assetType, [...(groups.get(h.assetType) ?? []), h]);
  }
  return [...groups.entries()]
    .map(([assetType, hs]) => {
      const valued = hs.filter((h) => h.currentValue !== null);
      const covered = valued.filter((h) => h.investedAmount !== null);
      const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
      const currentValue = valued.length ? sum(valued.map((h) => h.currentValue!)) : null;
      const investedCovered = covered.length ? sum(covered.map((h) => h.investedAmount!)) : null;
      const coveredCurrent = covered.length ? sum(covered.map((h) => h.currentValue!)) : null;
      const profitLoss = investedCovered !== null && coveredCurrent !== null ? coveredCurrent - investedCovered : null;
      const returnPct = profitLoss !== null && investedCovered ? (profitLoss / investedCovered) * 100 : null;
      return { assetType, count: hs.length, currentValue, investedCovered, profitLoss, returnPct };
    })
    .sort((a, b) => (b.currentValue ?? -1) - (a.currentValue ?? -1));
}


const r2 = (n: number) => Math.round(n * 100) / 100;
const pctOf = (part: number | null, whole: number | null) => (part === null || !whole ? null : r2((part / whole) * 100));

function totalsOf(rows: Holding[]): FinancialTotals {
  const valued = rows.filter((h) => h.currency === 'INR' && h.currentValue !== null);
  const covered = valued.filter((h) => h.investedAmount !== null);
  const sum = (xs: number[]) => r2(xs.reduce((a, b) => a + b, 0));
  const totalCurrentValue = valued.length ? sum(valued.map((h) => h.currentValue!)) : null;
  const totalInvested = covered.length ? sum(covered.map((h) => h.investedAmount!)) : null;
  const totalProfitLoss = covered.length ? r2(sum(covered.map((h) => h.currentValue!)) - totalInvested!) : null;
  return { totalCurrentValue, totalInvested, totalProfitLoss, returnPct: pctOf(totalProfitLoss, totalInvested), withCurrentValue: valued.length, withCostBasis: covered.length };
}

/**
 * The Holdings tiles for whatever is in view: the same sums the server makes for the whole portfolio
 * (rupee holdings only; invested and gain only over holdings that report a cost).
 */
export function summarizeHoldings(rows: Holding[]): Summary {
  const t = totalsOf(rows);
  const valued = rows.filter((h) => h.currency === 'INR' && h.currentValue !== null);
  const withDay = valued.filter((h) => h.dayChange !== null && h.dayChange !== undefined);
  const dayChange = withDay.length ? r2(withDay.reduce((a, h) => a + h.dayChange!, 0)) : null;
  const yesterday = withDay.length ? withDay.reduce((a, h) => a + h.currentValue! - h.dayChange!, 0) : null;
  const financialRows = rows.filter((h) => !PHYSICAL_ASSET_TYPES.has(h.assetType));
  return {
    currency: 'INR',
    holdingsCount: rows.length,
    totalCurrentValue: t.totalCurrentValue,
    totalInvested: t.totalInvested,
    totalProfitLoss: t.totalProfitLoss,
    returnPct: t.returnPct,
    coverage: { withCurrentValue: t.withCurrentValue, withCostBasis: t.withCostBasis, excludedOtherCurrency: rows.length - rows.filter((h) => h.currency === 'INR').length },
    // Only worth a separate line when some of the holdings in view are physical assets.
    financial: financialRows.length && financialRows.length < rows.length ? totalsOf(financialRows) : null,
    dayChange,
    dayChangePct: pctOf(dayChange, yesterday),
    dayChangeCoverage: withDay.length,
    netWorth: null,
    liabilities: null,
  };
}
