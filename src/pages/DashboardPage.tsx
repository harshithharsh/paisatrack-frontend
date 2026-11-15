import { ChevronRight } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { AllocationDonut } from '@/components/AllocationDonut';
import { BriefCard } from '@/components/BriefCard';
import { CashFlowCard } from '@/components/CashFlowCard';
import { GoalsChart } from '@/components/GoalProgress';
import { Money } from '@/components/Money';
import { LoadError, NoData, Unavailable } from '@/components/states';
import { PortfolioValueCard } from '@/components/PortfolioValueCard';
import { DashboardTiles } from '@/components/SummaryCards';
import { Alert } from '@/components/ui/alert';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useAllocation, useGoals, usePerformance, useSummary } from '@/hooks/usePortfolio';

export function DashboardPage() {
  const navigate = useNavigate();
  const summary = useSummary();
  const allocation = useAllocation();
  const performance = usePerformance();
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

  const goalsCard = (
    <Card className="min-w-0 lg:col-span-2">
      <CardHeader className="flex-row items-center justify-between border-b border-border py-3">
        <CardTitle>Goals</CardTitle>
        <Link to="/goals" className="inline-flex items-center text-sm font-medium text-brand-ink hover:underline">
          {goals.data?.goals.length ? 'Manage' : 'Add a goal'} <ChevronRight className="size-4" />
        </Link>
      </CardHeader>
      <CardContent className="pt-3">
        {goals.isLoading && <Skeleton className="h-28 w-full" />}
        {goals.error && <LoadError error={goals.error} />}
        {activeGoals &&
          (activeGoals.length ? (
            <>
              <GoalsChart goals={activeGoals.slice(0, 5)} compact />
              {activeGoals.length > 5 && (
                <Link to="/goals" className="mt-3 inline-block text-sm text-brand-ink hover:underline">+{activeGoals.length - 5} more goals</Link>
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
          <Link to="/goals" className="mt-3 block text-xs text-muted hover:underline">{pausedCount} goal{pausedCount === 1 ? '' : 's'} switched off</Link>
        )}
      </CardContent>
    </Card>
  );

  return (
    <div className="space-y-4">
      {/* Six numbers in one row; Investments and Liabilities open their pages. */}
      <DashboardTiles summary={s} loading={summary.isLoading} />

      {/* The AI's short read of all of it; written when you press the button, then kept. */}
      <BriefCard />

      {s && s.coverage.excludedOtherCurrency > 0 && (
        <Alert variant="warning" title={`${s.coverage.excludedOtherCurrency} non-INR holding(s) excluded from totals`}>
          They are listed in Holdings but not converted, because no exchange rate is provided.
        </Alert>
      )}

      {/* Both rows split 3 : 2, so the right-hand cards line up and the donut gets room. */}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-5">
        <div className="min-w-0 lg:col-span-3 [&>*]:h-full">
          <PortfolioValueCard
            performance={performance.data}
            allocation={allocation.data?.available ? allocation.data.allocation : []}
            loading={performance.isLoading || allocation.isLoading}
            error={performance.error ?? allocation.error}
          />
        </div>
        <Card className="min-w-0 lg:col-span-2">
          <CardHeader className="flex-row items-center justify-between border-b border-border py-3">
            <CardTitle>Allocation</CardTitle>
            <Link to="/investments" className="inline-flex items-center text-sm font-medium text-brand-ink hover:underline">
              Details <ChevronRight className="size-4" />
            </Link>
          </CardHeader>
          <CardContent className="pt-3">
            {allocation.isLoading && <Skeleton className="h-56 w-full" />}
            {allocation.error && <LoadError error={allocation.error} />}
            {allocation.data &&
              (allocation.data.available ? (
                <AllocationDonut data={allocation.data.allocation} compact onSelect={() => navigate('/investments')} />
              ) : (
                <Unavailable>{allocation.data.reason ?? 'Allocation unavailable.'}</Unavailable>
              ))}
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-5">
        <CashFlowCard className="lg:col-span-3" />
        {goalsCard}
      </div>
    </div>
  );
}
