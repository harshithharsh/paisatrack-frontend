import { ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { AllocationDonut } from '@/components/AllocationDonut';
import { PerformanceLine } from '@/components/charts';
import { GoalsChart } from '@/components/GoalProgress';
import { HoldingsTable } from '@/components/HoldingsTable';
import { Money } from '@/components/Money';
import { LoadError, NoData, Unavailable } from '@/components/states';
import { NetWorthCard, SummaryCards } from '@/components/SummaryCards';
import { Alert } from '@/components/ui/alert';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useAllocation, useGoals, useHoldings, usePerformance, useSummary } from '@/hooks/usePortfolio';

export function DashboardPage() {
  const summary = useSummary();
  const allocation = useAllocation();
  const performance = usePerformance();
  const holdings = useHoldings();
  const goals = useGoals();
  const activeGoals = goals.data?.goals.filter((g) => g.status !== 'closed' && g.status !== 'paused');
  const pausedCount = goals.data?.goals.filter((g) => g.status === 'paused').length ?? 0;

  if (summary.error) return <LoadError error={summary.error} />;
  if (summary.data && !summary.data.available) {
    return (
      <NoData reason={summary.data.reason} />
    );
  }
  const s = summary.data?.summary;

  return (
    <>
      <NetWorthCard summary={s} loading={summary.isLoading} />

      <SummaryCards summary={s} loading={summary.isLoading} />

      {s && s.coverage.excludedOtherCurrency > 0 && (
        <Alert variant="warning" title={`${s.coverage.excludedOtherCurrency} non-INR holding(s) excluded from totals`}>
          They are listed in Holdings but not converted, because no exchange rate is provided.
        </Alert>
      )}

      <div className="grid gap-6 xl:grid-cols-5">
        <Card className="min-w-0 xl:col-span-3">
          <CardHeader>
            <CardTitle>Allocation by asset type</CardTitle>
            <CardDescription>Share of current value. Hover a slice or row for details.</CardDescription>
          </CardHeader>
          <CardContent>
            {allocation.isLoading && <Skeleton className="h-56 w-full" />}
            {allocation.error && <LoadError error={allocation.error} />}
            {allocation.data &&
              (allocation.data.available ? (
                <AllocationDonut data={allocation.data.allocation} />
              ) : (
                <Unavailable>{allocation.data.reason ?? 'Allocation unavailable.'}</Unavailable>
              ))}
          </CardContent>
        </Card>

        <Card className="min-w-0 xl:col-span-2">
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle>Goals</CardTitle>
              <CardDescription>Progress from your latest INDmoney values</CardDescription>
            </div>
            <Link to="/goals" className="inline-flex items-center text-sm font-medium text-brand-ink hover:underline">
              {goals.data?.goals.length ? 'Manage' : 'Add a goal'} <ChevronRight className="size-4" />
            </Link>
          </CardHeader>
          <CardContent>
            {goals.isLoading && <Skeleton className="h-28 w-full" />}
            {goals.error && <LoadError error={goals.error} />}
            {activeGoals &&
              (activeGoals.length ? (
                <>
                  <GoalsChart goals={activeGoals.slice(0, 5)} />
                  {activeGoals.length > 5 && (
                    <Link to="/goals" className="mt-3 inline-block text-sm text-brand-ink hover:underline">
                      +{activeGoals.length - 5} more goals
                    </Link>
                  )}
                </>
              ) : (
                <Unavailable>
                  {pausedCount
                    ? 'All your open goals are switched off. Switch one on to track it here.'
                    : goals.data?.goals.length
                      ? 'All your goals are closed. Add a new one to track it here.'
                      : 'No goals yet. Set a target and date to track progress here.'}
                </Unavailable>
              ))}
            {activeGoals && activeGoals.length > 0 && pausedCount > 0 && (
              <Link to="/goals" className="mt-3 block text-xs text-muted hover:underline">
                {pausedCount} goal{pausedCount === 1 ? '' : 's'} switched off
              </Link>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Portfolio value over time</CardTitle>
          <CardDescription>{performance.data?.note ?? 'Built from this app\'s sync history'}</CardDescription>
        </CardHeader>
        <CardContent>
          {performance.isLoading && <Skeleton className="h-64 w-full" />}
          {performance.error && <LoadError error={performance.error} />}
          {performance.data &&
            (performance.data.available ? (
              <PerformanceLine points={performance.data.points} />
            ) : (
              <Unavailable>{performance.data.reason}</Unavailable>
            ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <div>
            <CardTitle>Top holdings</CardTitle>
            <CardDescription>Largest positions by current value</CardDescription>
          </div>
          <Link to="/holdings" className="inline-flex items-center text-sm font-medium text-brand-ink hover:underline">
            View all <ChevronRight className="size-4" />
          </Link>
        </CardHeader>
        <CardContent>
          {holdings.isLoading && <Skeleton className="h-40 w-full" />}
          {holdings.data && <HoldingsTable holdings={holdings.data.holdings} limit={5} />}
        </CardContent>
      </Card>

    </>
  );
}
