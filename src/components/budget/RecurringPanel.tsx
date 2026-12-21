import { Check, Circle, Flame, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { IconButton } from '@/components/ui/icon-button';
import { Input, Select } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { useDeleteRecurring, useMarkRecurring, useRecurring, useSaveRecurring } from '@/hooks/usePortfolio';
import type { RecurringDirection, RecurringItem } from '@/lib/api';
import { localDate, parseEntry } from '@/lib/budget';
import { formatINR } from '@/lib/format';
import { cn } from '@/lib/utils';

const shortDate = (iso: string) => new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' }).format(new Date(`${iso}T00:00:00`));

const ordinal = (n: number) => `${n}${n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th'}`;

const WORDS = {
  out: { tab: 'Outgoing', done: 'Paid', notDone: 'Not paid', due: 'Due', late: 'Overdue by', mark: 'Mark paid', total: 'paid so far', empty: 'Rent, EMIs, SIPs, subscriptions: anything you pay every month.', placeholder: 'e.g. House rent' },
  in: { tab: 'Incoming', done: 'Received', notDone: 'Not received', due: 'Expected', late: 'Late by', mark: 'Mark received', total: 'received so far', empty: 'Salary, rent from a tenant: anything that comes in every month.', placeholder: 'e.g. Salary' },
} as const;

function ItemForm({ direction, item, onDone }: { direction: RecurringDirection; item?: RecurringItem; onDone: () => void }) {
  const save = useSaveRecurring();
  const [name, setName] = useState(item?.name ?? '');
  const [amount, setAmount] = useState(item ? String(item.amount) : '');
  const [day, setDay] = useState(item ? String(item.day) : '1');
  const [err, setErr] = useState<string | null>(null);
  return (
    <form
      aria-label={item ? `Edit ${item.name}` : `Add ${WORDS[direction].tab.toLowerCase()} payment`}
      className="space-y-2 rounded-xl border border-border p-3"
      onSubmit={(e) => {
        e.preventDefault();
        const a = parseEntry(amount);
        const d = Number(day);
        if (!name.trim()) return setErr('Give it a name');
        if (!a || a <= 0) return setErr('Enter the monthly amount');
        if (!Number.isInteger(d) || d < 1 || d > 31) return setErr('Pick a day from 1 to 31');
        setErr(null);
        save.mutate({ id: item?.id, direction, item: { name: name.trim(), amount: a, day: d } }, { onSuccess: onDone });
      }}
    >
      <div className="flex flex-wrap items-end gap-2 text-xs text-muted">
        <label className="flex min-w-36 flex-1 flex-col gap-1">
          Name
          <Input placeholder={WORDS[direction].placeholder} value={name} maxLength={120} onChange={(e) => setName(e.target.value)} className="h-8" autoFocus />
        </label>
        <label className="flex w-28 flex-col gap-1">
          Amount (₹)
          <Input placeholder="25,000" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} className="h-8 text-right" />
        </label>
        <label className="flex w-40 flex-col gap-1">
          {direction === 'out' ? 'Due every month on' : 'Comes every month on'}
          <Select value={day} onChange={(e) => setDay(e.target.value)} className="h-8">
            {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => <option key={d} value={d}>the {ordinal(d)}</option>)}
          </Select>
        </label>
      </div>
      <div className="flex gap-2">
        <Button size="sm" type="submit" disabled={save.isPending}>{item ? 'Save' : 'Add'}</Button>
        <Button size="sm" type="button" variant="ghost" onClick={onDone}>Cancel</Button>
      </div>
      {(err || save.error) && <p className="text-xs text-loss-ink" role="alert">{err ?? save.error?.message}</p>}
    </form>
  );
}

// A steady colour per name for its badge (soft tints that read in light and dark).
const BADGES = [
  'bg-sky-100 text-sky-800 dark:bg-sky-900/50 dark:text-sky-200',
  'bg-violet-100 text-violet-800 dark:bg-violet-900/50 dark:text-violet-200',
  'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200',
  'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200',
  'bg-rose-100 text-rose-800 dark:bg-rose-900/50 dark:text-rose-200',
  'bg-indigo-100 text-indigo-800 dark:bg-indigo-900/50 dark:text-indigo-200',
];
const badgeOf = (name: string) => BADGES[[...name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % BADGES.length];
const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('');
const daysFrom = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;

/** "Due in 4 days · 5 Dec", "Due today", "Overdue by 16 days", "Paid on 2 Dec". */
function statusLine(item: RecurringItem, today: string): { text: string; tone: 'done' | 'late' | 'soon' | 'plain' } {
  const w = WORDS[item.direction];
  if (item.paid) return { text: `${w.done} on ${shortDate(item.paid.date)}`, tone: 'done' };
  if (item.dueDate.slice(0, 7) !== today.slice(0, 7) && !item.overdue) return { text: `${w.due} ${shortDate(item.dueDate)}`, tone: 'plain' };
  const n = daysFrom(today, item.dueDate);
  if (n < 0) return { text: `${w.late} ${plural(-n, 'day')}`, tone: 'late' };
  if (n === 0) return { text: `${w.due} today`, tone: 'soon' };
  return { text: `${w.due} in ${plural(n, 'day')} · ${shortDate(item.dueDate)}`, tone: n <= 3 ? 'soon' : 'plain' };
}

function ItemRow({ item, month }: { item: RecurringItem; month: string }) {
  const mark = useMarkRecurring();
  const del = useDeleteRecurring();
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const w = WORDS[item.direction];
  const done = item.paid !== null;
  const status = statusLine(item, localDate());
  if (editing) return <li><ItemForm direction={item.direction} item={item} onDone={() => setEditing(false)} /></li>;
  return (
    <li className={cn('rounded-xl border p-3 transition-colors', done ? 'border-border bg-background/60' : status.tone === 'late' ? 'border-loss-ink/30' : 'border-border')}>
      <div className="flex items-start gap-3">
        <span className={cn('flex size-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold', done ? 'bg-gain-soft text-gain-ink' : badgeOf(item.name))} aria-hidden>
          {done ? <Check className="size-4" /> : initials(item.name)}
        </span>
        <div className="min-w-0 flex-1 leading-tight">
          <p className={cn('truncate text-sm font-medium', done && 'text-muted')}>{item.name}</p>
          <p className={cn('mt-0.5 text-xs',
            status.tone === 'done' ? 'text-gain-ink' : status.tone === 'late' ? 'font-medium text-loss-ink' : status.tone === 'soon' ? 'font-medium text-warn-ink' : 'text-muted')}>
            {status.text}
          </p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1.5">
          <span className={cn('text-base font-semibold tabular', done && 'text-muted line-through decoration-1')}>{formatINR(done ? item.paid!.amount : item.amount, { whole: true })}</span>
          <button
            type="button"
            disabled={mark.isPending}
            onClick={() => mark.mutate({ id: item.id, month, paid: !done })}
            aria-pressed={done}
            aria-label={done ? `${item.name}: ${w.done}. Undo` : `${item.name}: ${w.notDone}. ${w.mark}`}
            title={done ? `Click to mark ${w.notDone.toLowerCase()}` : undefined}
            className={cn(
              'inline-flex h-7 items-center gap-1 rounded-full px-3 text-xs font-medium transition-colors',
              done ? 'bg-gain-soft text-gain-ink hover:opacity-80' : 'bg-navy text-white hover:opacity-90 dark:bg-brand',
            )}
          >
            {done ? <Check className="size-3.5" aria-hidden /> : <Circle className="size-3.5" aria-hidden />}
            {done ? w.done : w.mark}
          </button>
        </div>
      </div>
      <div className="mt-2 flex items-center justify-between gap-2 border-t border-border pt-2 text-xs text-muted tabular">
        <span className="flex min-w-0 flex-wrap items-center gap-1.5">
          {item.direction === 'out' && item.streak > 0 && (
            <span className="inline-flex items-center gap-0.5 rounded-full bg-warn-soft px-2 py-0.5 font-medium text-warn-ink" title={`${item.streak} months in a row`}>
              <Flame className="size-3" aria-hidden />{item.streak}× streak
            </span>
          )}
          {item.direction === 'in' && item.count > 0 && (
            <span className="rounded-full bg-gain-soft px-2 py-0.5 font-medium text-gain-ink">{w.done} {item.count}×</span>
          )}
          <span>{item.total > 0 ? `${formatINR(item.total, { whole: true })} ${w.total}` : `Every month on the ${ordinal(item.day)}`}</span>
        </span>
        {confirming ? (
          <span className="inline-flex shrink-0 items-center gap-1">
            <Button size="sm" variant="destructive" className="h-7" disabled={del.isPending} onClick={() => del.mutate(item.id)}>Remove</Button>
            <Button size="sm" variant="ghost" className="h-7" onClick={() => setConfirming(false)}>Keep</Button>
          </span>
        ) : (
          <span className="flex shrink-0">
            <IconButton size="icon" variant="ghost" className="size-7 text-muted hover:text-ink" label={`Edit ${item.name}`} icon={<Pencil />} onClick={() => setEditing(true)} />
            <IconButton size="icon" variant="ghost" className="size-7 text-muted hover:text-loss-ink" label={`Remove ${item.name}`} icon={<Trash2 />} onClick={() => setConfirming(true)} />
          </span>
        )}
      </div>
      {(mark.error || del.error) && <p className="mt-1 text-xs text-loss-ink" role="alert">{(mark.error ?? del.error)?.message}</p>}
    </li>
  );
}

/**
 * Recurring payments for one month: Outgoing (rent, EMIs) and Incoming (salary). Each starts the month not paid; tap
 * its status to mark it. Outgoing shows its streak of months paid in a row; both show the total paid or received.
 */
export function RecurringPanel({ month }: { month: string }) {
  const { data, isLoading, error } = useRecurring(month);
  const [tab, setTab] = useState<RecurringDirection>('out');
  const [adding, setAdding] = useState(false);
  // Still to pay first, soonest due on top; then the ones already done.
  const items = (data?.items ?? [])
    .filter((i) => i.direction === tab)
    .sort((a, b) => Number(!!a.paid) - Number(!!b.paid) || a.dueDate.localeCompare(b.dueDate));
  const w = WORDS[tab];
  const expected = items.reduce((t, i) => t + (i.paid?.amount ?? i.amount), 0);
  const settled = items.reduce((t, i) => t + (i.paid?.amount ?? 0), 0);
  const left = items.filter((i) => !i.paid).length;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex overflow-hidden rounded-lg border border-border" role="tablist" aria-label="Outgoing or incoming">
          {(['out', 'in'] as const).map((d) => (
            <button key={d} type="button" role="tab" aria-selected={tab === d} onClick={() => { setTab(d); setAdding(false); }}
              className={cn('h-8 px-3 text-xs transition-colors', tab === d ? 'bg-navy font-medium text-white' : 'text-muted hover:bg-background')}>
              {WORDS[d].tab}
            </button>
          ))}
        </div>
        <Button size="sm" variant="outline" className="h-8" onClick={() => setAdding(true)}><Plus /> Add</Button>
      </div>
      {items.length > 0 && (
        <div className="rounded-xl bg-background px-4 py-3 text-xs">
          <div className="flex items-baseline justify-between gap-2">
            <p className="text-muted">{w.done} this month</p>
            <p className="text-muted">{left ? `${left} of ${items.length} to go` : 'All done'}</p>
          </div>
          <p className="tabular"><span className="text-lg font-semibold">{formatINR(settled, { whole: true })}</span> <span className="text-muted">of {formatINR(expected, { whole: true })}</span></p>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-border" role="progressbar" aria-label={`${w.done} this month`}
            aria-valuemin={0} aria-valuemax={100} aria-valuenow={expected ? Math.round((settled / expected) * 100) : 0}>
            <div className="h-full rounded-full bg-gain-ink transition-all" style={{ width: `${expected ? (settled / expected) * 100 : 0}%` }} />
          </div>
        </div>
      )}
      {adding && <ItemForm direction={tab} onDone={() => setAdding(false)} />}
      {isLoading && <Skeleton className="h-24 w-full" />}
      {error && <p className="text-xs text-loss-ink" role="alert">{error.message}</p>}
      {data && items.length === 0 && !adding && <p className="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted">{w.empty}</p>}
      {items.length > 0 && <ul className="space-y-2">{items.map((i) => <ItemRow key={i.id} item={i} month={month} />)}</ul>}
    </div>
  );
}
