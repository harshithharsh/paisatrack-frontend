import { ChevronLeft, Landmark, Repeat } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { IconButton } from '@/components/ui/icon-button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import type { AccountRef, BudgetAccount, BudgetCategoryView, BudgetKind } from '@/lib/api';
import { cn } from '@/lib/utils';
import { AccountsPanel } from './AccountsPanel';
import { Donut, withShares } from './Donut';
import { RecurringPanel } from './RecurringPanel';

type Measure = 'spent' | 'planned';
type By = 'category' | 'account' | 'recurring';


/** Categories of one kind by actual or planned amount, largest first, with shares of the total. */
export function categoryShares(categories: BudgetCategoryView[], measure: Measure, kind: BudgetKind = 'expense') {
  return withShares(
    categories
      .filter((c) => c.kind === kind)
      .map((c) => ({ key: String(c.id), name: c.name, value: measure === 'spent' ? c.actual : c.planned })),
  );
}

function Toggle<T extends string>({ value, options, onChange, label, role = 'tab' }: { value: T; options: [T, string][]; onChange: (v: T) => void; label: string; role?: 'tab' | 'radio' }) {
  return (
    <div className="flex overflow-hidden rounded-lg border border-border" role={role === 'tab' ? 'tablist' : 'radiogroup'} aria-label={label}>
      {options.map(([v, text]) => (
        <button
          key={v}
          type="button"
          role={role}
          aria-selected={role === 'tab' ? value === v : undefined}
          aria-checked={role === 'radio' ? value === v : undefined}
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
 * Pie of this month's income or expenses by category, planned or actual. The Accounts button swaps the pie for
 * your accounts; its back button returns to the pie. Income/Expenses starts on the left card's choice.
 */
export function CategoryPie({ categories, accounts = [], kind: startKind = 'expense', month, className, onPickAccount, onPickCategory }: {
  className?: string;
  /** The month shown (YYYY-MM), for recurring payments. */
  month: string;
  /** Click an account or a category to list its transactions. */
  onPickAccount?: (a: AccountRef) => void;
  onPickCategory?: (id: number, name: string) => void;
  categories: BudgetCategoryView[];
  accounts?: BudgetAccount[];
  kind?: BudgetKind;
}) {
  const [kind, setKind] = useState<BudgetKind>(startKind);
  // Switching Income/Expenses on the left switches the pie too.
  useEffect(() => setKind(startKind), [startKind]);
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
        {by !== 'category' ? (
          <button
            type="button"
            onClick={() => setBy('category')}
            className="group/back -mx-1 flex w-fit items-center gap-0.5 rounded-md px-1 text-left hover:text-brand-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
            aria-label={`Back to ${what.toLowerCase()} by category`}
            title={`Back to ${what.toLowerCase()} by category`}
          >
            <ChevronLeft className="size-4 text-muted transition-transform group-hover/back:-translate-x-0.5 group-hover/back:text-brand-ink" aria-hidden />
            <CardTitle>{by === 'account' ? 'Accounts' : 'Recurring payments'}</CardTitle>
          </button>
        ) : (
          <>
            <CardTitle>{what} by category</CardTitle>
            <div className="flex flex-wrap items-center gap-2">
              <Toggle label="Income or expenses" role="radio" value={kind} onChange={setKind} options={[['income', 'Income'], ['expense', 'Expenses']]} />
              <Toggle label="Pie shows" value={measure} onChange={setChosen} options={[['planned', 'Planned'], ['spent', actualWord]]} />
              <span className="ml-auto flex shrink-0 gap-1.5">
                <IconButton variant="outline" className="size-8" label="Recurring payments" icon={<Repeat />} onClick={() => setBy('recurring')} />
                <IconButton variant="outline" className="size-8" label="Accounts" icon={<Landmark />} onClick={() => setBy('account')} />
              </span>
            </div>
          </>
        )}
      </CardHeader>
      <CardContent className="min-h-0 flex-1 overflow-y-auto p-4 pt-0">
        {by === 'recurring' ? (
          <RecurringPanel month={month} />
        ) : by === 'account' ? (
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
