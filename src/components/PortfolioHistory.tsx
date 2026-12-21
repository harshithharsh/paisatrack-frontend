import { TrendingDown, TrendingUp } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Area, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { PerformancePoint } from '@/lib/api';
import { localDate } from '@/lib/budget';
import { formatINR, formatINRCompact } from '@/lib/format';
import { cn } from '@/lib/utils';

export type Range = '1M' | '6M' | '1Y' | '3Y' | '5Y' | 'Max';
export type Basis = 'financial' | 'all';
const RANGES: { key: Range; months: number | null }[] = [
  { key: '1M', months: 1 }, { key: '6M', months: 6 }, { key: '1Y', months: 12 }, { key: '3Y', months: 36 }, { key: '5Y', months: 60 }, { key: 'Max', months: null },
];

interface Day {
  /** YYYY-MM-DD, local time */
  day: string;
  value: number;
  invested: number | null;
}

/** One point per day: the last sync of each day, for the chosen basis. Days without a value are skipped. */
export function dailyPoints(points: PerformancePoint[], basis: Basis): Day[] {
  const by = new Map<string, Day>();
  for (const p of [...points].sort((a, b) => a.capturedAt.localeCompare(b.capturedAt))) {
    const value = basis === 'all' ? p.totalCurrentValue : p.financialCurrentValue ?? null;
    if (value === null || value === undefined) continue;
    const invested = basis === 'all' ? p.totalInvested : p.financialInvested ?? null;
    by.set(localDate(new Date(p.capturedAt)), { day: localDate(new Date(p.capturedAt)), value, invested });
  }
  return [...by.values()];
}

/** The first day a range covers, counting back from `today`; null for Max. */
export function rangeStart(range: Range, today = localDate()): string | null {
  const months = RANGES.find((r) => r.key === range)!.months;
  if (months === null) return null;
  const [y, m, d] = today.split('-').map(Number);
  const start = new Date(Date.UTC(y, m - 1 - months, d));
  return start.toISOString().slice(0, 10);
}

/**
 * Which ranges show something new: 1M and Max always; a longer range only once the history reaches past
 * the start of the shorter one (otherwise it would draw the same line).
 */
export function enabledRanges(days: Day[], today = localDate()): Set<Range> {
  const first = days[0]?.day;
  const on = new Set<Range>(['1M', 'Max']);
  RANGES.forEach((r, i) => {
    if (i === 0 || r.months === null || !first) return;
    const prevStart = rangeStart(RANGES[i - 1].key, today)!;
    if (first < prevStart) on.add(r.key);
  });
  return on;
}

/** Change from the first to the last point in view. */
export function changeOf(days: Day[]) {
  if (days.length < 2) return null;
  const a = days[0].value;
  const b = days.at(-1)!.value;
  return { amount: b - a, pct: a > 0 ? ((b - a) / a) * 100 : null };
}

const dayLabel = (d: string, withYear: boolean) =>
  new Date(`${d}T00:00:00`).toLocaleDateString('en-IN', withYear ? { day: 'numeric', month: 'short', year: '2-digit' } : { day: 'numeric', month: 'short' });

function HistoryTooltip({ active, payload }: { active?: boolean; payload?: { payload: Day }[] }) {
  const p = active ? payload?.[0]?.payload : undefined;
  if (!p) return null;
  return (
    <div className="rounded-lg border border-border bg-surface px-3 py-2 text-xs shadow-lg">
      <p className="font-semibold text-ink">{new Date(`${p.day}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}</p>
      <p className="mt-1 tabular text-ink">Value {formatINR(p.value, { whole: true })}</p>
      {p.invested !== null && <p className="tabular text-muted">Invested {formatINR(p.invested, { whole: true })}</p>}
    </div>
  );
}

/**
 * Portfolio value over time from this app's own refreshes (one point a day). INDmoney shares no history,
 * so the chart starts at the first refresh and grows from there.
 */
export function PortfolioHistory({ points, today = localDate() }: { points: PerformancePoint[]; today?: string }) {
  const [basis, setBasis] = useState<Basis>('financial');
  const [range, setRange] = useState<Range>('1M');
  const all = useMemo(() => dailyPoints(points, basis), [points, basis]);
  const enabled = enabledRanges(all, today);
  const start = rangeStart(range, today);
  const shown = start ? all.filter((d) => d.day >= start) : all;
  const change = changeOf(shown);
  const up = (change?.amount ?? 0) >= 0;
  const multiYear = new Set(shown.map((d) => d.day.slice(0, 4))).size > 1;
  const data = shown.map((d) => ({ ...d, label: dayLabel(d.day, multiYear) }));
  const hasInvested = data.some((d) => d.invested !== null);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex overflow-hidden rounded-lg border border-border" role="group" aria-label="Range">
            {RANGES.map(({ key }) => {
              const on = enabled.has(key);
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={range === key}
                  disabled={!on}
                  title={on ? undefined : 'Not enough history yet'}
                  onClick={() => setRange(key)}
                  className={cn(
                    'h-8 px-3 text-xs transition-colors',
                    range === key ? 'bg-brand-soft font-medium text-brand-ink' : 'text-muted hover:bg-background',
                    !on && 'cursor-not-allowed opacity-40 hover:bg-transparent',
                  )}
                >
                  {key}
                </button>
              );
            })}
          </div>
          {change && (
            <span className={cn('flex items-center gap-1 text-xs font-medium tabular', up ? 'text-gain-ink' : 'text-loss-ink')}>
              {up ? <TrendingUp className="size-3.5" aria-hidden /> : <TrendingDown className="size-3.5" aria-hidden />}
              {change.pct !== null && `${up ? '+' : '−'}${Math.abs(change.pct).toFixed(1)}%`}
              <span className="text-muted">({up ? '+' : '−'}{formatINRCompact(Math.abs(change.amount))}) in {range === 'Max' ? 'all time' : range}</span>
            </span>
          )}
        </div>
        <div className="flex overflow-hidden rounded-lg border border-border" role="group" aria-label="Assets">
          {(['financial', 'all'] as const).map((b) => (
            <button
              key={b}
              type="button"
              aria-pressed={basis === b}
              onClick={() => setBasis(b)}
              className={cn('h-8 px-3 text-xs transition-colors', basis === b ? 'bg-navy font-medium text-white' : 'text-muted hover:bg-background')}
            >
              {b === 'financial' ? 'Financial assets' : 'All assets'}
            </button>
          ))}
        </div>
      </div>

      {data.length < 2 ? (
        <p className="rounded-lg border border-dashed border-border px-4 py-10 text-center text-sm text-muted">
          Not enough history in this range yet. A point is added every day the portfolio refreshes.
        </p>
      ) : (
        <div className="h-64" role="img" aria-label={`Portfolio value, ${basis === 'financial' ? 'financial assets' : 'all assets'}, ${range}: from ${formatINR(data[0].value, { whole: true })} on ${data[0].label} to ${formatINR(data.at(-1)!.value, { whole: true })} on ${data.at(-1)!.label}`}>
          <ResponsiveContainer>
            <ComposedChart data={data} margin={{ top: 8, right: 12, left: 8, bottom: 0 }}>
              <defs>
                <linearGradient id="historyFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="#10b981" stopOpacity={0.18} />
                  <stop offset="1" stopColor="#10b981" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="var(--color-chart-grid)" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: 'var(--color-muted)' }} tickLine={false} axisLine={false} minTickGap={24} />
              <YAxis tickFormatter={formatINRCompact} tick={{ fontSize: 11, fill: 'var(--color-muted)' }} tickLine={false} axisLine={false} width={64} domain={['auto', 'auto']} />
              <Tooltip content={<HistoryTooltip />} cursor={{ stroke: '#94a3b8', strokeWidth: 1 }} />
              <Area type="monotone" dataKey="value" stroke="#10b981" strokeWidth={2} fill="url(#historyFill)" dot={false} activeDot={{ r: 4, stroke: 'var(--color-surface)', strokeWidth: 2 }} isAnimationActive={false} />
              {hasInvested && (
                <Line type="stepAfter" dataKey="invested" stroke="#94a3b8" strokeWidth={1.5} strokeDasharray="4 4" dot={false} connectNulls isAnimationActive={false} />
              )}
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
