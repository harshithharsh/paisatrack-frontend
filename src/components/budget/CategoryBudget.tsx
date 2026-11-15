import { ChevronDown, ChevronLeft, ChevronRight, Plus, Trash2 } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Money } from '@/components/Money';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useDeleteBudgetCategory, useDeleteBudgetLine, useSaveBudgetCategory, useSaveBudgetLine } from '@/hooks/usePortfolio';
import type { BudgetCategoryView, BudgetKind, BudgetLine, BudgetTransaction } from '@/lib/api';
import { fmtAmount, parseEntry, standing } from '@/lib/budget';
import { formatINR } from '@/lib/format';
import { cn } from '@/lib/utils';
import { LineTrend } from './LineTrend';
import { TransactionList } from './TransactionList';

/**
 * Spent against plan as a bar. Red once past 100%; the "Today" tick shows how far through the month
 * we are, so a bar well past it is spending faster than the month is going.
 */
export function BudgetBar({ kind, planned, actual, today, label }: {
  kind: BudgetKind;
  planned: number;
  actual: number;
  today: number | null;
  label: string;
}) {
  const s = standing(kind, planned, actual);
  const width = Math.min(100, Number.isFinite(s.pct) ? s.pct : 100);
  const pctText = Number.isFinite(s.pct) ? `${Math.round(s.pct)}%` : '—';
  return (
    <div>
      <div
        className="relative h-6 overflow-hidden rounded-md bg-border/50"
        role="progressbar"
        aria-label={label}
        aria-valuenow={Number.isFinite(s.pct) ? Math.round(s.pct) : undefined}
        aria-valuetext={`${pctText} used, ${s.text}`}
      >
        <div className={cn('h-full rounded-md', s.over ? 'bg-loss' : kind === 'income' ? 'bg-gain' : 'bg-brand')} style={{ width: `${width}%` }} />
        {today !== null && <div className="absolute inset-y-0 w-0.5 bg-navy/50" style={{ left: `${today * 100}%` }} aria-hidden />}
        <span className={cn('absolute inset-y-0 right-2 flex items-center text-xs font-semibold tabular', width > 88 ? 'text-white' : 'text-ink')}>{pctText}</span>
      </div>
      <div className="mt-1 flex justify-between gap-2 text-xs tabular">
        <span className={cn('whitespace-nowrap', s.over ? 'text-loss-ink' : 'text-muted')}>{formatINR(actual, { whole: true })} {kind === 'income' ? 'received' : 'spent'}</span>
        <span className={cn('whitespace-nowrap', s.over ? 'font-medium text-loss-ink' : 'text-muted')}>{s.text}</span>
      </div>
    </div>
  );
}

/** A ₹ field that saves when you leave it or press Enter; Escape puts the saved value back. */
function PlannedField({ line }: { line: BudgetLine }) {
  const save = useSaveBudgetLine();
  const [text, setText] = useState(fmtAmount(line.planned));
  const [invalid, setInvalid] = useState(false);
  useEffect(() => setText(fmtAmount(line.planned)), [line.planned]);
  const commit = () => {
    const v = parseEntry(text);
    if (v === undefined || v === null) return setInvalid(true);
    setInvalid(false);
    if (v !== line.planned) save.mutate({ id: line.id, categoryId: line.categoryId, line: { name: line.name, planned: v, note: line.note } });
  };
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') e.currentTarget.blur();
    if (e.key === 'Escape') setText(fmtAmount(line.planned));
  };
  return (
    <Input
      aria-label={`Planned for ${line.name}`}
      aria-invalid={invalid}
      inputMode="decimal"
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={onKey}
      className={cn('h-8 w-28 text-right tabular', invalid && 'border-loss ring-2 ring-loss/30')}
    />
  );
}

function LineRow({ line, kind, editing }: { line: BudgetLine; kind: BudgetKind; editing: boolean }) {
  const save = useSaveBudgetLine();
  const del = useDeleteBudgetLine();
  const [name, setName] = useState(line.name);
  const [confirming, setConfirming] = useState(false);
  useEffect(() => setName(line.name), [line.name]);
  const s = standing(kind, line.planned, line.actual);
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2 text-sm">
      <div className="min-w-0 flex-1">
        {editing ? (
          <Input
            aria-label="Line name"
            value={name}
            maxLength={160}
            onChange={(e) => setName(e.target.value)}
            onBlur={() =>
              name.trim() && name.trim() !== line.name
                ? save.mutate({ id: line.id, categoryId: line.categoryId, line: { name: name.trim(), planned: line.planned, note: line.note } })
                : setName(line.name)
            }
            className="h-8 w-full"
          />
        ) : (
          <>
            <p>{line.name}</p>
            {line.note && <p className="text-xs text-muted">{line.note}</p>}
          </>
        )}
        {(save.error || del.error) && <p className="text-xs text-loss-ink" role="alert">{(save.error ?? del.error)?.message}</p>}
      </div>
      {editing ? (
        <>
          <PlannedField line={line} />
          {confirming ? (
            <span className="inline-flex gap-1">
              <Button size="sm" variant="destructive" disabled={del.isPending} onClick={() => del.mutate(line.id)}>Delete</Button>
              <Button size="sm" variant="ghost" onClick={() => setConfirming(false)}>Keep</Button>
            </span>
          ) : (
            <Button size="icon" variant="ghost" aria-label={`Delete ${line.name}`} onClick={() => setConfirming(true)}><Trash2 /></Button>
          )}
        </>
      ) : (
        <span className="text-right tabular">
          <Money value={line.actual} whole className={cn(line.actual === 0 && 'text-muted')} />
          <span className="text-muted"> / <Money value={line.planned} whole /></span>
          {line.actual > 0 && <span className={cn('block text-xs', s.over ? 'text-loss-ink' : 'text-muted')}>{s.text}</span>}
        </span>
      )}
    </li>
  );
}

function AddLine({ categoryId }: { categoryId: number }) {
  const save = useSaveBudgetLine();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [planned, setPlanned] = useState('');
  const [err, setErr] = useState<string | null>(null);
  if (!open) return <Button size="sm" variant="ghost" className="m-2" onClick={() => setOpen(true)}><Plus /> Add line</Button>;
  return (
    <form
      className="flex flex-wrap items-start gap-2 px-4 py-3"
      onSubmit={(e) => {
        e.preventDefault();
        const amount = parseEntry(planned);
        if (!name.trim()) return setErr('Give the line a name');
        if (amount === undefined || amount === null) return setErr('Enter the planned amount in ₹');
        setErr(null);
        save.mutate({ categoryId, line: { name: name.trim(), planned: amount, note: null } }, {
          onSuccess: () => {
            setOpen(false);
            setName('');
            setPlanned('');
          },
        });
      }}
    >
      <Input aria-label="New line name" placeholder="Line name, e.g. Eating out" value={name} maxLength={160} onChange={(e) => setName(e.target.value)} className="h-8 min-w-48 flex-1" autoFocus />
      <Input aria-label="New line planned amount" placeholder="Planned ₹" inputMode="decimal" value={planned} onChange={(e) => setPlanned(e.target.value)} className="h-8 w-32 text-right" />
      <Button size="sm" type="submit" disabled={save.isPending}>Add</Button>
      <Button size="sm" type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
      {(err || save.error) && <p className="w-full text-xs text-loss-ink" role="alert">{err ?? save.error?.message}</p>}
    </form>
  );
}

/** Name and remove a category while editing the plan. Deleting takes its lines and every transaction in it. */
function CategoryEditHeader({ cat }: { cat: BudgetCategoryView }) {
  const save = useSaveBudgetCategory();
  const del = useDeleteBudgetCategory();
  const [name, setName] = useState(cat.name);
  const [confirming, setConfirming] = useState(false);
  useEffect(() => setName(cat.name), [cat.name]);
  return (
    <div className="flex flex-wrap items-center gap-2 px-4 py-3">
      <Input
        aria-label={`Name of ${cat.name}`}
        value={name}
        maxLength={120}
        onChange={(e) => setName(e.target.value)}
        onBlur={() => (name.trim() && name.trim() !== cat.name ? save.mutate({ id: cat.id, category: { name: name.trim(), kind: cat.kind } }) : setName(cat.name))}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        className="h-9 min-w-48 flex-1 font-medium"
      />
      <span className="text-xs text-muted">{cat.kind === 'income' ? 'Income' : 'Expense'} · <Money value={cat.planned} whole className="not-italic" /></span>
      {confirming ? (
        <span className="inline-flex flex-wrap items-center gap-1">
          <span className="text-xs text-loss-ink">Delete with its {cat.items.length} line{cat.items.length === 1 ? '' : 's'} and all its transactions?</span>
          <Button size="sm" variant="destructive" disabled={del.isPending} onClick={() => del.mutate(cat.id)}>Delete</Button>
          <Button size="sm" variant="ghost" onClick={() => setConfirming(false)}>Keep</Button>
        </span>
      ) : (
        <Button size="icon" variant="ghost" aria-label={`Delete category ${cat.name}`} onClick={() => setConfirming(true)}><Trash2 /></Button>
      )}
      {(save.error || del.error) && <p className="w-full text-xs text-loss-ink" role="alert">{(save.error ?? del.error)?.message}</p>}
    </div>
  );
}

/** Adds a new expense or income category at the end of the plan. */
export function AddCategory({ defaultKind = 'expense' }: { defaultKind?: BudgetKind }) {
  const save = useSaveBudgetCategory();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [kind, setKind] = useState<BudgetKind>(defaultKind);
  const [err, setErr] = useState<string | null>(null);
  if (!open) {
    return <Button variant="outline" className="m-4" onClick={() => setOpen(true)}><Plus /> Add category</Button>;
  }
  return (
    <form
      aria-label="Add category"
      className="m-4 flex flex-wrap items-start gap-2 rounded-xl border border-border p-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (!name.trim()) return setErr('Give the category a name');
        setErr(null);
        save.mutate({ category: { name: name.trim(), kind } }, {
          onSuccess: () => {
            setOpen(false);
            setName('');
          },
        });
      }}
    >
      <Input aria-label="New category name" placeholder="Category name, e.g. Pets" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} className="h-9 min-w-48 flex-1" autoFocus />
      <div className="flex overflow-hidden rounded-lg border border-border" role="group" aria-label="Category type">
        {(['income', 'expense'] as const).map((k) => (
          <button
            key={k}
            type="button"
            aria-pressed={kind === k}
            onClick={() => setKind(k)}
            className={cn('h-9 px-3 text-sm transition-colors', kind === k ? 'bg-navy font-medium text-white' : 'text-muted hover:bg-background')}
          >
            {k === 'expense' ? 'Expense' : 'Income'}
          </button>
        ))}
      </div>
      <Button type="submit" disabled={save.isPending}>{save.isPending ? 'Adding…' : 'Add'}</Button>
      <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
      {(err || save.error) && <p className="w-full text-xs text-loss-ink" role="alert">{err ?? save.error?.message}</p>}
    </form>
  );
}

/** A category's lines (planned vs actual) and the transactions recorded in it. */
function CategoryDetail({ cat, categories, transactions, editing, onAdd, onEdit, id, className }: {
  cat: BudgetCategoryView;
  categories: BudgetCategoryView[];
  transactions: BudgetTransaction[];
  editing: boolean;
  onAdd: (categoryId: number) => void;
  onEdit: (t: BudgetTransaction) => void;
  id?: string;
  className?: string;
}) {
  const mine = transactions.filter((t) => t.categoryId === cat.id);
  return (
    <div id={id} className={cn('overflow-hidden rounded-xl border border-border', className)}>
      <div className="flex items-center justify-between gap-2 bg-background px-4 py-2">
        <p className="text-xs font-medium uppercase tracking-wide text-muted">Lines</p>
        {!editing && (
          <Button size="icon" variant="outline" className="size-8" aria-label={`Add transaction to ${cat.name}`} title="Add transaction" onClick={() => onAdd(cat.id)}>
            <Plus />
          </Button>
        )}
      </div>
      <ul className="divide-y divide-border">
        {cat.items.map((l) => <LineRow key={l.id} line={l} kind={cat.kind} editing={editing} />)}
        {!editing && cat.unassigned > 0 && (
          <li className="flex items-center justify-between px-4 py-2 text-sm">
            <span className="text-muted">Not assigned to a line</span>
            <Money value={cat.unassigned} whole />
          </li>
        )}
      </ul>
      {editing && <AddLine categoryId={cat.id} />}
      {!editing && mine.length > 0 && (
        <>
          <p className="border-t border-border bg-background px-4 py-2 text-xs font-medium uppercase tracking-wide text-muted">Transactions</p>
          <TransactionList transactions={mine} categories={categories} onEdit={onEdit} showCategory={false} />
        </>
      )}
    </div>
  );
}

/** One category: a bar against plan; opens to its lines and the transactions recorded in it. */
export function CategoryRow({ cat, categories, transactions, today, editing, onAdd, onEdit }: {
  cat: BudgetCategoryView;
  categories: BudgetCategoryView[];
  transactions: BudgetTransaction[];
  today: number | null;
  editing: boolean;
  onAdd: (categoryId: number) => void;
  onEdit: (t: BudgetTransaction) => void;
}) {
  const [open, setOpen] = useState(false);
  const expanded = open || editing;
  const panelId = `cat-${cat.id}`;
  return (
    <li>
      {editing ? <CategoryEditHeader cat={cat} /> : (
        <button
          type="button"
          className="grid w-full grid-cols-[1fr_auto] items-center gap-x-4 gap-y-2 px-4 py-3 text-left transition-colors hover:bg-background sm:grid-cols-[minmax(0,15rem)_1fr_auto]"
          aria-expanded={expanded}
          aria-controls={panelId}
          onClick={() => setOpen(!open)}
        >
          <span className="min-w-0">
            <span className="block truncate text-sm font-medium">{cat.name}</span>
            <span className="block text-xs text-muted tabular">
              <Money value={cat.planned} whole className="not-italic" /> · {cat.count} transaction{cat.count === 1 ? '' : 's'}
            </span>
          </span>
          <span className="col-span-2 row-start-2 sm:col-span-1 sm:row-start-auto">
            <BudgetBar kind={cat.kind} planned={cat.planned} actual={cat.actual} today={today} label={`${cat.name} against plan`} />
          </span>
          <ChevronDown className={cn('col-start-2 row-start-1 size-4 text-muted transition-transform sm:col-start-auto sm:row-start-auto', expanded && 'rotate-180')} aria-hidden />
        </button>
      )}
      {expanded && (
        <CategoryDetail id={panelId} className="mx-4 mb-4" cat={cat} categories={categories} transactions={transactions} editing={editing} onAdd={onAdd} onEdit={onEdit} />
      )}
    </li>
  );
}

export const tileOpenId = (categoryId: number) => `tile-open-${categoryId}`;

/** One category as a tile: its bar against plan at a glance. The title opens it; + records a transaction in it. */
export function CategoryTile({ cat, today, onAdd, onOpen }: {
  cat: BudgetCategoryView;
  today: number | null;
  onAdd: (categoryId: number) => void;
  onOpen: (categoryId: number) => void;
}) {
  const s = standing(cat.kind, cat.planned, cat.actual);
  return (
    <li className={cn('flex flex-col gap-1.5 rounded-xl border bg-surface px-3 py-2.5', s.over ? 'border-loss/60' : 'border-border')}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <button
            id={tileOpenId(cat.id)}
            type="button"
            onClick={() => onOpen(cat.id)}
            aria-label={`Open ${cat.name}`}
            title={`Open ${cat.name}`}
            className="group/open -mx-1 flex max-w-full items-center gap-0.5 rounded-md px-1 text-left text-sm font-medium hover:text-brand-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
          >
            <span className="truncate">{cat.name}</span>
            <ChevronRight className="size-4 shrink-0 text-muted transition-transform group-hover/open:translate-x-0.5 group-hover/open:text-brand-ink" aria-hidden />
          </button>
          <p className="text-xs text-muted tabular">
            {cat.planned > 0 ? <>Plan <Money value={cat.planned} whole className="not-italic" /></> : 'No plan'}
          </p>
        </div>
        <Button size="icon" variant="ghost" className="size-7 shrink-0" aria-label={`Add transaction to ${cat.name}`} title="Add transaction" onClick={() => onAdd(cat.id)}>
          <Plus />
        </Button>
      </div>
      <BudgetBar kind={cat.kind} planned={cat.planned} actual={cat.actual} today={today} label={`${cat.name} against plan`} />
    </li>
  );
}

/** A progress ring: how much of a line's plan has been used, with the % in the middle. */
export function ProgressRing({ kind, planned, actual, size = 64 }: { kind: BudgetKind; planned: number; actual: number; size?: number }) {
  const st = standing(kind, planned, actual);
  const stroke = 6;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const filled = Math.min(100, Number.isFinite(st.pct) ? st.pct : 100) / 100;
  const pctText = Number.isFinite(st.pct) ? `${Math.round(st.pct)}%` : '—';
  return (
    <span className="relative inline-flex" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} className="stroke-border" />
        {filled > 0 && (
          <circle
            cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} strokeLinecap="round"
            strokeDasharray={`${c * filled} ${c}`}
            className={st.over ? 'stroke-loss' : kind === 'income' ? 'stroke-gain' : 'stroke-brand'}
          />
        )}
      </svg>
      <span className={cn('absolute inset-0 flex items-center justify-center text-xs font-semibold tabular', st.over && 'text-loss-ink')}>{pctText}</span>
    </span>
  );
}

const ringOpenId = (key: string) => `ring-open-${key}`;

/**
 * A tile opened in place of the grid: the category's bar and its lines as progress rings. A ring opens
 * that line's transactions. The title, with its ‹, goes back one level (transactions → lines → tiles).
 */
export function CategoryOpen({ cat, categories, transactions, today, month, onAdd, onEdit, onClose }: {
  cat: BudgetCategoryView;
  /** The month being viewed (YYYY-MM); a line's trend ends here. */
  month: string;
  categories: BudgetCategoryView[];
  transactions: BudgetTransaction[];
  today: number | null;
  onAdd: (categoryId: number) => void;
  onEdit: (t: BudgetTransaction) => void;
  onClose: () => void;
}) {
  // The line being viewed: an item id, 'none' for transactions without a line, or null for the rings.
  const [lineKey, setLineKey] = useState<string | null>(null);
  const back = useRef<HTMLButtonElement>(null);
  const returnTo = useRef<string | null>(null);
  // Coming back from a line puts focus on its ring; otherwise on the title, which steps back.
  useLayoutEffect(() => {
    if (lineKey === null && returnTo.current) {
      document.getElementById(ringOpenId(returnTo.current))?.focus();
      returnTo.current = null;
    } else {
      back.current?.focus();
    }
  }, [lineKey]);

  const openLine = (key: string) => {
    returnTo.current = key;
    setLineKey(key);
  };
  const line = lineKey && lineKey !== 'none' ? cat.items.find((i) => String(i.id) === lineKey) : undefined;
  const title = lineKey === null ? cat.name : line?.name ?? 'Not assigned to a line';
  const lineTxns = transactions.filter((t) => t.categoryId === cat.id && (lineKey === 'none' ? t.itemId === null : String(t.itemId) === lineKey));

  return (
    <section aria-label={title} className="space-y-3 px-4 pb-2 pt-1">
      <div className="flex items-center gap-2">
        <button
          ref={back}
          type="button"
          onClick={() => (lineKey === null ? onClose() : setLineKey(null))}
          aria-label={lineKey === null ? `Close ${cat.name}` : `Back to ${cat.name}`}
          title={lineKey === null ? 'Back to all categories' : `Back to ${cat.name}`}
          className="group/close -mx-1 flex min-w-0 items-center gap-0.5 rounded-md px-1 text-left text-sm font-semibold hover:text-brand-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
        >
          <ChevronLeft className="size-4 shrink-0 text-muted transition-transform group-hover/close:-translate-x-0.5 group-hover/close:text-brand-ink" aria-hidden />
          {lineKey !== null && <span className="shrink-0 font-normal text-muted">{cat.name} ›</span>}
          <span className="truncate">{title}</span>
        </button>
        <span className="ml-auto text-xs text-muted tabular">
          {line ? <><Money value={line.actual} whole className="not-italic" /> of <Money value={line.planned} whole className="not-italic" /></> : lineKey === null && <><Money value={cat.planned} whole className="not-italic" /> planned</>}
        </span>
        <Button size="icon" variant="outline" className="size-8" aria-label={`Add transaction to ${cat.name}`} title="Add transaction" onClick={() => onAdd(cat.id)}>
          <Plus />
        </Button>
      </div>

      {lineKey === null ? (
        <>
          <BudgetBar kind={cat.kind} planned={cat.planned} actual={cat.actual} today={today} label={`${cat.name} against plan`} />
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4" aria-label={`${cat.name} lines`}>
            {cat.items.map((l) => {
              const st = standing(cat.kind, l.planned, l.actual);
              return (
                <li key={l.id}>
                  <button
                    id={ringOpenId(String(l.id))}
                    type="button"
                    onClick={() => openLine(String(l.id))}
                    aria-label={`Open ${l.name}: ${formatINR(l.actual, { whole: true })} of ${formatINR(l.planned, { whole: true })}, ${st.text}`}
                    className={cn(
                      'flex h-full w-full flex-col items-center gap-1.5 rounded-xl border px-2 py-3 text-center transition-colors hover:bg-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40',
                      st.over ? 'border-loss/60' : 'border-border',
                    )}
                  >
                    <ProgressRing kind={cat.kind} planned={l.planned} actual={l.actual} />
                    <span className="line-clamp-2 text-xs font-medium leading-snug">{l.name}</span>
                    <span className="text-[0.6875rem] text-muted tabular">
                      {formatINR(l.actual, { whole: true })} / {formatINR(l.planned, { whole: true })}
                    </span>
                    <span className={cn('text-[0.6875rem] tabular', st.over ? 'font-medium text-loss-ink' : 'text-muted')}>{st.text}</span>
                  </button>
                </li>
              );
            })}
          </ul>
          {cat.unassigned > 0 && (
            <button
              id={ringOpenId('none')}
              type="button"
              onClick={() => openLine('none')}
              className="flex w-full items-center justify-between rounded-lg border border-dashed border-border px-3 py-2 text-sm hover:bg-background"
            >
              <span className="text-muted">Not assigned to a line</span>
              <span className="flex items-center gap-1 tabular"><Money value={cat.unassigned} whole /> <ChevronRight className="size-4 text-muted" aria-hidden /></span>
            </button>
          )}
        </>
      ) : (
        <>
          {line && <LineTrend itemId={line.id} name={line.name} kind={cat.kind} month={month} />}
          {lineTxns.length ? (
            <div className="overflow-hidden rounded-xl border border-border">
              <TransactionList transactions={lineTxns} categories={categories} onEdit={onEdit} showCategory={false} showLine={false} />
            </div>
          ) : (
            <p className="rounded-lg border border-dashed border-border px-4 py-6 text-center text-sm text-muted">No transactions on {title} this month.</p>
          )}
        </>
      )}
    </section>
  );
}
