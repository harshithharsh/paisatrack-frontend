import { useEffect, useMemo, useState } from 'react';
import { Area, CartesianGrid, ComposedChart, Line, ReferenceDot, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { PHYSICAL_ASSET_TYPES } from '@/components/AllocationDonut';
import { PerformanceLine } from '@/components/charts';
import { parseAmount } from '@/components/GoalForm';
import { LoadError, Unavailable } from '@/components/states';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import type { AllocationSlice, PerformanceResponse } from '@/lib/api';
import { formatINR, formatINRCompact } from '@/lib/format';
import { project } from '@/lib/projection';
import { cn } from '@/lib/utils';

export const HORIZONS = [1, 2, 5, 10] as const;
const RATE_PRESETS = [6, 8, 10, 12];
const SETTINGS_KEY = 'projection-settings';

interface Settings {
  rate: string;
  monthly: string;
  base: 'financial' | 'all';
}

function readSettings(): Settings {
  const fallback: Settings = { rate: '8', monthly: '', base: 'financial' };
  try {
    return { ...fallback, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}') };
  } catch {
    return fallback;
  }
}

/** Rate as a number, or null when it isn't a usable percentage (−20% to 30%). */
export function parseRate(text: string): number | null {
  const n = Number(text.replace('%', '').trim());
  return text.trim() !== '' && Number.isFinite(n) && n >= -20 && n <= 30 ? n : null;
}

/** Empty means ₹0 a month. */
export function parseMonthly(text: string): number | null {
  if (!text.trim() || /^\s*₹?\s*0+\s*$/.test(text)) return 0;
  return parseAmount(text);
}

export function ProjectionPanel({ allocation }: { allocation: AllocationSlice[] }) {
  const [s, setS] = useState<Settings>(readSettings);
  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
    } catch {
      /* storage unavailable: settings last for this visit only */
    }
  }, [s]);

  const all = allocation.reduce((a, x) => a + x.currentValue, 0);
  const financial = allocation.filter((x) => !PHYSICAL_ASSET_TYPES.has(x.assetType)).reduce((a, x) => a + x.currentValue, 0);
  const hasPhysical = financial < all;
  const start = s.base === 'financial' && hasPhysical ? financial : all;

  const rate = parseRate(s.rate);
  const monthly = parseMonthly(s.monthly);
  const points = useMemo(
    () => (rate === null || monthly === null ? [] : project({ start, annualRatePct: rate, monthly, years: 10 })),
    [start, rate, monthly],
  );
  const data = points.map((p) => ({ ...p, label: p.year === 0 ? 'Now' : `${p.year}y` }));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end gap-x-6 gap-y-4">
        <div>
          <label htmlFor="proj-rate" className="text-xs font-medium text-muted">Expected return per year</label>
          <div className="mt-1 flex items-center gap-2">
            <div className="relative">
              <Input
                id="proj-rate"
                inputMode="decimal"
                value={s.rate}
                onChange={(e) => setS({ ...s, rate: e.target.value })}
                className="h-9 w-20 pr-7 text-right"
                aria-invalid={rate === null}
              />
              <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-sm text-muted">%</span>
            </div>
            <div className="flex gap-1" role="group" aria-label="Return presets">
              {RATE_PRESETS.map((r) => (
                <button
                  key={r}
                  type="button"
                  aria-pressed={rate === r}
                  onClick={() => setS({ ...s, rate: String(r) })}
                  className={cn(
                    'h-9 rounded-lg border px-2.5 text-sm tabular transition-colors',
                    rate === r ? 'border-brand bg-brand-soft text-brand-ink' : 'border-border text-muted hover:bg-background hover:text-ink',
                  )}
                >
                  {r}%
                </button>
              ))}
            </div>
          </div>
        </div>
        <div>
          <label htmlFor="proj-monthly" className="text-xs font-medium text-muted">Add every month (₹)</label>
          <Input
            id="proj-monthly"
            inputMode="decimal"
            placeholder="0"
            value={s.monthly}
            onChange={(e) => setS({ ...s, monthly: e.target.value })}
            className="mt-1 h-9 w-36"
            aria-invalid={monthly === null}
          />
        </div>
        {hasPhysical && (
          <div>
            <span className="text-xs font-medium text-muted">Start from</span>
            <div className="mt-1 flex overflow-hidden rounded-lg border border-border" role="group" aria-label="Start from">
              {(['financial', 'all'] as const).map((b) => (
                <button
                  key={b}
                  type="button"
                  aria-pressed={s.base === b}
                  onClick={() => setS({ ...s, base: b })}
                  className={cn('h-9 px-3 text-sm transition-colors', s.base === b ? 'bg-brand-soft font-medium text-brand-ink' : 'text-muted hover:bg-background')}
                >
                  {b === 'financial' ? 'Financial assets' : 'All assets'}{' '}
                  <span className="tabular opacity-80">{formatINRCompact(b === 'financial' ? financial : all)}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {rate === null || monthly === null ? (
        <p className="text-sm text-loss-ink" role="alert">
          {rate === null ? 'Enter a yearly return between −20% and 30%.' : 'Enter the monthly amount in ₹, or leave it empty.'}
        </p>
      ) : (
        <>
          <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Projected value">
            {HORIZONS.map((y) => {
              const p = points[y];
              const growth = p.value - p.contributed;
              return (
                <li key={y} className="rounded-xl border border-border p-4">
                  <p className="text-xs font-medium uppercase tracking-wide text-muted">In {y} year{y === 1 ? '' : 's'}</p>
                  <p className="mt-1 text-xl font-semibold tracking-tight tabular">{formatINR(p.value, { whole: true })}</p>
                  <p className={cn('mt-0.5 text-xs tabular', growth >= 0 ? 'text-gain-ink' : 'text-loss-ink')}>
                    {growth >= 0 ? '+' : '−'}{formatINR(Math.abs(growth), { whole: true })} growth
                  </p>
                  {monthly > 0 && <p className="text-[11px] text-muted tabular">on {formatINR(p.contributed, { whole: true })} put in</p>}
                </li>
              );
            })}
          </ul>

          <div className="h-64">
            <ResponsiveContainer>
              <ComposedChart data={data} margin={{ top: 8, right: 12, left: 8, bottom: 0 }}>
                <defs>
                  <linearGradient id="projFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor="#10b981" stopOpacity={0.25} />
                    <stop offset="1" stopColor="#10b981" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="#eef0f3" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} tickLine={false} axisLine={false} interval={0} />
                <YAxis tickFormatter={formatINRCompact} tick={{ fontSize: 11, fill: '#64748b' }} tickLine={false} axisLine={false} width={64} />
                <Tooltip
                  formatter={(v: number, name) => [formatINR(v, { whole: true }), name === 'value' ? 'Projected value' : 'Put in']}
                  labelFormatter={(l) => (l === 'Now' ? 'Today' : `After ${String(l).replace('y', '')} years`)}
                  contentStyle={{ borderRadius: 8, border: '1px solid #e2e8f0', fontSize: 12 }}
                />
                <Area type="monotone" dataKey="value" stroke="#10b981" strokeWidth={2} fill="url(#projFill)" isAnimationActive={false} />
                <Line type="monotone" dataKey="contributed" stroke="#94a3b8" strokeWidth={2} strokeDasharray="4 4" dot={false} isAnimationActive={false} />
                {HORIZONS.map((y) => (
                  <ReferenceDot key={y} x={`${y}y`} y={points[y].value} r={4} fill="#10b981" stroke="#fff" strokeWidth={2} />
                ))}
              </ComposedChart>
            </ResponsiveContainer>
          </div>
          <p className="text-xs text-muted">
            What-if only: assumes a constant {rate}% a year{monthly > 0 ? ` and ${formatINR(monthly, { whole: true })} added each month` : ''}. Real returns vary and aren't guaranteed. Not investment advice.
          </p>
        </>
      )}
    </div>
  );
}

/** "Portfolio value over time": actual sync history, or a what-if projection 1–10 years ahead. */
export function PortfolioValueCard({ performance, allocation, loading, error }: {
  performance?: PerformanceResponse;
  allocation?: AllocationSlice[];
  loading?: boolean;
  error?: Error | null;
}) {
  const [tab, setTab] = useState<'projection' | 'history'>('projection');
  return (
    <Card>
      <CardHeader className="flex-row flex-wrap items-start justify-between gap-3">
        <div>
          <CardTitle>Portfolio value over time</CardTitle>
          <CardDescription>
            {tab === 'projection' ? 'What your portfolio could be worth in 1, 2, 5 and 10 years' : performance?.note ?? "Built from this app's sync history"}
          </CardDescription>
        </div>
        <div className="flex overflow-hidden rounded-lg border border-border" role="tablist" aria-label="Portfolio value view">
          {(['projection', 'history'] as const).map((t) => (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={tab === t}
              onClick={() => setTab(t)}
              className={cn('h-8 px-3 text-sm transition-colors', tab === t ? 'bg-navy font-medium text-white' : 'text-muted hover:bg-background')}
            >
              {t === 'projection' ? 'Projection' : 'History'}
            </button>
          ))}
        </div>
      </CardHeader>
      <CardContent>
        {loading && <Skeleton className="h-64 w-full" />}
        {error && <LoadError error={error} />}
        {!loading && !error && tab === 'projection' &&
          (allocation && allocation.length ? <ProjectionPanel allocation={allocation} /> : <Unavailable>Sync your portfolio to see a projection.</Unavailable>)}
        {!loading && !error && tab === 'history' &&
          performance &&
          (performance.available ? <PerformanceLine points={performance.points} /> : <Unavailable>{performance.reason}</Unavailable>)}
      </CardContent>
    </Card>
  );
}
