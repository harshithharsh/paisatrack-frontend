import { Archive, ArrowDown, ArrowUp, ArrowUpDown, CalendarClock, Check, ChevronLeft, ChevronRight, CircleCheck, GripVertical, Pencil, Plus, RotateCcw, Target, Trash2, Wallet } from 'lucide-react';
import { useState } from 'react';
import { GoalForm } from '@/components/GoalForm';
import { GoalMeter, GoalStatusBadge, GOAL_STATUS, paceNote, pctLabel } from '@/components/GoalProgress';
import { LoadError } from '@/components/states';
import { Tile } from '@/components/SummaryCards';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { IconButton } from '@/components/ui/icon-button';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { useCloseGoal, useDeleteGoal, useGoals, useReopenGoal, useReorderGoals, useSaveGoal, useToggleGoal } from '@/hooks/usePortfolio';
import type { GoalProgress, GoalsResponse } from '@/lib/api';
import { formatDate, formatDateTime, formatINR, formatINRCompact } from '@/lib/format';
import { playGoalChime, primeSound } from '@/lib/sound';
import { cn } from '@/lib/utils';

/** Short money for tiles: ₹92K, ₹1.5L. */
const short = (n: number) => formatINRCompact(n).replace('.0K', 'K').replace('.0L', 'L').replace('.0Cr', 'Cr');
const monthYear = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });

/** Arrange mode: the same tile, kept simple, to drag or move with the arrows. */
function ArrangeTile({ goal, index, count, onMove, dragging, onDragStart, onDragEnter, onDragEnd }: {
  goal: GoalProgress; index: number; count: number; onMove: (to: number) => void;
  dragging: boolean; onDragStart: () => void; onDragEnter: () => void; onDragEnd: () => void;
}) {
  return (
    <li
      draggable
      onDragStart={(e) => { e.dataTransfer.effectAllowed = 'move'; onDragStart(); }}
      onDragEnter={onDragEnter}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => e.preventDefault()}
      onDragEnd={onDragEnd}
      className={cn('flex cursor-grab items-center gap-2 rounded-xl border border-dashed border-border bg-surface px-2 py-2.5 active:cursor-grabbing', dragging && 'opacity-40')}
    >
      <GripVertical className="size-4 shrink-0 text-muted" aria-hidden />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{goal.name}</span>
        <span className="block truncate text-xs text-muted tabular">{short(goal.targetAmount)} · {monthYear(goal.targetDate)}</span>
      </span>
      <IconButton label={`Move ${goal.name} up`} icon={<ArrowUp />} variant="ghost" className="size-7 text-muted" disabled={index === 0} onClick={() => onMove(index - 1)} />
      <IconButton label={`Move ${goal.name} down`} icon={<ArrowDown />} variant="ghost" className="size-7 text-muted" disabled={index === count - 1} onClick={() => onMove(index + 1)} />
    </li>
  );
}

/** A goal as a tile, like an asset class on Investments: open it with its title; switch, edit and delete in the corner. */
function GoalTile({ goal, onOpen, onEdit, onDelete }: { goal: GoalProgress; onOpen: () => void; onEdit: () => void; onDelete: () => void }) {
  const toggle = useToggleGoal();
  const paused = goal.status === 'paused';
  const payoff = goal.kind === 'payoff';
  return (
    <li className={cn('flex flex-col gap-1.5 rounded-xl border border-border bg-surface px-3 py-2.5', paused && 'bg-background/60')}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <button
            type="button"
            onClick={onOpen}
            aria-label={`Open ${goal.name}`}
            title={`Open ${goal.name}`}
            className="group/open -mx-1 flex max-w-full items-center gap-0.5 rounded-md px-1 text-left text-sm font-medium hover:text-brand-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
          >
            <span className="truncate">{goal.name}</span>
            <ChevronRight className="size-4 shrink-0 text-muted transition-transform group-hover/open:translate-x-0.5 group-hover/open:text-brand-ink" aria-hidden />
          </button>
          <p className="truncate text-xs text-muted tabular">
            {payoff ? 'Pay off' : goal.kind === 'receive' ? 'Receive' : 'Target'} {short(goal.targetAmount)} · {monthYear(goal.targetDate)}
          </p>
        </div>
        <span className="flex shrink-0 items-center">
          <Switch
            checked={goal.enabled}
            onChange={(enabled) => toggle.mutate({ id: goal.id, enabled })}
            label={goal.enabled ? `Switch off ${goal.name}` : `Switch on ${goal.name}`}
            className="mr-1"
          />
          <IconButton label={`Edit ${goal.name}`} icon={<Pencil />} variant="ghost" className="size-7 text-muted" onClick={onEdit} />
          <IconButton label={`Delete ${goal.name}`} icon={<Trash2 />} variant="ghost" className="size-7 text-muted hover:text-loss-ink" onClick={onDelete} />
        </span>
      </div>
      <div className={cn('flex items-center justify-between gap-2', paused && 'opacity-60')}>
        <GoalStatusBadge status={goal.status} />
        <span className={cn('text-lg font-semibold leading-tight tabular', GOAL_STATUS[goal.status].text)}>{pctLabel(goal.progressPct)}</span>
      </div>
      <div className={cn(paused && 'opacity-60')}><GoalMeter goal={goal} size="sm" /></div>
      <p className={cn('flex justify-between gap-2 whitespace-nowrap text-xs text-muted tabular', paused && 'opacity-60')}>
        <span className="truncate">{goal.currentAmount === null ? '—' : short(goal.currentAmount)} of {short(goal.targetAmount)} {payoff ? 'paid' : goal.kind === 'receive' ? 'received' : 'saved'}</span>
        {goal.monthlyNeeded !== null && <span className="shrink-0 text-ink">{short(goal.monthlyNeeded)}/mo</span>}
      </p>
    </li>
  );
}

function Stat({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-border px-3 py-2">
      <dt className="text-[0.6875rem] text-muted">{label}</dt>
      <dd className="text-sm font-semibold tabular">{children}</dd>
    </div>
  );
}

/** A pay-off goal's linked Budget lines: does the planned EMI cover what the goal needs each month? */
function BudgetLink({ goal }: { goal: GoalProgress }) {
  const b = goal.budget!;
  const needed = goal.monthlyNeeded;
  const gap = needed === null ? null : Math.round(b.planned - needed);
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-2 rounded-lg border border-border px-3 py-2 text-sm">
      <span>
        Budget <span className="font-semibold tabular">{formatINR(b.planned, { whole: true })}</span>/mo
        <span className="text-muted"> · {b.lines.map((l) => l.name).join(', ')} · {formatINR(b.paidThisMonth, { whole: true })} paid this month</span>
      </span>
      {gap !== null && (
        <span className={cn('text-xs font-medium tabular', gap >= 0 ? 'text-gain-ink' : 'text-loss-ink')}>
          {gap >= 0 ? `Covers it (+${formatINR(gap, { whole: true })})` : `${formatINR(-gap, { whole: true })}/mo short`}
        </span>
      )}
    </div>
  );
}

/** A receive goal month by month: what was due and what came in. Months that haven't come yet are left blank. */
function ReceiveSchedule({ goal }: { goal: GoalProgress }) {
  const rows = goal.schedule!;
  const label = (m: string) => new Date(`${m}-01T00:00:00`).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
  return (
    <div className="overflow-hidden rounded-lg border border-border">
      <table className="w-full text-sm" aria-label="Month by month">
        <thead className="bg-background shadow-[inset_0_-1px_0_var(--color-border)]">
          <tr className="text-xs font-semibold text-ink">
            <th scope="col" className="px-3 py-2 text-left">Month</th>
            <th scope="col" className="px-3 py-2 text-right">Due</th>
            <th scope="col" className="px-3 py-2 text-right">Received</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {rows.map((r) => (
            <tr key={r.month} className={cn(r.received === null && 'text-muted')}>
              <td className="px-3 py-1.5">{label(r.month)}</td>
              <td className="px-3 py-1.5 text-right tabular">{formatINR(r.planned, { whole: true })}</td>
              <td className={cn('px-3 py-1.5 text-right font-medium tabular', r.received !== null && (r.received >= r.planned ? 'text-gain-ink' : r.received > 0 ? 'text-warn-ink' : 'text-loss-ink'))}>
                {r.received === null ? '' : formatINR(r.received, { whole: true })}
              </td>
            </tr>
          ))}
          <tr className="bg-background/60 font-semibold">
            <td className="px-3 py-1.5 text-xs uppercase tracking-wide text-muted">Total</td>
            <td className="px-3 py-1.5 text-right tabular">{formatINR(goal.targetAmount, { whole: true })}</td>
            <td className="px-3 py-1.5 text-right tabular">{formatINR(goal.currentAmount, { whole: true })}</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

/** One goal opened in place of the tiles: the numbers, what counts toward it, and its budget link. */
function GoalDetail({ goal, onBack, onEdit }: { goal: GoalProgress; onBack: () => void; onEdit: () => void }) {
  const close = useCloseGoal();
  const payoff = goal.kind === 'payoff';
  const receive = goal.kind === 'receive';
  const note = paceNote(goal);
  return (
    <>
      <CardHeader className="flex-row items-center justify-between gap-3 border-b border-border py-3">
        <div className="min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label={`Back to goals from ${goal.name}`}
            className="-mx-1 flex items-center gap-0.5 rounded-md px-1 text-sm font-semibold hover:text-brand-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
          >
            <ChevronLeft className="size-4 text-muted" aria-hidden /> {goal.name}
          </button>
          <p className="ml-4 text-xs text-muted tabular">
            {payoff ? 'Pay off' : receive ? 'Receive' : 'Target'} {formatINR(goal.targetAmount, { whole: true })} by {formatDate(goal.targetDate)}
          </p>
        </div>
        <span className="flex items-center gap-2">
          <GoalStatusBadge status={goal.status} />
          <IconButton label={`Edit ${goal.name}`} icon={<Pencil />} variant="outline" className="size-8" onClick={onEdit} />
        </span>
      </CardHeader>
      <CardContent className="space-y-4 pt-4 lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
        <div>
          <div className="mb-1.5 flex items-baseline justify-between text-sm">
            <span className="tabular"><span className="font-semibold">{formatINR(goal.currentAmount, { whole: true })}</span> {payoff ? 'paid off' : receive ? 'received' : 'saved'}</span>
            <span className={cn('font-semibold tabular', GOAL_STATUS[goal.status].text)}>{pctLabel(goal.progressPct)}</span>
          </div>
          <GoalMeter goal={goal} />
          {note && <p className={cn('mt-1.5 text-xs', GOAL_STATUS[goal.status].text)}>{note}</p>}
        </div>

        {goal.status === 'achieved' && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-gain-soft px-3 py-2">
            <p className="text-sm font-medium text-gain-ink">Target reached.</p>
            <Button
              size="sm"
              disabled={close.isPending}
              onClick={() => {
                primeSound();
                // The chime plays only once the goal is really closed, not when closing is refused.
                close.mutate(goal.id, { onSuccess: playGoalChime });
              }}
            ><Archive /> {close.isPending ? 'Closing…' : 'Close goal'}</Button>
          </div>
        )}
        {close.error && <p className="text-sm text-loss-ink">{close.error.message}</p>}

        <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          <Stat label={payoff ? 'Still owed' : receive ? 'Still to come' : 'Still needed'}>{formatINR(goal.remainingAmount, { whole: true })}</Stat>
          <Stat label="Time left">{goal.monthsLeft === null ? '—' : goal.monthsLeft === 0 ? 'Date passed' : `${goal.monthsLeft} month${goal.monthsLeft === 1 ? '' : 's'}`}</Stat>
          <Stat label={receive ? 'Each month' : 'Monthly needed'}>{goal.monthlyNeeded === null ? '—' : formatINR(goal.monthlyNeeded, { whole: true })}</Stat>
        </dl>
        {payoff && goal.budget && <BudgetLink goal={goal} />}
        {receive && goal.schedule && <ReceiveSchedule goal={goal} />}

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-muted">{payoff ? 'Debts:' : receive ? 'Budget line:' : 'Counts:'}</span>
          {receive && goal.budget?.lines.map((l) => <Badge key={l.id} variant="neutral">{l.name}</Badge>)}
          {goal.liabilities.map((l) => <Badge key={l.key} variant={goal.missingLiabilities.includes(l.name) ? 'warning' : 'neutral'}>{l.name}</Badge>)}
          {goal.assetTypes.map((t) => <Badge key={t} variant={goal.missingAssetTypes.includes(t) ? 'warning' : 'neutral'}>{t}</Badge>)}
          {goal.holdings.map((h) => <Badge key={h.key} variant={goal.missingHoldings.includes(h.name) ? 'warning' : 'brand'} title={h.assetType}>{h.name}</Badge>)}
        </div>
        {goal.missingLiabilities.length > 0 && <p className="text-xs text-warn-ink">Counted as cleared: {goal.missingLiabilities.join(', ')}.</p>}
        {[...goal.missingAssetTypes, ...goal.missingHoldings].length > 0 && (
          <p className="text-xs text-warn-ink">Not in the latest sync (₹0): {[...goal.missingAssetTypes, ...goal.missingHoldings].join(', ')}.</p>
        )}
      </CardContent>
    </>
  );
}

function ClosedGoalRow({ goal }: { goal: GoalProgress }) {
  const reopen = useReopenGoal();
  const del = useDeleteGoal();
  const [confirming, setConfirming] = useState(false);
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 py-2.5">
      <div className="min-w-0">
        <p className="truncate text-sm font-medium">{goal.name}</p>
        <p className="text-xs text-muted tabular">
          {formatINR(goal.closedAmount, { whole: true })} of {formatINR(goal.targetAmount, { whole: true })} ({pctLabel(goal.progressPct)}) · closed {formatDateTime(goal.closedAt)}
        </p>
      </div>
      <div className="flex items-center gap-1">
        {confirming ? (
          <>
            <Button size="sm" variant="destructive" onClick={() => del.mutate(goal.id)} disabled={del.isPending}>Delete</Button>
            <Button size="sm" variant="ghost" onClick={() => setConfirming(false)}>Keep</Button>
          </>
        ) : (
          <>
            <Button size="sm" variant="outline" onClick={() => reopen.mutate(goal.id)} disabled={reopen.isPending}><RotateCcw /> Reopen</Button>
            <IconButton label={`Delete ${goal.name}`} icon={<Trash2 />} variant="ghost" className="size-8" onClick={() => setConfirming(true)} />
          </>
        )}
      </div>
    </li>
  );
}

function DeleteGoalDialog({ goal, onClose }: { goal: GoalProgress; onClose: () => void }) {
  const del = useDeleteGoal();
  return (
    <Dialog title={`Delete “${goal.name}”?`} onClose={onClose} className="max-w-md">
      <p className="text-sm text-muted">This removes the goal for good. To keep a record instead, close it once it is reached.</p>
      {del.error && <p className="mt-2 text-sm text-loss-ink" role="alert">{del.error.message}</p>}
      <div className="mt-4 flex justify-end gap-2 border-t border-border pt-3">
        <Button size="sm" variant="outline" onClick={onClose}>Cancel</Button>
        <Button size="sm" variant="destructive" disabled={del.isPending} onClick={() => del.mutate(goal.id, { onSuccess: onClose })}>
          {del.isPending ? 'Deleting…' : 'Delete'}
        </Button>
      </div>
    </Dialog>
  );
}

function GoalFormDialog({ data, goal, onClose }: { data: GoalsResponse; goal?: GoalProgress; onClose: () => void }) {
  const save = useSaveGoal();
  return (
    <Dialog title={goal ? `Edit “${goal.name}”` : 'New goal'} onClose={onClose} className="max-w-3xl">
      <GoalForm
        initial={goal}
        available={data.availableAssetTypes}
        availableHoldings={data.availableHoldings}
        availableLiabilities={data.availableLiabilities}
        availableBudgetLines={data.availableBudgetLines}
        submitting={save.isPending}
        serverError={save.error?.message ?? null}
        onCancel={onClose}
        onSubmit={(g) => save.mutate({ id: goal?.id, goal: g }, { onSuccess: onClose })}
      />
    </Dialog>
  );
}

/** Goals laid out like Investments: four summary tiles, a tile per goal (open it for detail), add and edit in dialogs. */
export function GoalsPage() {
  const { data, isLoading, error } = useGoals();
  const [open, setOpen] = useState<number | null>(null);
  const [form, setForm] = useState<{ id?: number } | null>(null);
  const [removing, setRemoving] = useState<GoalProgress | null>(null);
  const [showClosed, setShowClosed] = useState(false);
  const [arranging, setArranging] = useState(false);
  const [dragId, setDragId] = useState<number | null>(null);
  /** While dragging: the order on screen, saved once when the goal is dropped. */
  const [draft, setDraft] = useState<number[] | null>(null);
  const reorder = useReorderGoals();

  if (error) return <LoadError error={error} />;
  if (isLoading || !data) return <Skeleton className="h-72 w-full" />;

  const active = data.goals.filter((g) => g.status !== 'closed');
  const closed = data.goals.filter((g) => g.status === 'closed');
  const save = (ids: number[]) => reorder.mutate([...ids, ...closed.map((g) => g.id)]); // closed goals keep their place, after
  /** One goal moved to a new place in a list of ids. */
  const moved = (ids: number[], id: number, to: number) => {
    const from = ids.indexOf(id);
    if (from < 0 || to < 0 || to >= ids.length || from === to) return null;
    const next = [...ids];
    next.splice(to, 0, ...next.splice(from, 1));
    return next;
  };
  const shown = draft ? draft.map((id) => active.find((g) => g.id === id)!).filter(Boolean) : active;
  const move = (id: number, to: number) => {
    const next = moved(active.map((g) => g.id), id, to);
    if (next) save(next);
  };
  const endDrag = () => {
    if (draft && draft.some((id, i) => id !== active[i]?.id)) save(draft);
    setDraft(null);
    setDragId(null);
  };
  const tracked = active.filter((g) => g.enabled);
  const onTrack = tracked.filter((g) => g.status === 'on_track' || g.status === 'achieved').length;
  const behind = tracked.filter((g) => g.status === 'behind' || g.status === 'past_target_date').length;
  const sum = (xs: (number | null)[]) => xs.reduce<number>((a, x) => a + (x ?? 0), 0);
  const opened = active.find((g) => g.id === open) ?? null;
  const formGoal = form?.id !== undefined ? data.goals.find((g) => g.id === form.id) : undefined;

  return (
    // On large screens the page fills the window above the footer; the goals card scrolls inside.
    <div className="space-y-4 lg:flex lg:min-h-0 lg:flex-1 lg:basis-0 lg:flex-col lg:gap-3 lg:space-y-0">
      <div className="grid shrink-0 grid-cols-2 gap-3 md:grid-cols-4">
        <Tile icon={<Target />} label="Goals" sub={`${onTrack} on track · ${behind} behind`}>{tracked.length} active</Tile>
        <Tile icon={<CalendarClock />} label="Total target" tone="blue">{formatINR(sum(tracked.map((g) => g.targetAmount)), { whole: true })}</Tile>
        <Tile icon={<Wallet />} label="Saved or paid off" tone="blue">{formatINR(sum(tracked.map((g) => g.currentAmount)), { whole: true })}</Tile>
        <Tile icon={<CircleCheck />} label="Needed each month" tone="gold">{formatINR(sum(tracked.map((g) => g.monthlyNeeded)), { whole: true })}</Tile>
      </div>

      {data.overlappingAssetTypes.length > 0 && (
        <Alert variant="warning" title={`${data.overlappingAssetTypes.join(', ')} count toward more than one goal`} />
      )}

      <Card className="min-w-0 lg:flex lg:min-h-0 lg:flex-1 lg:flex-col">
        {opened ? (
          <GoalDetail goal={opened} onBack={() => setOpen(null)} onEdit={() => setForm({ id: opened.id })} />
        ) : (
          <>
            <CardHeader className="flex-row items-center justify-between gap-3 border-b border-border py-3">
              <CardTitle>{showClosed ? `Closed goals (${closed.length})` : 'Goals'}</CardTitle>
              <span className="flex items-center gap-2">
                {!showClosed && active.length > 1 && (
                  <Button size="sm" variant={arranging ? 'default' : 'ghost'} className="h-7" aria-pressed={arranging} onClick={() => setArranging((v) => !v)}>
                    {arranging ? <><Check /> Done</> : <><ArrowUpDown /> Arrange</>}
                  </Button>
                )}
                {closed.length > 0 && !arranging && (
                  <Button size="sm" variant="ghost" className="h-7" aria-pressed={showClosed} onClick={() => setShowClosed((v) => !v)}>
                    {showClosed ? 'Show active' : `Closed (${closed.length})`}
                  </Button>
                )}
                {!arranging && <IconButton label="Add goal" icon={<Plus />} variant="outline" className="size-8" onClick={() => setForm({})} />}
              </span>
            </CardHeader>
            <CardContent className="pt-3 lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
              {showClosed ? (
                <ul className="divide-y divide-border">{closed.map((g) => <ClosedGoalRow key={g.id} goal={g} />)}</ul>
              ) : active.length === 0 ? (
                <div className="flex flex-col items-center gap-3 py-12 text-center">
                  <span className="flex size-11 items-center justify-center rounded-full bg-brand-soft text-brand-ink"><Target className="size-5" /></span>
                  <p className="font-semibold">No goals yet</p>
                  <Button onClick={() => setForm({})}><Plus /> Add a goal</Button>
                </div>
              ) : arranging ? (
                <>
                  <p className="mb-2 text-xs text-muted">Drag goals, or use the arrows, to put them in the order you want. It's saved as you go.</p>
                  {reorder.isError && <Alert variant="error" className="mb-2" title="Couldn't save the new order">Your goals are back in their saved order. Try again.</Alert>}
                  <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3" aria-label="Arrange goals">
                    {shown.map((g, i) => (
                      <ArrangeTile
                        key={g.id} goal={g} index={i} count={shown.length} onMove={(to) => move(g.id, to)}
                        dragging={dragId === g.id}
                        onDragStart={() => { setDragId(g.id); setDraft(active.map((x) => x.id)); }}
                        onDragEnter={() => {
                          if (dragId === null || dragId === g.id || !draft) return;
                          const next = moved(draft, dragId, i);
                          if (next) setDraft(next);
                        }}
                        onDragEnd={endDrag}
                      />
                    ))}
                  </ul>
                </>
              ) : (
                <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" aria-label="Goals">
                  {active.map((g) => (
                    <GoalTile key={g.id} goal={g} onOpen={() => setOpen(g.id)} onEdit={() => setForm({ id: g.id })} onDelete={() => setRemoving(g)} />
                  ))}
                </ul>
              )}
            </CardContent>
          </>
        )}
      </Card>

      {form && <GoalFormDialog data={data} goal={formGoal} onClose={() => setForm(null)} />}
      {removing && <DeleteGoalDialog goal={removing} onClose={() => setRemoving(null)} />}
    </div>
  );
}
