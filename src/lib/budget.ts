import { parseAmount } from '@/components/GoalForm';
import type { AccountKind, AccountRef, BudgetKind, BudgetTransaction } from '@/lib/api';
import { formatINR } from '@/lib/format';

/** YYYY-MM-DD in local time. */
export const localDate = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const thisMonth = () => localDate().slice(0, 7);

export function shiftMonth(month: string, by: number): string {
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1 + by, 1)).toISOString().slice(0, 7);
}

export const monthLabel = (month: string) =>
  new Date(`${month}-01T00:00:00`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });

/** How far through the month today is (0–1), or null when the month isn't the current one. */
export function monthProgress(month: string, today = new Date()): number | null {
  if (localDate(today).slice(0, 7) !== month) return null;
  const days = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();
  return today.getDate() / days;
}

/** Empty means "no entry"; undefined means the text isn't an amount. */
export function parseEntry(text: string): number | null | undefined {
  if (!text.trim()) return null;
  if (/^\s*₹?\s*0+(\.0+)?\s*$/.test(text)) return 0;
  return parseAmount(text) ?? undefined;
}

export const fmtAmount = (n: number | null) => (n === null ? '' : new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(n));
const money = (n: number) => formatINR(n, { whole: Number.isInteger(n) || Math.abs(n) >= 100 });

/**
 * Where a category or line stands against its plan, in words so colour is never the only cue.
 * Spending past the plan is over budget; income below plan is still to come.
 */
export function standing(kind: BudgetKind, planned: number, actual: number) {
  const pct = planned > 0 ? (actual / planned) * 100 : actual > 0 ? Infinity : 0;
  const d = Math.round((planned - actual) * 100) / 100;
  if (kind === 'income') {
    return d > 0
      ? { pct, over: false, text: `${money(d)} to come` }
      : { pct, over: false, text: d === 0 ? 'All received' : `+${money(-d)} extra` };
  }
  if (d < 0) return { pct, over: true, text: `${money(-d)} over` };
  return { pct, over: false, text: d === 0 ? 'Fully used' : `${money(d)} left` };
}

export const ACCOUNT_KIND_LABEL: Record<AccountKind, string> = {
  bank: 'Bank account',
  credit_card: 'Credit card',
  cash: 'Cash',
  wallet: 'Wallet',
  other: 'Other',
};

export const accountKey = (a: AccountRef) => `${a.kind}:${a.name}`;
export function parseAccountKey(key: string): AccountRef | null {
  const i = key.indexOf(':');
  if (i < 0) return null;
  return { kind: key.slice(0, i) as AccountKind, name: key.slice(i + 1) };
}

/** Transactions grouped by date, newest day first, with each day's money in and out. */
export function groupByDay(txns: BudgetTransaction[], kindOf: (categoryId: number) => BudgetKind | undefined) {
  const days = new Map<string, { date: string; income: number; expense: number; txns: BudgetTransaction[] }>();
  for (const t of txns) {
    if (!days.has(t.date)) days.set(t.date, { date: t.date, income: 0, expense: 0, txns: [] });
    const d = days.get(t.date)!;
    d.txns.push(t);
    if (kindOf(t.categoryId) === 'income') d.income += t.amount;
    else d.expense += t.amount;
  }
  return [...days.values()].sort((a, b) => b.date.localeCompare(a.date));
}
