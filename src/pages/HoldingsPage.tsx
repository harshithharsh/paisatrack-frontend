import { ArrowDown, ArrowUp, ArrowUpDown, BarChart3, ChevronLeft, ChevronRight, Coins, Database, LayoutGrid, List, Search, TrendingUp } from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Change, Money } from '@/components/Money';
import { LoadError, NoData } from '@/components/states';
import { Card } from '@/components/ui/card';
import { Input, Select } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { useHoldings, useSummary } from '@/hooks/usePortfolio';
import type { Holding, Summary } from '@/lib/api';
import { assetStyle, initialsOf } from '@/lib/assetStyle';
import { formatDateTime, formatQuantity, formatShare } from '@/lib/format';
import {
  accountsOf, assetTypesOf, avgPrice, currentPrice, pageList, paginate, queryHoldings,
  type Performance, type SortDir, type SortKey,
} from '@/lib/holdings';
import { cn } from '@/lib/utils';

/* ---------- small building blocks ---------- */

function AssetPill({ type }: { type: string }) {
  const s = assetStyle(type);
  return (
    <span className="inline-flex whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-medium" style={{ background: s.bg, color: s.ink }}>
      {type}
    </span>
  );
}

function Avatar({ h }: { h: Holding }) {
  const s = assetStyle(h.assetType);
  return (
    <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-full text-[11px] font-bold" style={{ background: s.bg, color: s.ink }}>
      {initialsOf(h.assetName)}
    </span>
  );
}

function AllocationBar({ pct }: { pct: number | null }) {
  return (
    <div className="flex items-center gap-2">
      <span className="w-11 shrink-0 text-right text-xs tabular text-muted">{formatShare(pct)}</span>
      <span className="h-1.5 w-14 shrink-0 overflow-hidden rounded-full bg-background ring-1 ring-inset ring-border">
        <span className="block h-full rounded-full bg-brand" style={{ width: `${Math.min(pct ?? 0, 100)}%`, minWidth: pct ? 3 : 0 }} />
      </span>
    </div>
  );
}

/** Two-line gain/loss: amount, then % below. */
function GainLoss({ h }: { h: Holding }) {
  if (h.profitLoss === null) return <span className="text-xs italic text-muted">Unavailable</span>;
  return (
    <span className="flex flex-col items-end leading-tight">
      <Change value={h.profitLoss} kind="money" showIcon={false} className="font-medium" />
      <Change value={h.returnPct} kind="pct" showIcon={false} className="text-xs" />
    </span>
  );
}

const subtitleOf = (h: Holding) => (h.source === 'manual' ? 'Added by you' : h.symbol ?? (h.assetName.includes('(total') ? 'Asset-type total' : '—'));

/* ---------- KPI cards ---------- */

function Kpi({ icon, label, children, sub, tone = 'brand' }: { icon: ReactNode; label: string; children: ReactNode; sub?: ReactNode; tone?: 'brand' | 'blue' | 'gold' }) {
  const tones = { brand: 'bg-brand-soft text-brand-ink', blue: 'bg-[#e8f1fd] text-[#1d5fb8]', gold: 'bg-warn-soft text-warn-ink' };
  return (
    <Card className="flex items-start gap-4 p-5">
      <span className={cn('flex size-12 shrink-0 items-center justify-center rounded-xl [&_svg]:size-6', tones[tone])}>{icon}</span>
      <div className="min-w-0">
        <p className="text-sm text-muted">{label}</p>
        <div className="mt-1 text-2xl font-semibold tracking-tight">{children}</div>
        {sub && <div className="mt-1 flex flex-wrap items-center gap-x-3 text-sm">{sub}</div>}
      </div>
    </Card>
  );
}

function HoldingsKpis({ s }: { s: Summary }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <Kpi icon={<Coins />} label="Total holdings value" sub={<span className="text-xs text-muted">{s.coverage.withCurrentValue} holdings</span>}>
        <Money value={s.totalCurrentValue} whole />
      </Kpi>
      <Kpi icon={<Database />} label="Total invested" tone="blue" sub={<span className="text-xs text-muted">{s.coverage.withCostBasis} of {s.coverage.withCurrentValue} holdings report cost</span>}>
        <Money value={s.totalInvested} whole />
      </Kpi>
      <Kpi
        icon={<BarChart3 />}
        label="Unrealized gain / loss"
        sub={
          s.financial ? (
            <span className="text-xs text-muted" title="Absolute return since purchase, not per year. Financial assets leave out real estate and vehicles.">
              <Change value={s.financial.returnPct} kind="pct" className="text-sm font-medium" /> financial · <Change value={s.returnPct} kind="pct" showIcon={false} /> all
            </span>
          ) : (
            <Change value={s.returnPct} kind="pct" />
          )
        }
      >
        <Change value={s.totalProfitLoss} kind="money" showIcon={false} />
      </Kpi>
      <Kpi
        icon={<TrendingUp />}
        label="Day change"
        tone="gold"
        sub={
          s.dayChange == null ? (
            <span className="text-xs text-muted">Refresh to load today's change</span>
          ) : (
            <><Change value={s.dayChangePct ?? null} kind="pct" /><span className="text-xs text-muted">from {s.dayChangeCoverage} holdings</span></>
          )
        }
      >
        {s.dayChange == null ? <span className="text-base text-muted">Unavailable</span> : <Change value={s.dayChange} kind="money" showIcon={false} />}
      </Kpi>
    </div>
  );
}

/* ---------- list + grid ---------- */

const SORTS: { value: string; label: string; key: SortKey; dir: SortDir }[] = [
  { value: 'currentValue', label: 'Current value', key: 'currentValue', dir: 'desc' },
  { value: 'profitLoss', label: 'Gain / loss', key: 'profitLoss', dir: 'desc' },
  { value: 'returnPct', label: 'Return %', key: 'returnPct', dir: 'desc' },
  { value: 'dayChange', label: 'Day change', key: 'dayChange', dir: 'desc' },
  { value: 'investedAmount', label: 'Invested', key: 'investedAmount', dir: 'desc' },
  { value: 'assetName', label: 'Name (A–Z)', key: 'assetName', dir: 'asc' },
];

const COLUMNS: { key: SortKey | null; label: string; right?: boolean }[] = [
  { key: 'assetName', label: 'Name' },
  { key: 'assetType', label: 'Asset class' },
  { key: null, label: 'Account' },
  { key: 'quantity', label: 'Units', right: true },
  { key: null, label: 'Avg price', right: true },
  { key: null, label: 'Price', right: true },
  { key: 'currentValue', label: 'Current value', right: true },
  { key: 'profitLoss', label: 'Gain / loss', right: true },
  { key: null, label: 'Allocation' },
];

const price = (n: number | null) =>
  n === null ? <span className="text-muted">—</span> : new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n);

function HoldingsList({ rows, share, sortKey, sortDir, onSort }: {
  rows: Holding[];
  share: (h: Holding) => number | null;
  sortKey: SortKey;
  sortDir: SortDir;
  onSort: (k: SortKey) => void;
}) {
  return (
    <div className="w-full overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="border-y border-border bg-background/60">
          <tr>
            {COLUMNS.map((c, i) => (
              <th key={i} scope="col" className={cn('whitespace-nowrap px-2.5 py-3 text-xs font-semibold text-ink', c.right ? 'text-right' : 'text-left', i === 0 && 'pl-5')}
                aria-sort={c.key && c.key === sortKey ? (sortDir === 'asc' ? 'ascending' : 'descending') : undefined}>
                {c.key ? (
                  <button type="button" onClick={() => onSort(c.key!)} className={cn('inline-flex items-center gap-1 hover:text-brand-ink', c.right && 'flex-row-reverse')}>
                    {c.label}
                    {sortKey === c.key ? (sortDir === 'asc' ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />) : <ArrowUpDown className="size-3 opacity-30" />}
                  </button>
                ) : c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {rows.map((h) => (
            <tr key={h.id} className="hover:bg-background/60">
              <td className="py-3 pl-5 pr-3">
                <div className="flex min-w-[200px] max-w-[250px] items-center gap-3">
                  <Avatar h={h} />
                  <div className="min-w-0">
                    <p className="truncate font-medium" title={h.assetName}>{h.assetName}</p>
                    <p className="truncate text-xs text-muted">{subtitleOf(h)}</p>
                  </div>
                </div>
              </td>
              <td className="px-2.5 py-3"><AssetPill type={h.assetType} /></td>
              <td className="whitespace-nowrap px-2.5 py-3">{h.broker ?? <span className="text-muted">—</span>}</td>
              <td className="whitespace-nowrap px-2.5 py-3 text-right tabular">{h.quantity === null ? <span className="text-muted">—</span> : formatQuantity(h.quantity)}</td>
              <td className="whitespace-nowrap px-2.5 py-3 text-right tabular">{price(avgPrice(h))}</td>
              <td className="whitespace-nowrap px-2.5 py-3 text-right tabular">{price(currentPrice(h))}</td>
              <td className="whitespace-nowrap px-2.5 py-3 text-right font-semibold">
                <Money value={h.currentValue} whole />
                {h.dayChange != null && h.dayChange !== 0 && (
                  <span className="block text-[11px] font-normal" title="Change since the previous trading day">
                    <Change value={h.dayChange} kind="money" showIcon={false} /> today
                  </span>
                )}
              </td>
              <td className="whitespace-nowrap px-2.5 py-3 text-right"><GainLoss h={h} /></td>
              <td className="px-2.5 py-3 pr-5"><AllocationBar pct={share(h)} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function HoldingsGrid({ rows, share }: { rows: Holding[]; share: (h: Holding) => number | null }) {
  return (
    <ul className="grid gap-4 p-5 sm:grid-cols-2 xl:grid-cols-3" aria-label="Holdings">
      {rows.map((h) => (
        <li key={h.id} className="rounded-xl border border-border p-4 transition-shadow hover:shadow-sm">
          <div className="flex items-start gap-3">
            <Avatar h={h} />
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium" title={h.assetName}>{h.assetName}</p>
              <p className="truncate text-xs text-muted">{[h.broker, subtitleOf(h)].filter((x) => x && x !== '—').join(' · ') || '—'}</p>
            </div>
            <AssetPill type={h.assetType} />
          </div>
          <div className="mt-4 flex items-end justify-between gap-3">
            <div>
              <p className="text-xs text-muted">Current value</p>
              <p className="text-lg font-semibold"><Money value={h.currentValue} whole /></p>
            </div>
            <GainLoss h={h} />
          </div>
          <div className="mt-3"><AllocationBar pct={share(h)} /></div>
        </li>
      ))}
    </ul>
  );
}

function readView(): 'list' | 'grid' {
  try {
    return localStorage.getItem('holdings-view') === 'grid' ? 'grid' : 'list';
  } catch {
    return 'list';
  }
}

/* ---------- page ---------- */

export function HoldingsPage() {
  const { data, isLoading, error } = useHoldings();
  const summary = useSummary();

  const [search, setSearch] = useState('');
  const [assetType, setAssetType] = useState('all');
  const [account, setAccount] = useState('all');
  const [performance, setPerformance] = useState<Performance>('all');
  const [sortKey, setSortKey] = useState<SortKey>('currentValue');
  const [sortDir, setSortDir] = useState<SortDir>('desc');
  const [view, setView] = useState<'list' | 'grid'>(readView);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const holdings = data?.holdings ?? [];
  const types = useMemo(() => assetTypesOf(holdings), [holdings]);
  const accounts = useMemo(() => accountsOf(holdings), [holdings]);
  const total = useMemo(
    () => holdings.filter((h) => h.currency === 'INR' && h.currentValue !== null).reduce((a, h) => a + h.currentValue!, 0),
    [holdings],
  );
  const share = (h: Holding) => (total > 0 && h.currentValue !== null && h.currency === 'INR' ? (h.currentValue / total) * 100 : null);
  const rows = useMemo(
    () => queryHoldings(holdings, { search, assetType, account, performance, sortKey, sortDir }),
    [holdings, search, assetType, account, performance, sortKey, sortDir],
  );
  const paged = paginate(rows, page, pageSize);

  useEffect(() => setPage(1), [search, assetType, account, performance, sortKey, sortDir, pageSize]);

  const setViewMode = (v: 'list' | 'grid') => {
    setView(v);
    try {
      localStorage.setItem('holdings-view', v);
    } catch {
      /* storage unavailable: keep the choice for this visit only */
    }
  };
  const sortFromHeader = (k: SortKey) => {
    if (k === sortKey) setSortDir(sortDir === 'asc' ? 'desc' : 'asc');
    else {
      setSortKey(k);
      setSortDir(k === 'assetName' || k === 'assetType' ? 'asc' : 'desc');
    }
  };
  const sortValue = SORTS.find((s) => s.key === sortKey)?.value ?? 'currentValue';

  if (error) return <LoadError error={error} />;
  if (data && !data.available) return <NoData reason={data.reason} />;

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-navy">All Holdings</h2>
        </div>
        {data?.asOf && (
          <span className="inline-flex items-center gap-2 text-xs text-muted">
            <span className="size-2 rounded-full bg-gain" aria-hidden /> Data as of {formatDateTime(data.asOf)}
          </span>
        )}
      </div>

      {summary.data?.summary ? <HoldingsKpis s={summary.data.summary} /> : <Skeleton className="h-28 w-full" />}

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 p-4 lg:flex-row lg:items-end">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
            <Input aria-label="Search holdings" placeholder="Search holdings (e.g. TCS, HDFC, fund name)" className="h-10 w-full pl-9" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:flex">
            <Filter label="Asset class">
              <Select aria-label="Filter by asset type" value={assetType} onChange={(e) => setAssetType(e.target.value)} className="h-10 w-full lg:w-44">
                <option value="all">All</option>
                {types.map((t) => <option key={t} value={t}>{t}</option>)}
              </Select>
            </Filter>
            <Filter label="Account">
              <Select aria-label="Filter by account" value={account} onChange={(e) => setAccount(e.target.value)} className="h-10 w-full lg:w-40">
                <option value="all">All accounts</option>
                {accounts.map((a) => <option key={a} value={a}>{a}</option>)}
              </Select>
            </Filter>
            <Filter label="Performance">
              <Select aria-label="Filter by performance" value={performance} onChange={(e) => setPerformance(e.target.value as Performance)} className="h-10 w-full lg:w-36">
                <option value="all">All</option>
                <option value="gainers">Gainers</option>
                <option value="losers">Losers</option>
                <option value="no_cost">No cost data</option>
              </Select>
            </Filter>
            <Filter label="Sort by">
              <Select
                aria-label="Sort holdings"
                value={sortValue}
                onChange={(e) => {
                  const s = SORTS.find((x) => x.value === e.target.value)!;
                  setSortKey(s.key);
                  setSortDir(s.dir);
                }}
                className="h-10 w-full lg:w-40"
              >
                {SORTS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
              </Select>
            </Filter>
          </div>
          <div className="flex shrink-0 overflow-hidden rounded-lg border border-border" role="group" aria-label="View">
            {(['list', 'grid'] as const).map((v) => (
              <button
                key={v}
                type="button"
                aria-pressed={view === v}
                aria-label={v === 'list' ? 'List view' : 'Card view'}
                onClick={() => setViewMode(v)}
                className={cn('flex size-10 items-center justify-center transition-colors', view === v ? 'bg-brand-soft text-brand-ink' : 'text-muted hover:bg-background')}
              >
                {v === 'list' ? <List className="size-[18px]" /> : <LayoutGrid className="size-[18px]" />}
              </button>
            ))}
          </div>
        </div>

        {isLoading ? (
          <div className="p-5"><Skeleton className="h-64 w-full" /></div>
        ) : paged.total === 0 ? (
          <p className="border-t border-border py-14 text-center text-sm text-muted">
            {holdings.length ? 'No holdings match your filters.' : 'No holdings available.'}
          </p>
        ) : view === 'list' ? (
          <HoldingsList rows={paged.rows} share={share} sortKey={sortKey} sortDir={sortDir} onSort={sortFromHeader} />
        ) : (
          <div className="border-t border-border"><HoldingsGrid rows={paged.rows} share={share} /></div>
        )}

        {paged.total > 0 && (
          <div className="flex flex-col gap-3 border-t border-border px-5 py-3 text-sm sm:flex-row sm:items-center sm:justify-between">
            <p className="text-muted">
              Showing {paged.from}–{paged.to} of {paged.total} holding{paged.total === 1 ? '' : 's'}
              {paged.total < holdings.length && <> (filtered from {holdings.length})</>}
            </p>
            <div className="flex items-center gap-4">
              <label className="flex items-center gap-2 text-muted">
                Rows per page
                <Select aria-label="Rows per page" value={pageSize} onChange={(e) => setPageSize(Number(e.target.value))} className="h-8 w-20">
                  {[10, 25, 50].map((n) => <option key={n} value={n}>{n}</option>)}
                </Select>
              </label>
              <nav aria-label="Pagination" className="flex items-center gap-1">
                <PageButton label="Previous page" disabled={paged.page === 1} onClick={() => setPage(paged.page - 1)}><ChevronLeft className="size-4" /></PageButton>
                {pageList(paged.page, paged.pages).map((p, i) =>
                  p === null ? (
                    <span key={`gap${i}`} className="px-1 text-muted">…</span>
                  ) : (
                    <PageButton key={p} label={`Page ${p}`} current={p === paged.page} onClick={() => setPage(p)}>{p}</PageButton>
                  ),
                )}
                <PageButton label="Next page" disabled={paged.page === paged.pages} onClick={() => setPage(paged.page + 1)}><ChevronRight className="size-4" /></PageButton>
              </nav>
            </div>
          </div>
        )}
      </Card>
      <p className="text-xs text-muted">
        Avg. and current price are worked out from INDmoney's totals ÷ units. "Unavailable" means INDmoney did not provide the value; it is never shown as ₹0.
      </p>
    </>
  );
}

function Filter({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[11px] font-medium text-muted">{label}</span>
      {children}
    </label>
  );
}

function PageButton({ children, label, onClick, disabled, current }: {
  children: ReactNode;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  current?: boolean;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-current={current ? 'page' : undefined}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'flex size-8 items-center justify-center rounded-md text-sm tabular transition-colors disabled:opacity-40',
        current ? 'border border-brand bg-brand-soft font-semibold text-brand-ink' : 'text-ink hover:bg-background',
      )}
    >
      {children}
    </button>
  );
}
