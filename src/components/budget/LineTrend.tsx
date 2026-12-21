import { useState } from 'react';
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Skeleton } from '@/components/ui/skeleton';
import { useBudgetLineHistory } from '@/hooks/usePortfolio';
import type { BudgetKind, BudgetLineHistory } from '@/lib/api';
import { shiftMonth } from '@/lib/budget';
import { formatINR, formatINRCompact } from '@/lib/format';
import { cn } from '@/lib/utils';

type Mode = 'month' | 'year';
interface Point {
  key: string;
  label: string;
  /** Full label for the tooltip, e.g. "October 2026" or "2026". */
  title: string;
  amount: number;
  count: number;
}

const monthShort = (m: string) => new Date(`${m}-01T00:00:00`).toLocaleDateString('en-IN', { month: 'short' });
const monthLong = (m: string) => new Date(`${m}-01T00:00:00`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });

/** The 12 months ending at `end`, with ₹0 for months that have nothing recorded. */
export function monthSeries(history: BudgetLineHistory['months'], end: string, count = 12): Point[] {
  const by = new Map(history.map((h) => [h.month, h]));
  return Array.from({ length: count }, (_, i) => {
    const m = shiftMonth(end, i - count + 1);
    const h = by.get(m);
    // Show the year under January, and on the first point so the range is never ambiguous.
    const label = i === 0 || m.endsWith('-01') ? `${monthShort(m)} ${m.slice(2, 4)}` : monthShort(m);
    return { key: m, label, title: monthLong(m), amount: h?.amount ?? 0, count: h?.count ?? 0 };
  });
}

/** One point per year, from the first year with anything recorded to the year of `end`. */
export function yearSeries(history: BudgetLineHistory['months'], end: string): Point[] {
  const last = Number(end.slice(0, 4));
  const first = history.length ? Math.min(Number(history[0].month.slice(0, 4)), last) : last;
  return Array.from({ length: last - first + 1 }, (_, i) => {
    const y = String(first + i);
    const rows = history.filter((h) => h.month.startsWith(`${y}-`));
    return {
      key: y, label: y, title: y,
      amount: Math.round(rows.reduce((a, h) => a + h.amount, 0) * 100) / 100,
      count: rows.reduce((a, h) => a + h.count, 0),
    };
  });
}

function TrendTooltip({ active, payload, planned, kind }: { active?: boolean; payload?: { payload: Point }[]; planned: number; kind: BudgetKind }) {
  const p = active ? payload?.[0]?.payload : undefined;
  if (!p) return null;
  const diff = p.amount - planned;
  const worse = kind === 'expense' ? diff > 0 : diff < 0;
  return (
    <div className="rounded-lg border border-border bg-surface px-3 py-2 text-xs shadow-lg">
      <p className="font-semibold text-ink">{p.title}</p>
      <p className="mt-1 tabular text-ink">{formatINR(p.amount, { whole: true })} · {p.count} transaction{p.count === 1 ? '' : 's'}</p>
      {planned > 0 && (
        <p className={cn('tabular', diff === 0 ? 'text-muted' : worse ? 'text-loss-ink' : 'text-gain-ink')}>
          {diff === 0 ? 'On plan' : `${formatINR(Math.abs(diff), { whole: true })} ${diff > 0 ? 'above' : 'below'} plan of ${formatINR(planned, { whole: true })}`}
        </p>
      )}
    </div>
  );
}

/** A plan line over time: what was recorded each month (or year), against the planned amount. */
export function LineTrend({ itemId, name, kind, month }: { itemId: number; name: string; kind: BudgetKind; month: string }) {
  const { data, isLoading, error } = useBudgetLineHistory(itemId);
  const [mode, setMode] = useState<Mode>('month');
  if (isLoading) return <Skeleton className="h-44 w-full" />;
  if (error || !data) return null;

  const points = mode === 'month' ? monthSeries(data.months, month) : yearSeries(data.months, month);
  const planned = mode === 'month' ? data.item.planned : data.item.planned * 12;

  return (
    <div className="rounded-xl border border-border px-3 pb-2 pt-2.5">
      <div className="mb-1 flex items-center justify-between gap-2">
        <p className="text-xs font-medium text-muted">{name} by {mode}</p>
        <div className="flex overflow-hidden rounded-lg border border-border" role="tablist" aria-label="Trend period">
          {(['month', 'year'] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={mode === m}
              onClick={() => setMode(m)}
              className={cn('h-8 px-3 text-xs transition-colors', mode === m ? 'bg-navy font-medium text-white' : 'text-muted hover:bg-background')}
            >
              {m === 'month' ? 'Month' : 'Year'}
            </button>
          ))}
        </div>
      </div>
      <div className="h-40" role="img" aria-label={`${name} by ${mode}: ${points.map((p) => `${p.title} ${formatINR(p.amount, { whole: true })}`).join(', ')}`}>
        <ResponsiveContainer>
          <LineChart data={points} margin={{ top: 14, right: 12, left: 4, bottom: 0 }}>
            <CartesianGrid stroke="var(--color-chart-grid)" vertical={false} />
            <XAxis dataKey="label" tick={{ fontSize: 11, fill: 'var(--color-muted)' }} tickLine={false} axisLine={false} interval={mode === 'month' ? 1 : 0} />
            <YAxis tickFormatter={formatINRCompact} tick={{ fontSize: 11, fill: 'var(--color-muted)' }} tickLine={false} axisLine={false} width={52} />
            {planned > 0 && (
              <ReferenceLine
                y={planned}
                stroke="#94a3b8"
                strokeDasharray="4 4"
                label={{ value: `Plan ${formatINRCompact(planned)}`, position: 'insideTopRight', fill: 'var(--color-muted)', fontSize: 11 }}
              />
            )}
            <Tooltip content={<TrendTooltip planned={planned} kind={kind} />} cursor={{ stroke: '#94a3b8', strokeWidth: 1 }} />
            <Line
              type="monotone"
              dataKey="amount"
              stroke="#10b981"
              strokeWidth={2}
              dot={{ r: 3, fill: '#10b981', stroke: 'var(--color-surface)', strokeWidth: 2 }}
              activeDot={{ r: 5, stroke: 'var(--color-surface)', strokeWidth: 2 }}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
