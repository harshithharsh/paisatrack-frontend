import { ChevronRight, Coins, Landmark, Percent, PiggyBank, TrendingUp, Wallet } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import type { Summary } from '@/lib/api';
import { formatINR } from '@/lib/format';
import { Change, Money } from './Money';

function StatCard({ label, icon, children, hint, title }: { label: string; icon: ReactNode; children: ReactNode; hint?: ReactNode; title?: string }) {
  return (
    <Card className="p-5" title={title}>
      <div className="flex items-center justify-between">
        <p className="text-xs font-medium uppercase tracking-wide text-muted">{label}</p>
        <span className="flex size-8 items-center justify-center rounded-lg bg-brand-soft text-brand-ink [&_svg]:size-4">{icon}</span>
      </div>
      <div className="mt-3 text-2xl font-semibold tracking-tight">{children}</div>
      {hint && <div className="mt-1.5 text-xs text-muted">{hint}</div>}
    </Card>
  );
}

export function SummaryCards({ summary, loading }: { summary?: Summary; loading?: boolean }) {
  if (loading || !summary) {
    return (
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Card key={i} className="p-5">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="mt-4 h-7 w-36" />
          </Card>
        ))}
      </div>
    );
  }
  const { coverage } = summary;
  const costHint =
    coverage.withCostBasis < coverage.withCurrentValue
      ? `${coverage.withCostBasis} of ${coverage.withCurrentValue} holdings report an invested amount`
      : 'Across holdings with a cost basis';

  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <StatCard label="Total Investments" icon={<Coins />} hint={`Current value of ${coverage.withCurrentValue} INR holdings`}>
        <Money value={summary.totalCurrentValue} />
      </StatCard>
      <StatCard label="Total Invested" icon={<PiggyBank />} hint={costHint}>
        <Money value={summary.totalInvested} />
      </StatCard>
      <StatCard label="Total Profit / Loss" icon={<TrendingUp />} hint={costHint}>
        <Change value={summary.totalProfitLoss} kind="money" />
      </StatCard>
      <StatCard
        label="Absolute return"
        icon={<Percent />}
        title="Gain since purchase ÷ invested, not per year. Financial assets leave out real estate and vehicles."
        hint={
          summary.financial ? (
            <>
              <p>Financial assets · since purchase</p>
              <p className="mt-0.5">
                All assets: <Change value={summary.returnPct} kind="pct" showIcon={false} className="font-medium" />
              </p>
            </>
          ) : (
            'Since purchase (not per year)'
          )
        }
      >
        <Change value={summary.financial ? summary.financial.returnPct : summary.returnPct} kind="pct" />
      </StatCard>
    </div>
  );
}

/** Net worth and liabilities exactly as INDmoney reports them; never computed from investments alone. */
export function NetWorthCard({ summary, loading }: { summary?: Summary; loading?: boolean }) {
  if (loading || !summary) {
    return (
      <Card className="p-5">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="mt-4 h-9 w-56" />
      </Card>
    );
  }
  return (
    <Card className="flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:gap-0">
      <div className="flex flex-1 items-center gap-4">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand-ink [&_svg]:size-5"><Wallet /></span>
        <div className="min-w-0">
          <p className="text-xs font-medium uppercase tracking-wide text-muted">Net worth</p>
          <div className="mt-1 text-3xl font-semibold tracking-tight">
            {summary.netWorth ? <Money value={summary.netWorth.value} /> : <span className="text-base text-muted">Not reported by INDmoney</span>}
          </div>
          {summary.netWorth && summary.manual && (
            <p className="mt-1 text-xs text-muted">
              As reported by INDmoney; excludes {formatINR(summary.manual.currentValue, { whole: true })} in {summary.manual.count} manual investment{summary.manual.count === 1 ? '' : 's'}.
            </p>
          )}
        </div>
      </div>
      <div className="hidden h-12 w-px bg-border sm:mx-6 sm:block" aria-hidden />
      <Link
        to="/liabilities"
        className="group flex items-center gap-4 rounded-lg sm:min-w-[15rem] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
      >
        <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-loss-soft text-loss-ink [&_svg]:size-5"><Landmark /></span>
        <span className="min-w-0 flex-1">
          <span className="block text-xs font-medium uppercase tracking-wide text-muted">Liabilities</span>
          <span className="mt-1 block text-xl font-semibold tracking-tight text-loss-ink">
            {summary.liabilities || summary.manualLiabilities ? (
              <Money value={(summary.liabilities?.value ?? 0) + (summary.manualLiabilities?.total ?? 0)} />
            ) : (
              <span className="text-sm text-muted">Not reported</span>
            )}
          </span>
        </span>
        <ChevronRight className="size-4 text-muted transition-transform group-hover:translate-x-0.5" aria-hidden />
      </Link>
    </Card>
  );
}
