import { Check, ChevronLeft, ChevronRight, Undo2, FileSpreadsheet, LayoutGrid, List, Pencil, Plus } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { AddCategory, CategoryOpen, CategoryRow, CategoryTile, tileOpenId } from '@/components/budget/CategoryBudget';
import { CategoryPie } from '@/components/budget/CategoryPie';
import { TransactionForm } from '@/components/budget/TransactionForm';
import { TransactionList } from '@/components/budget/TransactionList';
import { Money } from '@/components/Money';
import { LoadError, Unavailable } from '@/components/states';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { IconButton } from '@/components/ui/icon-button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useBudget, useImportBudget } from '@/hooks/usePortfolio';
import type { BudgetImportResult, BudgetKind, BudgetResponse, BudgetTransaction } from '@/lib/api';
import { monthLabel, monthProgress, shiftMonth, standing, thisMonth } from '@/lib/budget';
import { cn } from '@/lib/utils';

function Stat({ label, children, hint, tone }: { label: string; children: ReactNode; hint?: ReactNode; tone?: 'loss' }) {
  return (
    // One line in a small box: label, amount, then the plan.
    <div className="flex h-9 min-w-0 items-baseline gap-2 whitespace-nowrap rounded-lg border border-border bg-surface px-3 pt-2">
      <span className="text-xs text-muted">{label}</span>
      <span className={cn('text-sm font-semibold tabular', tone === 'loss' && 'text-loss-ink')}>{children}</span>
      {hint && <span className="text-xs text-muted">{hint}</span>}
    </div>
  );
}

/** This month's totals, inline in the page header. */
function Summary({ b, className }: { b: BudgetResponse; className?: string }) {
  const t = b.totals;
  const remaining = t.plannedExpense - t.actualExpense;
  return (
    <div className={cn('flex flex-wrap items-center gap-2', className)}>
      <Stat label="Income" hint={<>of <Money value={t.plannedIncome} whole /></>}>
        <Money value={t.actualIncome} whole />
      </Stat>
      <Stat label="Expenses" hint={<>of <Money value={t.plannedExpense} whole /></>}>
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

const toBase64 = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',')[1] ?? '');
    r.onerror = () => reject(new Error('Could not read the file'));
    r.readAsDataURL(file);
  });

function ImportButton({ hasPlan, onImported }: { hasPlan: boolean; onImported: (r: BudgetImportResult) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const imp = useImportBudget();
  const [pending, setPending] = useState<File | null>(null);
  const run = async (file: File) => {
    setPending(null);
    imp.mutate(await toBase64(file), { onSuccess: (r) => onImported(r as BudgetImportResult) });
  };
  return (
    <>
      <input
        ref={ref}
        type="file"
        accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) (hasPlan ? setPending(f) : run(f));
        }}
      />
      <IconButton
        variant="outline"
        label={imp.isPending ? 'Importing…' : 'Import from Excel'}
        icon={<FileSpreadsheet />}
        onClick={() => ref.current?.click()}
        disabled={imp.isPending}
      />
      {pending && (
        <Alert variant="warning" title={`Replace the plan with ${pending.name}?`} className="basis-full">
          <p>
            Lines with the same name keep their transactions. Transactions on lines missing from the file stay in their category.
            Categories you added in the app are kept.
          </p>
          <div className="mt-2 flex gap-2">
            <Button size="sm" onClick={() => run(pending)}>Replace plan</Button>
            <Button size="sm" variant="ghost" onClick={() => setPending(null)}>Cancel</Button>
          </div>
        </Alert>
      )}
      {imp.error && <Alert variant="error" title="Import failed" className="basis-full">{imp.error.message}</Alert>}
    </>
  );
}

const LAYOUT_KEY = 'budget-layout';
type Layout = 'tiles' | 'list';
function readLayout(): Layout {
  try {
    return localStorage.getItem(LAYOUT_KEY) === 'list' ? 'list' : 'tiles';
  } catch {
    return 'tiles';
  }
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

type FormState = { mode: 'add'; categoryId?: number } | { mode: 'edit'; txn: BudgetTransaction } | null;

/** Opens on Income; `initialKind` lets tests start elsewhere. */
export function BudgetPage({ initialKind = 'income' }: { initialKind?: BudgetKind } = {}) {
  const [month, setMonth] = useState(thisMonth);
  const [view, setView] = useState<'budget' | 'transactions'>('budget');
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<FormState>(null);
  const [imported, setImported] = useState<BudgetImportResult | null>(null);
  const { data, isLoading, error } = useBudget(month);

  const openForm = (f: NonNullable<FormState>) => {
    setForm(f);
    setEditing(false);
  };
  const today = monthProgress(month);
  const [kind, setKind] = useState<BudgetKind>(initialKind);
  const [layoutChoice, setLayoutChoice] = useState<Layout>(readLayout);
  const chooseLayout = (l: Layout) => {
    setLayoutChoice(l);
    try {
      localStorage.setItem(LAYOUT_KEY, l);
    } catch {
      /* storage unavailable: the choice lasts for this visit only */
    }
  };
  // Editing the plan needs the list, where each category opens to its lines.
  const layout: Layout = editing ? 'list' : layoutChoice;
  const shown = data?.categories.filter((c) => c.kind === kind) ?? [];
  const planned = kind === 'expense' ? data?.totals.plannedExpense ?? 0 : data?.totals.plannedIncome ?? 0;
  const actual = kind === 'expense' ? data?.totals.actualExpense ?? 0 : data?.totals.actualIncome ?? 0;

  // Tiles: one category can be opened in place of the grid. Closing it returns to the same scroll
  // position with focus back on that tile's title.
  const [openId, setOpenId] = useState<number | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const returnTo = useRef<{ list: number; page: number; id: number } | null>(null);
  const opened = layout === 'tiles' && view === 'budget' ? shown.find((c) => c.id === openId) : undefined;
  const openTile = (id: number) => {
    returnTo.current = { list: listRef.current?.scrollTop ?? 0, page: window.scrollY, id };
    setOpenId(id);
    listRef.current?.scrollTo?.({ top: 0 });
  };
  // Runs before the browser paints, with the tiles already back on the page, so there is no jump.
  useLayoutEffect(() => {
    if (openId !== null || !returnTo.current) return;
    const r = returnTo.current;
    returnTo.current = null;
    if (listRef.current) listRef.current.scrollTop = r.list;
    if (window.scrollY !== r.page) window.scrollTo(0, r.page);
    document.getElementById(tileOpenId(r.id))?.focus({ preventScroll: true });
  }, [openId]);
  // Another month, tab or layout shows a different grid, so start from the grid.
  useEffect(() => setOpenId(null), [month, kind, view, layout]);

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
        {data?.hasPlan && <Summary b={data} className="order-3 w-full lg:order-2 lg:w-auto lg:flex-1 lg:justify-center" />}
        <div className="order-2 ml-auto flex flex-wrap items-center gap-2 lg:order-3">
          {data?.hasPlan && (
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
          <ImportButton hasPlan={!!data?.hasPlan} onImported={setImported} />
        </div>
      </div>

      {imported && (
        <Alert variant="info" title="Budget imported">
          {imported.items} lines in {imported.categories} categories.
          {imported.kept > 0 && ` ${imported.kept} line${imported.kept === 1 ? ' was' : 's were'} already there.`}
          {imported.removed > 0 && ` Removed ${imported.removed} line${imported.removed === 1 ? '' : 's'} no longer in the file.`}
        </Alert>
      )}
      {error && <LoadError error={error} />}
      {isLoading && <Skeleton className="h-64 w-full" />}

      {data && !data.hasPlan && (
        <Card className="flex flex-col items-center gap-3 px-6 py-14 text-center">
          <span className="flex size-11 items-center justify-center rounded-full bg-brand-soft text-brand-ink"><FileSpreadsheet className="size-5" /></span>
          <div>
            <p className="font-semibold">No budget yet</p>
            <p className="mt-1 max-w-md text-sm text-muted">
              Import your budget spreadsheet. Each numbered section becomes a category, and each row a line you can record transactions against.
            </p>
          </div>
        </Card>
      )}

      {data?.hasPlan && (
        <>

          {form && (
            <Dialog title={form.mode === 'edit' ? 'Edit transaction' : 'Add transaction'} onClose={() => setForm(null)}>
              <TransactionForm
                key={form.mode === 'edit' ? form.txn.id : `new-${form.categoryId ?? ''}`}
                categories={data.categories}
                accounts={data.accounts}
                month={month}
                initial={form.mode === 'edit' ? form.txn : undefined}
                presetCategoryId={form.mode === 'add' ? form.categoryId : undefined}
                usdInr={data.fx.usdInr}
                onDone={() => setForm(null)}
              />
            </Dialog>
          )}

          <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:min-h-0 lg:flex-1 lg:grid-cols-3 lg:grid-rows-[minmax(0,1fr)]">
            <Card className="min-w-0 lg:col-span-2 lg:flex lg:min-h-0 lg:flex-col">
              <CardHeader className="flex-row flex-wrap items-start justify-between gap-3 p-4 pb-2">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                  {view === 'transactions' && <CardTitle>Transactions</CardTitle>}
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
                {view === 'budget' && !editing && (
                  <div className="flex overflow-hidden rounded-lg border border-border" role="group" aria-label="Layout">
                    {([['tiles', LayoutGrid, 'Tiles'], ['list', List, 'List']] as const).map(([l, Icon, text]) => (
                      <button
                        key={l}
                        type="button"
                        aria-pressed={layout === l}
                        aria-label={`${text} view`}
                        title={`${text} view`}
                        onClick={() => chooseLayout(l)}
                        className={cn('flex size-8 items-center justify-center transition-colors [&_svg]:size-3.5', layout === l ? 'bg-navy text-white' : 'text-muted hover:bg-background')}
                      >
                        <Icon />
                      </button>
                    ))}
                  </div>
                )}
                <div className="flex overflow-hidden rounded-lg border border-border" role="tablist" aria-label="Budget view">
                  {(['budget', 'transactions'] as const).map((v) => (
                    <button
                      key={v}
                      type="button"
                      role="tab"
                      aria-selected={view === v}
                      onClick={() => setView(v)}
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
                    <div ref={listRef} className="lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
                    {opened ? (
                      <CategoryOpen
                        cat={opened}
                        categories={data.categories}
                        transactions={data.transactions}
                        today={today}
                        month={month}
                        onAdd={(categoryId) => openForm({ mode: 'add', categoryId })}
                        onEdit={(txn) => openForm({ mode: 'edit', txn })}
                        onClose={() => setOpenId(null)}
                      />
                    ) : layout === 'tiles' ? (
                      <ul className="grid grid-cols-[minmax(0,1fr)] gap-2.5 px-4 pb-2 pt-1 sm:grid-cols-2 lg:grid-cols-3" aria-label="Categories">
                        {shown.map((c) => (
                          <CategoryTile key={c.id} cat={c} today={today} onAdd={(categoryId) => openForm({ mode: 'add', categoryId })} onOpen={openTile} />
                        ))}
                      </ul>
                    ) : (
                    <ul className="divide-y divide-border">
                      {shown.map((c) => (
                        <CategoryRow
                          key={c.id}
                          cat={c}
                          categories={data.categories}
                          transactions={data.transactions}
                          today={today}
                          editing={editing}
                          onAdd={(categoryId) => openForm({ mode: 'add', categoryId })}
                          onEdit={(txn) => openForm({ mode: 'edit', txn })}
                        />
                      ))}
                    </ul>
                    )}
                    {editing && <AddCategory key={kind} defaultKind={kind} />}
                    </div>
                  </>
                ) : data.transactions.length ? (
                  <div className="lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
                    <TransactionList transactions={data.transactions} categories={data.categories} onEdit={(txn) => openForm({ mode: 'edit', txn })} />
                  </div>
                ) : (
                  <div className="px-4 pb-2"><Unavailable>No transactions in {monthLabel(month)} yet. Use Add transaction to record one.</Unavailable></div>
                )}
              </CardContent>
            </Card>
            <CategoryPie
              className="lg:min-h-0"
              categories={data.categories}
              accounts={data.accounts}
              kind={kind}
            />
          </div>
        </>
      )}
    </div>
  );
}
