import type { Holding } from './api';

export type SortKey = 'assetName' | 'assetType' | 'quantity' | 'investedAmount' | 'currentValue' | 'profitLoss' | 'returnPct';
export type SortDir = 'asc' | 'desc';

export interface HoldingsQuery {
  search: string;
  assetType: string; // 'all' or a type
  sortKey: SortKey;
  sortDir: SortDir;
}

/** Filter + sort. Missing values always sort last, whatever the direction. */
export function queryHoldings(holdings: Holding[], q: HoldingsQuery): Holding[] {
  const term = q.search.trim().toLowerCase();
  const filtered = holdings.filter(
    (h) =>
      (q.assetType === 'all' || h.assetType === q.assetType) &&
      (!term ||
        h.assetName.toLowerCase().includes(term) ||
        (h.symbol ?? '').toLowerCase().includes(term) ||
        (h.broker ?? '').toLowerCase().includes(term)),
  );
  const dir = q.sortDir === 'asc' ? 1 : -1;
  return [...filtered].sort((a, b) => {
    const av = a[q.sortKey];
    const bv = b[q.sortKey];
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
