import { Check, ChevronLeft, ChevronRight, Undo2, LayoutGrid, Pencil, Plus, X } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { AddCategory, CategoryRow } from '@/components/budget/CategoryBudget';
import { CategoryPie } from '@/components/budget/CategoryPie';
import { TransactionForm } from '@/components/budget/TransactionForm';
import { TransactionList } from '@/components/budget/TransactionList';
import { TransferForm } from '@/components/budget/TransferForm';
import { Money } from '@/components/Money';
import { LoadError, Unavailable } from '@/components/states';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { IconButton } from '@/components/ui/icon-button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useBudget } from '@/hooks/usePortfolio';
import type { AccountRef, BudgetKind, BudgetResponse, BudgetTransaction, BudgetTransfer } from '@/lib/api';
import { formatINR } from '@/lib/format';
import { monthLabel, monthProgress, shiftMonth, standing, thisMonth } from '@/lib/budget';
import { cn } from '@/lib/utils';

function Stat({ label, children, hint, tone, onClick }: { label: string; children: ReactNode; hint?: ReactNode; tone?: 'loss'; onClick?: () => void }) {
  const box = 'flex h-9 min-w-0 items-baseline gap-2 whitespace-nowrap rounded-lg border border-border bg-surface px-3 pt-2';
  const body = (
    <>
      <span className="text-xs text-muted">{label}</span>
      <span className={cn('text-sm font-semibold tabular', tone === 'loss' && 'text-loss-ink')}>{children}</span>
      {hint && <span className="text-xs text-muted">{hint}</span>}
    </>
  );
  // One line in a small box: label, amount, then the plan. With onClick it lists those transactions.
  return onClick ? (
    <button type="button" onClick={onClick} title={`Show all ${label.toLowerCase()}`} aria-label={`Show all ${label.toLowerCase()}`}
      className={cn(box, 'text-left transition-colors hover:border-brand/50 hover:bg-brand-soft/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40')}>
      {body}
    </button>
  ) : (
    <div className={box}>{body}</div>
  );
}

/** This month's totals, inline in the page header. */
function Summary({ b, className, onPick }: { b: BudgetResponse; className?: string; onPick?: (kind: BudgetKind) => void }) {
  const t = b.totals;
  const remaining = t.plannedExpense - t.actualExpense;
  return (
    <div className={cn('flex flex-wrap items-center gap-2', className)}>
      <Stat label="Income" hint={<>of <Money value={t.plannedIncome} whole /></>} onClick={onPick && (() => onPick('income'))}>
        <Money value={t.actualIncome} whole />
      </Stat>
      <Stat label="Expenses" hint={<>of <Money value={t.plannedExpense} whole /></>} onClick={onPick && (() => onPick('expense'))}>
        <Money value={t.actualExpense} whole />
      </Stat>
      <Stat
        label="Remaining"
        tone={remaining < 0 ? 'loss' : undefined}
        hint={remaining < 0 ? 'over budget' : <><Money value={t.unallocated} whole /> unallocated</>}
      >
        <Money value={remaining} whole />
      </Stat>
    </div>
  );
}

/** All expenses (or income) against plan on one slim line: bar with a Today tick, %, and what's left. */
function OverallBar({ kind, planned, actual, today }: { kind: BudgetKind; planned: number; actual: number; today: number | null }) {
  const st = standing(kind, planned, actual);
  const width = Math.min(100, Number.isFinite(st.pct) ? st.pct : 100);
  const pctText = Number.isFinite(st.pct) ? `${Math.round(st.pct)}%` : '—';
  const label = kind === 'expense' ? 'All expenses' : 'All income';
  return (
    <div className="mx-4 mb-2 flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1.5 rounded-lg bg-background px-3 py-2 text-xs">
      <span className="shrink-0 text-sm font-medium">{label}</span>
      <div
        className="relative order-last h-2 min-w-16 flex-1 basis-full overflow-hidden rounded-full bg-border/60 sm:order-none sm:basis-0"
        role="progressbar"
        aria-label={kind === 'expense' ? 'All expenses against budget' : 'All income against plan'}
        aria-valuenow={Number.isFinite(st.pct) ? Math.round(st.pct) : undefined}
        aria-valuetext={`${pctText} used, ${st.text}`}
      >
        <div className={cn('h-full rounded-full', st.over ? 'bg-loss' : kind === 'income' ? 'bg-gain' : 'bg-brand')} style={{ width: `${width}%` }} />
        {today !== null && <div className="absolute inset-y-0 w-0.5 bg-navy/60" style={{ left: `${today * 100}%` }} title="Today" aria-hidden />}
      </div>
      <span className="ml-auto shrink-0 font-semibold tabular sm:ml-0">{pctText}</span>
      <span className={cn('shrink-0 tabular', st.over ? 'font-medium text-loss-ink' : 'text-muted')}>{st.text}</span>
    </div>
  );
}

type FormState =
  | { mode: 'add'; categoryId?: number; kind?: BudgetKind }
  | { mode: 'edit'; txn: BudgetTransaction }
  | { mode: 'transfer'; transfer?: BudgetTransfer }
  | null;

/** Opens on Income; `initialKind` lets tests start elsewhere. */
/** What the Transactions list is narrowed to: one account, or one category. */
type TxnFilter = { by: 'account'; account: AccountRef } | { by: 'category'; id: number; name: string } | { by: 'kind'; kind: BudgetKind } | null;

const sameAccount = (a: AccountRef | null, b: AccountRef) => !!a && a.kind === b.kind && a.name.trim().toLowerCase() === b.name.trim().toLowerCase();

export function BudgetPage({ initialKind = 'income' }: { initialKind?: BudgetKind } = {}) {
  const [month, setMonth] = useState(thisMonth);
  const [view, setView] = useState<'budget' | 'transactions'>('budget');
  // Clicking an account or a category on the right lists just its transactions here.
  const [filter, setFilter] = useState<TxnFilter>(null);
  const pick = (f: NonNullable<TxnFilter>) => {
    setFilter(f);
    setView('transactions');
    setEditing(false);
  };
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<FormState>(null);
  const { data, isLoading, error } = useBudget(month);
  // A budget has started once it has a category, even before its first line.
  const started = !!data && (data.hasPlan || data.categories.length > 0);
  // Categories but no lines yet: open the plan for editing so lines can be added straight away.
  useEffect(() => {
    if (data && !data.hasPlan && data.categories.length > 0) setEditing(true);
  }, [data]);

  const openForm = (f: NonNullable<FormState>) => {
    setForm(f);
    setEditing(false);
  };
  const today = monthProgress(month);
  const [kind, setKind] = useState<BudgetKind>(initialKind);
  const shown = data?.categories.filter((c) => c.kind === kind) ?? [];
  const planned = kind === 'expense' ? data?.totals.plannedExpense ?? 0 : data?.totals.plannedIncome ?? 0;
  const actual = kind === 'expense' ? data?.totals.actualExpense ?? 0 : data?.totals.actualIncome ?? 0;

  const kindOf = new Map((data?.categories ?? []).map((c) => [c.id, c.kind]));
  const listed = !data ? [] : !filter ? data.transactions
    : filter.by === 'account' ? data.transactions.filter((t) => sameAccount(t.account, filter.account))
    : filter.by === 'kind' ? data.transactions.filter((t) => kindOf.get(t.categoryId) === filter.kind)
    : data.transactions.filter((t) => t.categoryId === filter.id);
  // Transfers are neither income nor spending: they show with all transactions, or under an account they touch.
  const listedTransfers = !data ? [] : !filter ? data.transfers ?? []
    : filter.by === 'account' ? (data.transfers ?? []).filter((t) => sameAccount(t.from, filter.account) || sameAccount(t.to, filter.account))
    : [];
  const flow = listed.reduce((f, t) => (kindOf.get(t.categoryId) === 'income' ? { ...f, in: f.in + t.amount } : { ...f, out: f.out + t.amount }), { in: 0, out: 0 });
  const filterName = !filter ? null : filter.by === 'account' ? filter.account.name : filter.by === 'kind' ? (filter.kind === 'income' ? 'All income' : 'All expenses') : filter.name;

  // On large screens the page fills the window below the header and never scrolls itself: the two
  // cards stretch to the remaining height and scroll inside when their content is taller.
  return (
    <div className="space-y-4 lg:flex lg:min-h-0 lg:flex-1 lg:basis-0 lg:flex-col">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-3 sm:gap-x-6">
        <div className="order-1 flex items-center gap-1" role="group" aria-label="Month">
          <Button size="icon" variant="ghost" aria-label="Previous month" onClick={() => setMonth(shiftMonth(month, -1))}><ChevronLeft /></Button>
          <h2 className="min-w-28 text-center text-base font-semibold sm:min-w-40 sm:text-lg" aria-live="polite">{monthLabel(month)}</h2>
          <Button size="icon" variant="ghost" aria-label="Next month" onClick={() => setMonth(shiftMonth(month, 1))}><ChevronRight /></Button>
          {month !== thisMonth() && (
            // Says where it goes, so it can't be read as a label for the month shown.
            <Button size="sm" variant="outline" onClick={() => setMonth(thisMonth())} title={`Go to ${monthLabel(thisMonth())}`}>
              <Undo2 /> Current month
            </Button>
          )}
        </div>
        {data && started && <Summary b={data} onPick={(k) => pick({ by: 'kind', kind: k })} className="order-3 w-full lg:order-2 lg:w-auto lg:flex-1 lg:justify-center" />}
        <div className="order-2 ml-auto flex flex-wrap items-center gap-2 lg:order-3">
          {started && (
            <>
              <IconButton label="Add transaction" icon={<Plus />} onClick={() => openForm({ mode: 'add' })} />
              <IconButton
                variant={editing ? 'default' : 'outline'}
                label={editing ? 'Done editing' : 'Edit plan'}
                icon={editing ? <Check /> : <Pencil />}
                onClick={() => setEditing(!editing)}
                aria-pressed={editing}
              />
            </>
          )}
        </div>
      </div>

      {error && <LoadError error={error} />}
      {isLoading && <Skeleton className="h-64 w-full" />}

      {data && !started && (
        <Card className="flex flex-col items-center gap-3 px-6 py-14 text-center">
          <span className="flex size-11 items-center justify-center rounded-full bg-brand-soft text-brand-ink"><LayoutGrid className="size-5" /></span>
          <div>
            <p className="font-semibold">No budget yet</p>
            <p className="mt-1 max-w-md text-sm text-muted">
              Start with your income and expense categories, then add lines to each one and record transactions against them.
            </p>
          </div>
          <div className="flex flex-wrap justify-center">
            <AddCategory defaultKind="income" />
            <AddCategory defaultKind="expense" />
          </div>
        </Card>
      )}

      {data && started && (
        <>

          {form && (
            <Dialog
              title={form.mode === 'edit' ? 'Edit transaction' : form.mode === 'transfer' ? (form.transfer ? 'Edit transfer' : 'Add transfer') : 'Add transaction'}
              onClose={() => setForm(null)}
            >
              {form.mode === 'transfer' ? (
                <TransferForm
                  key={form.transfer ? `transfer-${form.transfer.id}` : 'new-transfer'}
                  accounts={data.accounts}
                  month={month}
                  initial={form.transfer}
                  onKind={(k) => setForm({ mode: 'add', kind: k })}
                  onDone={() => setForm(null)}
                />
              ) : (
              <TransactionForm
                key={form.mode === 'edit' ? form.txn.id : `new-${form.categoryId ?? ''}`}
                categories={data.categories}
                accounts={data.accounts}
                month={month}
                initial={form.mode === 'edit' ? form.txn : undefined}
                presetCategoryId={form.mode === 'add' ? form.categoryId : undefined}
                presetKind={form.mode === 'add' ? form.kind : undefined}
                onTransfer={() => setForm({ mode: 'transfer' })}
                usdInr={data.fx.usdInr}
                onDone={() => setForm(null)}
              />
              )}
            </Dialog>
          )}

          <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:min-h-0 lg:flex-1 lg:grid-cols-3 lg:grid-rows-[minmax(0,1fr)]">
            <Card className="min-w-0 lg:col-span-2 lg:flex lg:min-h-0 lg:flex-col">
              <CardHeader className="flex-row flex-wrap items-start justify-between gap-3 p-4 pb-2">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                  {view === 'transactions' && <CardTitle>Transactions</CardTitle>}
                  {view === 'transactions' && filter && (
                    <span className="inline-flex h-7 items-center gap-1 rounded-full bg-brand-soft pl-3 pr-1 text-xs font-medium text-brand-ink">
                      {filterName}
                      <button type="button" onClick={() => setFilter(null)} aria-label={`Show all transactions, not just ${filterName}`} title="Show all transactions"
                        className="flex size-5 items-center justify-center rounded-full hover:bg-brand/15"><X className="size-3" /></button>
                    </span>
                  )}
                  {view === 'transactions' && filter && listed.length > 0 && (
                    <span className="text-xs text-muted tabular">
                      {listed.length} transaction{listed.length === 1 ? '' : 's'}
                      {flow.in > 0 && <> · <span className="text-gain-ink">+{formatINR(flow.in)}</span></>}
                      {flow.out > 0 && <> · −{formatINR(flow.out)}</>}
                    </span>
                  )}
                  {view === 'budget' && (
                    <div className="flex overflow-hidden rounded-lg border border-border" role="tablist" aria-label="Category type">
                      {(['income', 'expense'] as const).map((k) => (
                        <button
                          key={k}
                          type="button"
                          role="tab"
                          aria-selected={kind === k}
                          onClick={() => setKind(k)}
                          className={cn('h-8 px-3 text-xs transition-colors', kind === k ? 'bg-brand-soft font-medium text-brand-ink' : 'text-muted hover:bg-background')}
                        >
                          {k === 'expense' ? 'Expenses' : 'Income'}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-2">
                <div className="flex overflow-hidden rounded-lg border border-border" role="tablist" aria-label="Budget view">
                  {(['budget', 'transactions'] as const).map((v) => (
                    <button
                      key={v}
                      type="button"
                      role="tab"
                      aria-selected={view === v}
                      onClick={() => {
                        setView(v);
                        if (v === 'budget') setFilter(null);
                      }}
                      className={cn('h-8 px-3 text-xs transition-colors', view === v ? 'bg-navy font-medium text-white' : 'text-muted hover:bg-background')}
                    >
                      {v === 'budget' ? 'Categories' : 'Transactions'}
                    </button>
                  ))}
                </div>
                </div>
              </CardHeader>
              <CardContent className="px-0 pb-2 lg:flex lg:min-h-0 lg:flex-1 lg:flex-col">
                {view === 'budget' ? (
                  <>
                    <OverallBar kind={kind} planned={planned} actual={actual} today={today} />
                    <div className="lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
                    <ul className="divide-y divide-border">
                      {shown.map((c) => (
                        <CategoryRow
                          key={c.id}
                          cat={c}
                          categories={data.categories}
                          transactions={data.transactions}
                          today={today}
                          month={month}
                          editing={editing}
                          onAdd={(categoryId) => openForm({ mode: 'add', categoryId })}
                          onEdit={(txn) => openForm({ mode: 'edit', txn })}
                        />
                      ))}
                    </ul>
                    {editing && <AddCategory key={kind} defaultKind={kind} />}
                    </div>
                  </>
                ) : listed.length || listedTransfers.length ? (
                  <div className="lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
                    <TransactionList
                      transactions={listed}
                      transfers={listedTransfers}
                      onEditTransfer={(transfer) => openForm({ mode: 'transfer', transfer })}
                      categories={data.categories}
                      showCategory={filter?.by !== 'category'}
                      onEdit={(txn) => openForm({ mode: 'edit', txn })}
                    />
                  </div>
                ) : (
                  <div className="px-4 pb-2">
                    <Unavailable>
                      {filter ? `No ${filterName} transactions in ${monthLabel(month)}.` : `No transactions in ${monthLabel(month)} yet. Use Add transaction to record one.`}
                    </Unavailable>
                  </div>
                )}
              </CardContent>
            </Card>
            <CategoryPie
              className="lg:min-h-0"
              month={month}
              categories={data.categories}
              accounts={data.accounts}
              kind={kind}
              onPickAccount={(account) => pick({ by: 'account', account })}
              onPickCategory={(id, name) => pick({ by: 'category', id, name })}
            />
          </div>
        </>
      )}
    </div>
  );
}
