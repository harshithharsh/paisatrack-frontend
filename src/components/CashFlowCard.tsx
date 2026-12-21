import { ChevronRight } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Link } from 'react-router-dom';
import { LoadError, Unavailable } from '@/components/states';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useCashflow } from '@/hooks/usePortfolio';
import type { CashFlowMonth } from '@/lib/api';
import { formatINR, formatINRCompact } from '@/lib/format';
import { cn } from '@/lib/utils';

const IN = '#10b981';
const OUT = '#475569';
const label = (month: string) => new Date(`${month}-01T00:00:00`).toLocaleDateString('en-IN', { month: 'short' });

function FlowTooltip({ active, payload }: { active?: boolean; payload?: { payload: CashFlowMonth }[] }) {
  const m = active ? payload?.[0]?.payload : undefined;
  if (!m) return null;
  return (
    <div className="rounded-lg border border-border bg-surface px-3 py-2 text-xs shadow-lg">
      <p className="font-semibold text-ink">{new Date(`${m.month}-01T00:00:00`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</p>
      {m.upcoming && <p className="mt-1 text-muted">Not here yet</p>}
      {!m.upcoming && <>
      <p className="mt-1 flex items-center gap-2 tabular text-ink"><span className="size-2 rounded-sm" style={{ background: IN }} /> In {formatINR(m.income, { whole: true })}</p>
      <p className="flex items-center gap-2 tabular text-ink"><span className="size-2 rounded-sm" style={{ background: OUT }} /> Out {formatINR(m.expense, { whole: true })}</p>
      <p className={cn('mt-1 font-medium tabular', m.saved >= 0 ? 'text-gain-ink' : 'text-loss-ink')}>
        {m.saved >= 0 ? 'Saved' : 'Overspent'} {formatINR(Math.abs(m.saved), { whole: true })}
      </p>
      </>}
    </div>
  );
}

/** Money in vs money out per month, from the Budget's transactions, with this month's savings in the header. */
export function CashFlowCard({ className }: { className?: string }) {
  const { data, isLoading, error } = useCashflow();
  const months = data?.months ?? [];
  const recorded = months.filter((m) => m.transactions > 0);
  // Coming months are on the chart but blank; "this month" is the last one that has arrived.
  const current = months.filter((m) => !m.upcoming).at(-1);
  return (
    <Card className={cn('flex min-w-0 flex-col', className)}>
      <CardHeader className="flex-row items-center justify-between gap-3 border-b border-border py-3">
        <div className="min-w-0">
          <CardTitle>Monthly cash flow</CardTitle>
          {current && current.transactions > 0 && (
            <p className={cn('text-xs tabular', current.saved >= 0 ? 'text-gain-ink' : 'text-loss-ink')}>
              This month: {current.saved >= 0 ? 'saved' : 'overspent'} {formatINR(Math.abs(current.saved), { whole: true })}
            </p>
          )}
        </div>
        <Link to="/budget" className="inline-flex items-center text-sm font-medium text-brand-ink hover:underline">
          Budget <ChevronRight className="size-4" />
        </Link>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col pt-3">
        {isLoading && <Skeleton className="h-52 w-full" />}
        {error && <LoadError error={error} />}
        {data && !recorded.length && <Unavailable>Record income and spending in Budget to see your monthly cash flow.</Unavailable>}
        {data && recorded.length > 0 && (
          <>
            <ul className="mb-2 flex gap-4 text-xs text-muted" aria-label="Legend">
              <li className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm" style={{ background: IN }} /> Money in</li>
              <li className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm" style={{ background: OUT }} /> Money out</li>
            </ul>
            {/* Fills what the card beside it leaves, without making the row taller (the chart is laid over the space). */}
            <div className="relative min-h-48 flex-1" role="img" aria-label={`Money in and out for ${months.filter((m) => !m.upcoming).length} month${months.filter((m) => !m.upcoming).length === 1 ? '' : 's'}; ${current ? `${label(current.month)}: in ${formatINR(current.income, { whole: true })}, out ${formatINR(current.expense, { whole: true })}` : ''}`}>
              <div className="absolute inset-0">
              <ResponsiveContainer>
                <BarChart data={months} margin={{ top: 4, right: 4, left: 4, bottom: 0 }} barGap={2} barCategoryGap="28%">
                  <CartesianGrid stroke="var(--color-chart-grid)" vertical={false} />
                  <XAxis dataKey="month" tickFormatter={label} tick={{ fontSize: 11, fill: 'var(--color-muted)' }} tickLine={false} axisLine={false} />
                  <YAxis tickFormatter={formatINRCompact} tick={{ fontSize: 11, fill: 'var(--color-muted)' }} tickLine={false} axisLine={false} width={56} />
                  <Tooltip content={<FlowTooltip />} cursor={{ fill: 'rgba(100,116,139,0.08)' }} />
                  <Bar dataKey="income" name="Money in" fill={IN} radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />
                  <Bar dataKey="expense" name="Money out" fill={OUT} radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
              </div>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
