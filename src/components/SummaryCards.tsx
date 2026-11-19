import { ChevronRight, Coins, Landmark, Percent, PiggyBank, TrendingUp, Wallet } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import type { Summary } from '@/lib/api';
import { formatINR, formatINRCompact } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Change, Money } from './Money';

/** One compact dashboard tile: icon, label, the number, one short line. Same look as the Holdings tiles. */
export function Tile({ icon, label, children, sub, tone = 'brand', to }: {
  icon: ReactNode;
  label: string;
  children: ReactNode;
  sub?: ReactNode;
  tone?: 'brand' | 'blue' | 'gold' | 'loss';
  /** Makes the whole tile a link. */
  to?: string;
}) {
  const tones = { brand: 'bg-brand-soft text-brand-ink', blue: 'bg-[#e8f1fd] text-[#1d5fb8]', gold: 'bg-warn-soft text-warn-ink', loss: 'bg-loss-soft text-loss-ink' };
  const body = (
    <>
      <span className={cn('hidden size-8 shrink-0 sm:flex items-center justify-center rounded-lg [&_svg]:size-4', tones[tone])}>{icon}</span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[0.6875rem] text-muted">{label}</p>
        <div className="truncate whitespace-nowrap text-base font-semibold leading-tight tracking-tight">{children}</div>
        {sub && <div className="truncate whitespace-nowrap text-[0.6875rem] text-muted">{sub}</div>}
      </div>
      {to && <ChevronRight className="size-4 shrink-0 text-muted transition-transform group-hover:translate-x-0.5" aria-hidden />}
    </>
  );
  const box = 'flex min-w-0 items-center gap-2.5 px-3 py-2.5';
  return to ? (
    <Card className="p-0">
      <Link to={to} aria-label={label} className={cn(box, 'group rounded-xl hover:bg-background/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40')}>{body}</Link>
    </Card>
  ) : (
    <Card className={box}>{body}</Card>
  );
}

/** The dashboard's six numbers: first what you own and owe (net worth = investments − liabilities), then how the investments are doing. */
export function DashboardTiles({ summary, loading }: { summary?: Summary; loading?: boolean }) {
  const grid = 'grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6';
  if (loading || !summary) {
    return (
      <div className={grid}>
        {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-[3.75rem] w-full rounded-xl" />)}
      </div>
    );
  }
  const { coverage } = summary;
  const owed = (summary.liabilities?.value ?? 0) + (summary.manualLiabilities?.total ?? 0);
  const hasDebts = !!(summary.liabilities || summary.manualLiabilities);
  return (
    <div className={grid}>
      <Tile icon={<Wallet />} label="Net worth" sub={summary.netWorth?.assets != null ? `${formatINRCompact(summary.netWorth.assets)} assets − ${formatINRCompact(summary.netWorth.liabilities ?? 0)} owed${summary.accounts ? ` · incl. ${formatINRCompact(summary.accounts.total)} bank & cash` : ''}` : undefined}>
        {summary.netWorth ? <Money value={summary.netWorth.value} whole /> : <span className="text-sm text-muted">No holdings yet</span>}
      </Tile>
      <Tile icon={<Coins />} label="Investments" tone="blue" sub={`${coverage.withCurrentValue} holdings`} to="/holdings">
        <Money value={summary.totalCurrentValue} whole />
      </Tile>
      <Tile icon={<Landmark />} label="Liabilities" tone="loss" sub="Loans and cards" to="/liabilities">
        {hasDebts ? <span className="text-loss-ink"><Money value={owed} whole /></span> : <span className="text-sm text-muted">None</span>}
      </Tile>
      <Tile icon={<PiggyBank />} label="Invested" tone="blue" sub={`${coverage.withCostBasis} of ${coverage.withCurrentValue} report cost`}>
        <Money value={summary.totalInvested} whole />
      </Tile>
      <Tile
        icon={<TrendingUp />}
        label="Gain / loss"
        sub={
          summary.financial
            ? <span title="Return since purchase, not per year: financial assets, then all assets (incl. property, vehicles, watches)"><Change value={summary.financial.returnPct} kind="pct" showIcon={false} /> · all <Change value={summary.returnPct} kind="pct" showIcon={false} /></span>
            : <Change value={summary.returnPct} kind="pct" showIcon={false} />
        }
      >
        <Change value={summary.totalProfitLoss} kind="money" whole showIcon={false} />
      </Tile>
      <Tile icon={<Percent />} label="Today" tone="gold" sub={summary.dayChange == null ? 'Refresh to load' : <><Change value={summary.dayChangePct ?? null} kind="pct" showIcon={false} /> · {summary.dayChangeCoverage} holdings</>}>
        {summary.dayChange == null ? <span className="text-sm text-muted">—</span> : <Change value={summary.dayChange} kind="money" whole showIcon={false} />}
      </Tile>
    </div>
  );
}
