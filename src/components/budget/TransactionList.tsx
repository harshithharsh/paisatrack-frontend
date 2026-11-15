import { CreditCard, Landmark, Wallet } from 'lucide-react';
import type { AccountKind, BudgetCategoryView, BudgetTransaction } from '@/lib/api';
import { groupByDay } from '@/lib/budget';
import { formatINR } from '@/lib/format';
import { cn } from '@/lib/utils';

const ACCOUNT_ICON: Record<AccountKind, typeof Landmark> = { bank: Landmark, credit_card: CreditCard, cash: Wallet, wallet: Wallet, other: Wallet };

const usd = (n: number | null) => `$${(n ?? 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** Transactions grouped by day, newest first, each day with its money in and out. Click one to edit it. */
export function TransactionList({ transactions, categories, onEdit, showCategory = true, showLine = true }: {
  transactions: BudgetTransaction[];
  categories: BudgetCategoryView[];
  onEdit: (t: BudgetTransaction) => void;
  showCategory?: boolean;
  /** false when the list is already one line's transactions. */
  showLine?: boolean;
}) {
  const catOf = new Map(categories.map((c) => [c.id, c]));
  const lineOf = new Map(categories.flatMap((c) => c.items).map((i) => [i.id, i.name]));
  const days = groupByDay(transactions, (id) => catOf.get(id)?.kind);

  return (
    <ol className="divide-y divide-border">
      {days.map((d) => {
        const date = new Date(`${d.date}T00:00:00`);
        return (
          <li key={d.date}>
            <div className="flex items-center gap-3 bg-background px-4 py-2">
              <span className="text-xl font-semibold tabular">{date.getDate()}</span>
              <span className="text-xs text-muted">
                {date.toLocaleDateString('en-IN', { weekday: 'short' })}
                <br />
                {date.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })}
              </span>
              <span className="ml-auto flex gap-4 text-sm tabular">
                {d.income > 0 && <span className="text-gain-ink">+{formatINR(d.income)}</span>}
                {d.expense > 0 && <span>−{formatINR(d.expense)}</span>}
              </span>
            </div>
            <ul className="divide-y divide-border">
              {d.txns.map((t) => {
                const cat = catOf.get(t.categoryId);
                const income = cat?.kind === 'income';
                const Icon = t.account ? ACCOUNT_ICON[t.account.kind] : null;
                const line = t.itemId ? lineOf.get(t.itemId) : null;
                return (
                  <li key={t.id}>
                    <button
                      type="button"
                      onClick={() => onEdit(t)}
                      className="grid w-full grid-cols-[minmax(0,9rem)_1fr_auto] items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-background focus-visible:bg-background focus-visible:outline-none"
                      aria-label={`Edit ${t.description ?? line ?? cat?.name ?? 'transaction'}, ${formatINR(t.amount)}`}
                    >
                      <span className="min-w-0 text-xs text-muted">
                        {showCategory && <span className="block truncate">{cat?.name ?? 'Removed category'}</span>}
                        {showLine && line && t.description && <span className="block truncate">{line}</span>}
                      </span>
                      <span className="min-w-0">
                        <span className={cn('block truncate text-sm', !t.description && 'text-muted')}>{t.description ?? line ?? cat?.name}</span>
                        {t.account && Icon && (
                          <span className="flex items-center gap-1 text-xs text-muted">
                            <Icon className="size-3 shrink-0" aria-hidden /> <span className="truncate">{t.account.name}</span>
                          </span>
                        )}
                      </span>
                      <span className="text-right">
                        <span className={cn('block text-sm font-medium tabular whitespace-nowrap', income && 'text-gain-ink')}>
                          {income ? '+' : '−'}{t.currency === 'USD' ? usd(t.foreignAmount) : formatINR(t.amount)}
                        </span>
                        {t.currency === 'USD' && (
                          <span className="block text-xs text-muted tabular whitespace-nowrap" title={`at ₹${t.fxRate} per $`}>{formatINR(t.amount)}</span>
                        )}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </li>
        );
      })}
    </ol>
  );
}
