import { useMemo, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import type { AccountRef, BudgetAccount, BudgetCategoryView, BudgetKind } from '@/lib/api';
import { cn } from '@/lib/utils';
import { AccountsPanel } from './AccountsPanel';
import { Donut, withShares } from './Donut';

type Measure = 'spent' | 'planned';
type By = 'category' | 'account';


/** Categories of one kind by actual or planned amount, largest first, with shares of the total. */
export function categoryShares(categories: BudgetCategoryView[], measure: Measure, kind: BudgetKind = 'expense') {
  return withShares(
    categories
      .filter((c) => c.kind === kind)
      .map((c) => ({ key: String(c.id), name: c.name, value: measure === 'spent' ? c.actual : c.planned })),
  );
}

function Toggle<T extends string>({ value, options, onChange, label }: { value: T; options: [T, string][]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="flex overflow-hidden rounded-lg border border-border" role="tablist" aria-label={label}>
      {options.map(([v, text]) => (
        <button
          key={v}
          type="button"
          role="tab"
          aria-selected={value === v}
          onClick={() => onChange(v)}
          className={cn('h-8 px-3 text-xs transition-colors', value === v ? 'bg-navy font-medium text-white' : 'text-muted hover:bg-background')}
        >
          {text}
        </button>
      ))}
    </div>
  );
}

/**
 * Pie of this month's expenses (or income): by category, actual or planned; or by the bank account or
 * credit card the money moved through.
 */
export function CategoryPie({ categories, accounts = [], kind = 'expense', className, onPickAccount, onPickCategory }: {
  className?: string;
  /** Click an account or a category to list its transactions. */
  onPickAccount?: (a: AccountRef) => void;
  onPickCategory?: (id: number, name: string) => void;
  categories: BudgetCategoryView[];
  accounts?: BudgetAccount[];
  kind?: BudgetKind;
}) {
  const income = kind === 'income';
  const spentRows = useMemo(() => categoryShares(categories, 'spent', kind), [categories, kind]);
  const plannedRows = useMemo(() => categoryShares(categories, 'planned', kind), [categories, kind]);
  const categoryViews = useMemo(() => [spentRows, plannedRows], [spentRows, plannedRows]);
  const [chosen, setChosen] = useState<Measure | null>(null);
  const [by, setBy] = useState<By>('category');

  // Until something is spent, the plan's split is the only category pie there is.
  const measure: Measure = chosen ?? (spentRows.length ? 'spent' : 'planned');
  const actualWord = income ? 'Received' : 'Spent';
  const rows = measure === 'spent' ? spentRows : plannedRows;
  const what = income ? 'Income' : 'Expenses';


  return (
    <Card className={cn('flex flex-col', className)}>
      <CardHeader className="shrink-0 space-y-2 p-4 pb-2">
        <div>
          <CardTitle>{by === 'account' ? 'Accounts' : `${what} by category`}</CardTitle>
        </div>
        <div className="flex flex-wrap gap-2">
          <Toggle label="Group by" value={by} onChange={setBy} options={[['category', 'Category'], ['account', 'Account']]} />
          {by === 'category' && (
            <Toggle label="Pie shows" value={measure} onChange={setChosen} options={[['planned', 'Planned'], ['spent', actualWord]]} />
          )}
        </div>
      </CardHeader>
      <CardContent className="min-h-0 flex-1 overflow-y-auto p-4 pt-0">
        {by === 'account' ? (
          <AccountsPanel accounts={accounts} onPick={onPickAccount} />
        ) : rows.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border px-4 py-10 text-center text-sm text-muted">
            {income ? 'No income recorded yet this month.' : 'Nothing spent yet this month.'} Add a transaction to see it here.
          </p>
        ) : (
          <Donut
            rows={rows}
            views={categoryViews}
            label={`${what} by category, ${measure}`}
            centerLabel={measure === 'planned' ? 'Planned' : actualWord}
            onPick={onPickCategory && ((r) => onPickCategory(Number(r.key), r.name))}
          />
        )}
      </CardContent>
    </Card>
  );
}
