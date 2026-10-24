import { Archive, ChevronDown, ChevronUp, Pencil, Plus, RotateCcw, Target, Trash2 } from 'lucide-react';
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import { GoalForm } from '@/components/GoalForm';
import { GoalMeter, GoalStatusBadge, GOAL_STATUS, paceNote, pctLabel } from '@/components/GoalProgress';
import { LoadError } from '@/components/states';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { useCloseGoal, useDeleteGoal, useGoals, useReopenGoal, useSaveGoal, useToggleGoal } from '@/hooks/usePortfolio';
import type { GoalProgress } from '@/lib/api';
import { formatDate, formatDateTime, formatINR } from '@/lib/format';
import { cn } from '@/lib/utils';

function Stat({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-0.5 text-sm font-medium tabular">{children}</dd>
    </div>
  );
}

/** Brings its content into view when it first appears (e.g. an edit form opened further down the page). */
function ScrollIntoView({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
  }, []);
  return <div ref={ref} className="scroll-mt-20">{children}</div>;
}

function GoalCard({ goal, onEdit, editing = false }: { goal: GoalProgress; onEdit: () => void; editing?: boolean }) {
  const del = useDeleteGoal();
  const close = useCloseGoal();
  const toggle = useToggleGoal();
  const [confirming, setConfirming] = useState(false);
  const note = paceNote(goal);
  const paused = goal.status === 'paused';
  return (
    <Card className={cn(paused && 'bg-background/60', editing && 'ring-2 ring-brand/30')}>
      <CardContent className="space-y-4 pt-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="truncate text-base font-semibold">{goal.name}</h3>
              <GoalStatusBadge status={goal.status} />
            </div>
            <p className="mt-1 text-sm text-muted">Target {formatINR(goal.targetAmount, { whole: true })} by {formatDate(goal.targetDate)}</p>
          </div>
          <div className="flex items-center gap-1">
            <Switch
              checked={goal.enabled}
              onChange={(enabled) => toggle.mutate({ id: goal.id, enabled })}
              label={goal.enabled ? `Switch off ${goal.name}` : `Switch on ${goal.name}`}
              className="mr-2"
            />
            {confirming ? (
              <>
                <span className="mr-1 text-sm text-muted">Delete this goal?</span>
                <Button size="sm" variant="destructive" disabled={del.isPending} onClick={() => del.mutate(goal.id)}>Delete</Button>
                <Button size="sm" variant="ghost" onClick={() => setConfirming(false)}>Keep</Button>
              </>
            ) : (
              <>
                <Button size="icon" variant="ghost" aria-label={`Edit ${goal.name}`} aria-expanded={editing} onClick={onEdit} disabled={editing}><Pencil /></Button>
                <Button size="icon" variant="ghost" aria-label={`Delete ${goal.name}`} onClick={() => setConfirming(true)}><Trash2 /></Button>
              </>
            )}
          </div>
        </div>

        {paused && (
          <p className="rounded-lg border border-dashed border-border px-3 py-2 text-xs text-muted">
            Switched off. This goal isn't shown on the Dashboard and has no pace or monthly target. Switch it on to resume.
          </p>
        )}
        {toggle.error && <p className="text-sm text-loss-ink">{toggle.error.message}</p>}

        <div className={cn(paused && 'opacity-60')}>
          <div className="mb-1.5 flex items-baseline justify-between text-sm">
            <span className="tabular"><span className="font-semibold">{formatINR(goal.currentAmount, { whole: true })}</span> saved</span>
            <span className={cn('font-semibold tabular', GOAL_STATUS[goal.status].text)}>{pctLabel(goal.progressPct)}</span>
          </div>
          <GoalMeter goal={goal} />
          {note && <p className={cn('mt-1.5 text-xs', GOAL_STATUS[goal.status].text)}>{note}</p>}
        </div>

        {goal.status === 'achieved' && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-gain-soft px-4 py-3">
            <p className="text-sm text-gain-ink">
              <span className="font-semibold">Target reached.</span> Close the goal to record it as done and take it off the Dashboard.
            </p>
            <Button size="sm" onClick={() => close.mutate(goal.id)} disabled={close.isPending}>
              <Archive /> {close.isPending ? 'Closing…' : 'Close goal'}
            </Button>
          </div>
        )}
        {close.error && <p className="text-sm text-loss-ink">{close.error.message}</p>}

        <dl className={cn('grid grid-cols-2 gap-4 sm:grid-cols-3', paused && 'opacity-60')}>
          <Stat label="Still needed">{formatINR(goal.remainingAmount, { whole: true })}</Stat>
          <Stat label="Time left">{goal.monthsLeft === null ? '—' : goal.monthsLeft === 0 ? 'Target date passed' : `${goal.monthsLeft} month${goal.monthsLeft === 1 ? '' : 's'}`}</Stat>
          <Stat label="Monthly to reach it">{goal.monthlyNeeded === null ? '—' : formatINR(goal.monthlyNeeded, { whole: true })}</Stat>
        </dl>
        <p className="text-xs text-muted">
          Pace measured from {formatINR(goal.startAmount, { whole: true })} on {formatDate(goal.startDate)}. Monthly amount assumes no returns.
        </p>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-muted">Counts:</span>
          {goal.assetTypes.map((t) => (
            <Badge key={t} variant={goal.missingAssetTypes.includes(t) ? 'warning' : 'neutral'}>{t}</Badge>
          ))}
          {goal.holdings.map((h) => (
            <Badge key={h.key} variant={goal.missingHoldings.includes(h.name) ? 'warning' : 'brand'} title={h.assetType}>{h.name}</Badge>
          ))}
        </div>
        {[...goal.missingAssetTypes, ...goal.missingHoldings].length > 0 && (
          <p className="text-xs text-warn-ink">Not in your latest sync, so counted as ₹0: {[...goal.missingAssetTypes, ...goal.missingHoldings].join(', ')}.</p>
        )}
        {del.error && <p className="text-sm text-loss-ink">{del.error.message}</p>}
      </CardContent>
    </Card>
  );
}

function ClosedGoalRow({ goal }: { goal: GoalProgress }) {
  const reopen = useReopenGoal();
  const del = useDeleteGoal();
  const [confirming, setConfirming] = useState(false);
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 py-3">
      <div className="min-w-0">
        <p className="flex items-center gap-2 font-medium">
          <span className="truncate">{goal.name}</span> <GoalStatusBadge status="closed" />
        </p>
        <p className="mt-0.5 text-sm text-muted tabular">
          {formatINR(goal.closedAmount, { whole: true })} of {formatINR(goal.targetAmount, { whole: true })} ({pctLabel(goal.progressPct)}) · closed {formatDateTime(goal.closedAt)}
        </p>
      </div>
      <div className="flex items-center gap-1">
        {confirming ? (
          <>
            <span className="mr-1 text-sm text-muted">Delete permanently?</span>
            <Button size="sm" variant="destructive" onClick={() => del.mutate(goal.id)} disabled={del.isPending}>Delete</Button>
            <Button size="sm" variant="ghost" onClick={() => setConfirming(false)}>Keep</Button>
          </>
        ) : (
          <>
            <Button size="sm" variant="outline" onClick={() => reopen.mutate(goal.id)} disabled={reopen.isPending}><RotateCcw /> Reopen</Button>
            <Button size="icon" variant="ghost" aria-label={`Delete ${goal.name}`} onClick={() => setConfirming(true)}><Trash2 /></Button>
          </>
        )}
      </div>
    </li>
  );
}

export function GoalsPage() {
  const { data, isLoading, error } = useGoals();
  const save = useSaveGoal();
  const [editing, setEditing] = useState<number | 'new' | null>(null);
  const [showClosed, setShowClosed] = useState(false);

  if (error) return <LoadError error={error} />;
  if (isLoading || !data) return <Skeleton className="h-72 w-full" />;

  const active = data.goals.filter((g) => g.status !== 'closed');
  const closed = data.goals.filter((g) => g.status === 'closed');
  const editingGoal = typeof editing === 'number' ? data.goals.find((g) => g.id === editing) : undefined;
  const close = () => {
    setEditing(null);
    save.reset();
  };

  const formPanel = () => (
    <ScrollIntoView key={editing}>
      <Card className={cn(editingGoal && 'ring-2 ring-brand/30')}>
        <CardHeader>
          <CardTitle>{editingGoal ? `Edit “${editingGoal.name}”` : 'New goal'}</CardTitle>
          <CardDescription>Progress uses the current value of the asset types and holdings you pick.</CardDescription>
        </CardHeader>
        <CardContent>
          <GoalForm
            initial={editingGoal}
            available={data.availableAssetTypes}
            availableHoldings={data.availableHoldings}
            submitting={save.isPending}
            serverError={save.error?.message ?? null}
            onCancel={close}
            onSubmit={(goal) => save.mutate({ id: editingGoal?.id, goal }, { onSuccess: close })}
          />
        </CardContent>
      </Card>
    </ScrollIntoView>
  );

  return (
    <>
      <div className="flex justify-end">
        {editing === null && (
          <Button onClick={() => setEditing('new')}><Plus /> Add goal</Button>
        )}
      </div>

      {data.overlappingAssetTypes.length > 0 && (
        <Alert variant="warning" title="Some investments count toward more than one goal">
          {data.overlappingAssetTypes.join(', ')}: the full value counts toward each goal, so progress across goals can add up to more than you have.
        </Alert>
      )}

      {editing === 'new' && formPanel()}

      {active.length > 0 && (
        <div className="flex flex-wrap gap-2 text-sm">
          {(['on_track', 'behind', 'achieved', 'past_target_date', 'paused'] as const).map((s) => {
            const n = active.filter((g) => g.status === s).length;
            return n ? <span key={s} className="inline-flex items-center gap-1.5"><GoalStatusBadge status={s} /><span className="tabular text-muted">{n}</span></span> : null;
          })}
        </div>
      )}

      {active.length === 0 && editing === null ? (
        <Card className="flex flex-col items-center gap-3 px-6 py-14 text-center">
          <span className="flex size-11 items-center justify-center rounded-full bg-brand-soft text-brand-ink"><Target className="size-5" /></span>
          <div>
            <p className="font-semibold">No goals yet</p>
            <p className="mt-1 max-w-md text-sm text-muted">Set a target amount and date, pick the asset types that count, and track progress with every refresh.</p>
          </div>
          <Button onClick={() => setEditing('new')}><Plus /> {closed.length ? 'Add a goal' : 'Add your first goal'}</Button>
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {active.map((g) => (
            <Fragment key={g.id}>
              <GoalCard goal={g} onEdit={() => setEditing(g.id)} editing={editing === g.id} />
              {/* The edit form opens right below the goal being edited, across the full row. */}
              {editing === g.id && <div className="lg:col-span-2">{formPanel()}</div>}
            </Fragment>
          ))}
        </div>
      )}

      {closed.length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <button type="button" onClick={() => setShowClosed((v) => !v)} aria-expanded={showClosed} className="flex items-center gap-1 text-left">
              <CardTitle>Closed goals ({closed.length})</CardTitle>
              {showClosed ? <ChevronUp className="size-4 text-muted" /> : <ChevronDown className="size-4 text-muted" />}
            </button>
            <CardDescription>Achieved goals you've closed. Amounts are frozen at the time of closing.</CardDescription>
          </CardHeader>
          {showClosed && (
            <CardContent>
              <ul className="divide-y divide-border">{closed.map((g) => <ClosedGoalRow key={g.id} goal={g} />)}</ul>
            </CardContent>
          )}
        </Card>
      )}
    </>
  );
}
