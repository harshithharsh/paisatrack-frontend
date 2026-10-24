/**
 * What-if projection of portfolio value. Not a forecast: it assumes one constant annual return,
 * compounded monthly, plus an optional fixed monthly investment made at the end of each month.
 */
export interface ProjectionInput {
  /** Value today (₹). */
  start: number;
  /** Expected annual return as a percentage, e.g. 8 for 8%. */
  annualRatePct: number;
  /** Amount added every month (₹). */
  monthly: number;
  years: number;
}

export interface ProjectionPoint {
  year: number;
  /** Projected value at the end of this year. */
  value: number;
  /** Start value plus everything added so far. */
  contributed: number;
}

/** Monthly rate equivalent to the annual rate: (1 + r)^(1/12) − 1, so 12 months compound to exactly r. */
export const monthlyRate = (annualRatePct: number) => Math.pow(1 + annualRatePct / 100, 1 / 12) - 1;

export function valueAfterMonths(start: number, annualRatePct: number, monthly: number, months: number): number {
  const i = monthlyRate(annualRatePct);
  const growth = Math.pow(1 + i, months);
  const fromStart = start * growth;
  const fromMonthly = i === 0 ? monthly * months : monthly * ((growth - 1) / i);
  return fromStart + fromMonthly;
}

/** One point per year from 0 to `years`. */
export function project({ start, annualRatePct, monthly, years }: ProjectionInput): ProjectionPoint[] {
  return Array.from({ length: years + 1 }, (_, year) => ({
    year,
    value: valueAfterMonths(start, annualRatePct, monthly, year * 12),
    contributed: start + monthly * year * 12,
  }));
}
