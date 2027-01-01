/**
 * Fixed deposit figures, worked out the same way as the API (backend/src/domain/deposit.ts): simple interest for terms
 * under six months, compounded every quarter for longer ones, as Indian banks usually pay. Estimates only.
 */
const DAY_MS = 86_400_000;
const round2 = (n: number) => Math.round(n * 100) / 100;

/** Asset types that are deposits: their form asks for start, maturity and interest rate. */
export const isDepositType = (assetType: string) => /\b(fixed|recurring|term)\s+deposits?\b|^(fds?|rds?)$|\bdeposits?\b/i.test(assetType.trim());

export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY_MS);
}

/** Today in the browser's time zone, as YYYY-MM-DD. */
export function today(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export function depositValue(principal: number, rate: number, days: number): number {
  if (days <= 0) return round2(principal);
  return round2(days < 182 ? principal * (1 + (rate * days) / 36_500) : principal * (1 + rate / 400) ** ((4 * days) / 365));
}

/** A length of time in days as "1 yr 6 mo", "8 mo" or "45 days". */
export function formatTerm(days: number): string {
  const d = Math.abs(days);
  if (d < 60) return `${d} day${d === 1 ? '' : 's'}`;
  const months = Math.round(d / 30.44);
  const y = Math.floor(months / 12);
  const m = months % 12;
  return [y && `${y} yr`, m && `${m} mo`].filter(Boolean).join(' ') || '1 mo';
}

/** "Matures in 1 yr 2 mo", "Matures today" or "Matured 3 mo ago". */
export function maturityPhrase(daysToMaturity: number): string {
  if (daysToMaturity === 0) return 'Matures today';
  return daysToMaturity > 0 ? `Matures in ${formatTerm(daysToMaturity)}` : `Matured ${formatTerm(daysToMaturity)} ago`;
}
