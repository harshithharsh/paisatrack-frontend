import { AlertTriangle, Archive, CheckCircle2, CircleDashed, PauseCircle, TrendingDown, TrendingUp } from 'lucide-react';
import type { GoalProgress, GoalStatus } from '@/lib/api';
import { formatDate, formatINR, formatINRCompact } from '@/lib/format';
import { cn } from '@/lib/utils';

/** Status always carries an icon and a label, never colour alone. */
export const GOAL_STATUS: Record<GoalStatus, { label: string; icon: typeof TrendingUp; text: string; fill: string; badge: string; hint: string }> = {
  on_track: { label: 'On track', icon: TrendingUp, text: 'text-brand-ink', fill: 'bg-brand', badge: 'bg-brand-soft text-brand-ink',
    hint: 'At or ahead of where a steady pace from your start amount would be today.' },
  behind: { label: 'Behind', icon: TrendingDown, text: 'text-warn-ink', fill: 'bg-warn', badge: 'bg-warn-soft text-warn-ink',
    hint: 'Below where a steady pace from your start amount would be today.' },
  achieved: { label: 'Achieved', icon: CheckCircle2, text: 'text-gain-ink', fill: 'bg-gain', badge: 'bg-gain-soft text-gain-ink',
    hint: 'Target reached. You can close this goal.' },
  past_target_date: { label: 'Past target date', icon: AlertTriangle, text: 'text-loss-ink', fill: 'bg-loss', badge: 'bg-loss-soft text-loss-ink',
    hint: 'The target date has passed before the target was reached.' },
  closed: { label: 'Closed', icon: Archive, text: 'text-muted', fill: 'bg-slate-400', badge: 'bg-background text-muted',
    hint: 'Closed after being achieved; the amount is frozen.' },
  paused: { label: 'Paused', icon: PauseCircle, text: 'text-muted', fill: 'bg-slate-400', badge: 'bg-background text-muted ring-1 ring-inset ring-border',
    hint: 'Switched off: not tracked on the Dashboard. Switch it on to resume.' },
  no_data: { label: 'No data yet', icon: CircleDashed, text: 'text-muted', fill: 'bg-border', badge: 'bg-background text-muted',
    hint: 'Refresh your INDmoney data to see progress.' },
};

export function GoalStatusBadge({ status }: { status: GoalStatus }) {
  const s = GOAL_STATUS[status];
  const Icon = s.icon;
  return (
    <span title={s.hint} className={cn('inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium', s.badge)}>
      <Icon className="size-3.5" /> {s.label}
    </span>
  );
}

export const pctLabel = (p: number | null) => {
  if (p === null) return '—';
  // Rounded down so a goal never looks further along than it is, but non-zero progress never shows as 0%.
  if (p > 0 && p < 0.1) return '<0.1%';
  return `${Math.floor(Math.min(p, 999) * 10) / 10}%`;
};

const showsPace = (g: GoalProgress) => (g.status === 'on_track' || g.status === 'behind') && g.expectedPct !== null;

/** Progress meter with a marker at where a steady pace would put you today. */
export function GoalMeter({ goal, size = 'md' }: { goal: GoalProgress; size?: 'sm' | 'md' }) {
  const s = GOAL_STATUS[goal.status];
  const pct = Math.min(goal.progressPct ?? 0, 100);
  const expected = showsPace(goal) ? Math.min(goal.expectedPct!, 100) : null;
  return (
    <div className="relative">
      <div
        role="meter"
        aria-label={`${goal.name} progress`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(pct)}
        aria-valuetext={`${pctLabel(goal.progressPct)}: ${formatINR(goal.currentAmount, { whole: true })} of ${formatINR(goal.targetAmount, { whole: true })}${expected !== null ? `; expected by now ${pctLabel(goal.expectedPct)}` : ''}`}
        className={cn('w-full overflow-hidden rounded-full bg-background ring-1 ring-inset ring-border', size === 'sm' ? 'h-2' : 'h-3')}
      >
        <div className={cn('h-full rounded-full transition-[width] duration-500', s.fill)} style={{ width: `${pct}%`, minWidth: pct > 0 ? 4 : 0 }} />
      </div>
      {expected !== null && (
        <span
          data-testid="expected-marker"
          title={`Expected by now: ${pctLabel(goal.expectedPct)}`}
          className={cn('absolute top-1/2 w-0.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-ink', size === 'sm' ? 'h-3.5' : 'h-5')}
          style={{ left: `${expected}%` }}
        />
      )}
    </div>
  );
}

/** One line under the meter explaining the status in numbers. */
export function paceNote(g: GoalProgress): string | null {
  if (g.status === 'behind' && g.shortfall) return `${formatINR(g.shortfall, { whole: true })} behind plan (expected ${pctLabel(g.expectedPct)} by now)`;
  if (g.status === 'on_track' && g.expectedAmount !== null && g.currentAmount !== null && g.currentAmount > g.expectedAmount + 1) {
    return `${formatINR(g.currentAmount - g.expectedAmount, { whole: true })} ahead of plan`;
  }
  if (g.status === 'past_target_date' && g.remainingAmount) return `${formatINR(g.remainingAmount, { whole: true })} short at the target date`;
  return null;
}

/** Compact goal list for the Dashboard: one meter per goal. */
/** Short money for a narrow column: ₹92K, ₹1.5L, ₹80L. */
const short = (n: number) => formatINRCompact(n).replace('.0K', 'K').replace('.0L', 'L').replace('.0Cr', 'Cr');
const monthYear = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });

export function GoalsChart({ goals, compact = false }: {
  goals: GoalProgress[];
  /** One short line of detail per goal, for a narrow card (the full detail stays in the tooltip). */
  compact?: boolean;
}) {
  if (compact) {
    return (
      <ul className="space-y-3" aria-label="Goal progress">
        {goals.map((g) => (
          <li
            key={g.id}
            title={`${g.name}: ${formatINR(g.currentAmount)} of ${formatINR(g.targetAmount)} by ${formatDate(g.targetDate)}${g.monthlyNeeded ? ` · ${formatINR(g.monthlyNeeded, { whole: true })}/month needed` : ''}${paceNote(g) ? ` · ${paceNote(g)}` : ''}`}
          >
            <div className="mb-1 flex items-center justify-between gap-2">
              <span className="flex min-w-0 items-center gap-1.5">
                <span className="truncate text-sm font-medium">{g.name}</span>
                <GoalStatusBadge status={g.status} />
              </span>
              <span className={cn('shrink-0 text-sm font-semibold tabular', GOAL_STATUS[g.status].text)}>{pctLabel(g.progressPct)}</span>
            </div>
            <GoalMeter goal={g} size="sm" />
            <div className="mt-1 flex justify-between gap-2 whitespace-nowrap text-xs text-muted tabular">
              <span className="truncate">
                {g.currentAmount === null ? '—' : short(g.currentAmount)} of {short(g.targetAmount)} · {monthYear(g.targetDate)}
              </span>
              {g.monthlyNeeded !== null && <span className="shrink-0 text-ink">{short(g.monthlyNeeded)}/mo</span>}
            </div>
          </li>
        ))}
      </ul>
    );
  }
  return (
    <ul className="space-y-4" aria-label="Goal progress">
      {goals.map((g) => {
        const note = paceNote(g);
        return (
          <li
            key={g.id}
            title={`${g.name}: ${formatINR(g.currentAmount)} of ${formatINR(g.targetAmount)} by ${formatDate(g.targetDate)}${g.monthlyNeeded ? ` · ${formatINR(g.monthlyNeeded, { whole: true })}/month needed` : ''}`}
          >
            <div className="mb-1.5 flex items-baseline justify-between gap-3">
              <span className="flex min-w-0 items-center gap-2">
                <span className="truncate text-sm font-medium">{g.name}</span>
                <GoalStatusBadge status={g.status} />
              </span>
              <span className={cn('shrink-0 text-sm font-semibold tabular', GOAL_STATUS[g.status].text)}>{pctLabel(g.progressPct)}</span>
            </div>
            <GoalMeter goal={g} size="sm" />
            <div className="mt-1.5 flex flex-wrap justify-between gap-x-3 text-xs text-muted">
              <span className="tabular">
                {g.currentAmount === null ? 'Unavailable' : formatINRCompact(g.currentAmount)} of {formatINRCompact(g.targetAmount)}
              </span>
              <span>
                by {formatDate(g.targetDate)}
                {g.monthlyNeeded !== null && <> · <span className="tabular text-ink">{formatINR(g.monthlyNeeded, { whole: true })}/mo</span> needed</>}
              </span>
            </div>
            {note && <p className={cn('mt-0.5 text-xs', GOAL_STATUS[g.status].text)}>{note}</p>}
            {g.status === 'achieved' && <p className="mt-0.5 text-xs text-gain-ink">Target reached. Close it on the Goals page.</p>}
          </li>
        );
      })}
    </ul>
  );
}
