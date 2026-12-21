import { ArrowDown, ArrowUp, ArrowUpDown, BarChart3, ChevronLeft, ChevronRight, Coins, Database, LayoutGrid, List, Pencil, Plus, Search, Trash2, TrendingUp } from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { ManualInvestmentDialog } from '@/components/ManualInvestments';
import { Change, Money } from '@/components/Money';
import { ReturnBar } from '@/components/ReturnBar';
import { LoadError, NoData } from '@/components/states';
import { Card } from '@/components/ui/card';
import { IconButton } from '@/components/ui/icon-button';
import { Input, Select } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { useHoldings } from '@/hooks/usePortfolio';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { api } from '@/lib/api';
import type { Holding, Summary } from '@/lib/api';
import { assetStyle, initialsOf } from '@/lib/assetStyle';
import {
  accountsOf, assetTypesOf, pageList, paginate, queryHoldings, summarizeHoldings,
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
    <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-full text-[0.6875rem] font-bold" style={{ background: s.bg, color: s.ink }}>
      {initialsOf(h.assetName)}
    </span>
  );
}

/** Gain/loss amount; the % is shown by the return bar next to it. */
function GainLoss({ h }: { h: Holding }) {
  if (h.profitLoss === null) return <span className="text-xs italic text-muted">Unavailable</span>;
  return <Change value={h.profitLoss} kind="money" whole showIcon={false} className="font-medium" />;
}

/** A second line only for INDmoney's asset-type totals (e.g. Gold), which have no position detail. */
const subtitleOf = (h: Holding) =>
  h.assetName.includes('(total') ? 'Asset-type total' : '—';

/* ---------- KPI cards ---------- */

function Kpi({ icon, label, children, sub, tone = 'brand' }: { icon: ReactNode; label: string; children: ReactNode; sub?: ReactNode; tone?: 'brand' | 'blue' | 'gold' }) {
  const tones = { brand: 'bg-brand-soft text-brand-ink', blue: 'bg-[#e8f1fd] text-[#1d5fb8] dark:bg-[#132a4a] dark:text-[#93c5fd]', gold: 'bg-warn-soft text-warn-ink' };
  return (
    <Card className="flex min-w-0 items-center gap-2.5 px-3 py-2.5">
      <span className={cn('hidden size-8 shrink-0 sm:flex items-center justify-center rounded-lg [&_svg]:size-4', tones[tone])}>{icon}</span>
      <div className="min-w-0">
        <p className="truncate text-[0.6875rem] text-muted">{label}</p>
        <div className="truncate whitespace-nowrap text-base font-semibold leading-tight tracking-tight">{children}</div>
        {sub && <div className="flex items-center gap-x-2 overflow-hidden whitespace-nowrap text-[0.6875rem]">{sub}</div>}
      </div>
    </Card>
  );
}

export function HoldingsKpis({ s }: { s: Summary }) {
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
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

/** True below the sm breakpoint (640px), where Holdings shows cards instead of the wide table. */
function useIsPhone() {
  const query = '(max-width: 639px)';
  const [phone, setPhone] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.(query).matches);
  useEffect(() => {
    const mq = window.matchMedia?.(query);
    if (!mq) return;
    const on = () => setPhone(mq.matches);
    mq.addEventListener?.('change', on);
    return () => mq.removeEventListener?.('change', on);
  }, []);
  return phone;
}

/* ---------- list + grid ---------- */

const SORTS: { value: string; label: string; key: SortKey; dir: SortDir }[] = [
  { value: 'returnPct', label: 'Highest return', key: 'returnPct', dir: 'desc' },
  { value: 'currentValue', label: 'Current value', key: 'currentValue', dir: 'desc' },
  { value: 'profitLoss', label: 'Gain / loss', key: 'profitLoss', dir: 'desc' },
  { value: 'dayChange', label: 'Day change', key: 'dayChange', dir: 'desc' },
  { value: 'investedAmount', label: 'Invested', key: 'investedAmount', dir: 'desc' },
  { value: 'assetName', label: 'Name (A–Z)', key: 'assetName', dir: 'asc' },
];

/** Fixed widths for every column but Name, which takes the rest, so rows and headings line up. */
const COLUMNS: { key: SortKey | null; label: string; right?: boolean; center?: boolean; width?: string }[] = [
  { key: 'assetName', label: 'Name' },
  { key: 'assetType', label: 'Asset class', width: 'w-40' },
  { key: 'investedAmount', label: 'Invested', right: true, width: 'w-36' },
  { key: 'currentValue', label: 'Current value', right: true, width: 'w-40' },
  { key: 'profitLoss', label: 'Gain / loss', right: true, width: 'w-40' },
  { key: 'returnPct', label: 'Return', width: 'w-60' },
  { key: null, label: 'Actions', center: true, width: 'w-20' },
];
const cell = (i: number) => cn('px-3', i === 0 && 'pl-5', i === COLUMNS.length - 1 && 'pr-5');

/** Your own investments can be edited from the list ("manual-12" → 12). */
const manualIdOf = (h: Holding) => (h.source === 'manual' ? Number(h.id.replace(/^manual-/, '')) : null);

/**
 * Confirms removing a holding. Your own entry is deleted; a synced one (INDmoney, Upstox) can't be deleted at the
 * source, so PaisaTrack leaves it out from now on, including after future syncs.
 */
function RemoveHoldingDialog({ h, onClose }: { h: Holding; onClose: () => void }) {
  const qc = useQueryClient();
  const manualId = manualIdOf(h);
  const remove = useMutation({
    mutationFn: () => (manualId !== null ? api.deleteManualInvestment(manualId) : api.hideHolding(h.assetName, h.broker)),
    onSuccess: () => {
      qc.invalidateQueries();
      onClose();
    },
  });
  const source = h.source === 'upstox' || (h.broker ?? '').toLowerCase() === 'upstox' ? 'Upstox' : 'INDmoney';
  return (
    <Dialog title={`Delete “${h.assetName}”?`} onClose={onClose} className="max-w-md">
      <p className="text-sm text-muted">
        {manualId !== null
          ? 'This removes it from PaisaTrack for good, along with its value in every total.'
          : `It stays in ${source}; PaisaTrack will leave it out of Holdings and every total, including after future syncs.`}
      </p>
      {remove.error && <p className="mt-2 text-sm text-loss-ink" role="alert">{remove.error.message}</p>}
      <div className="mt-4 flex justify-end gap-2 border-t border-border pt-3">
        <Button size="sm" variant="outline" onClick={onClose}>Cancel</Button>
        <Button size="sm" variant="destructive" disabled={remove.isPending} onClick={() => remove.mutate()}>
          {remove.isPending ? 'Deleting…' : 'Delete'}
        </Button>
      </div>
    </Dialog>
  );
}

function HoldingsList({ rows, sortKey, sortDir, onSort, onEdit, onDelete }: {
  rows: Holding[];
  sortKey: SortKey;
  sortDir: SortDir;
  onSort: (k: SortKey) => void;
  onEdit: (h: Holding) => void;
  onDelete: (h: Holding) => void;
}) {
  return (
    <table className="w-full min-w-[68rem] table-fixed text-sm">
        <thead className="sticky top-0 z-10 bg-background shadow-[inset_0_-1px_0_var(--color-border)]">
          <tr>
            {COLUMNS.map((c, i) => (
              <th key={i} scope="col" className={cn('whitespace-nowrap py-2.5 text-xs font-semibold text-ink', cell(i), c.width, c.right ? 'text-right' : c.center ? 'text-center' : 'text-left')}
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
              <td className={cn('py-2.5', cell(0))}>
                <div className="flex min-w-0 items-center gap-3">
                  <Avatar h={h} />
                  <div className="min-w-0">
                    <p className="truncate font-medium" title={h.assetName}>{h.assetName}</p>
                    {subtitleOf(h) !== '—' && <p className="truncate text-xs text-muted">{subtitleOf(h)}</p>}
                  </div>
                </div>
              </td>
              <td className={cn('py-2.5', cell(1))}><AssetPill type={h.assetType} /></td>
              <td className={cn('whitespace-nowrap py-2.5 text-right tabular', cell(2))}>
                {h.investedAmount === null ? <span className="text-muted">—</span> : <Money value={h.investedAmount} whole />}
              </td>
              <td className={cn('whitespace-nowrap py-2.5 text-right font-semibold', cell(3))}>
                <Money value={h.currentValue} whole />
                {h.dayChange != null && h.dayChange !== 0 && (
                  <span className="block text-[0.6875rem] font-normal" title="Change since the previous trading day">
                    <Change value={h.dayChange} kind="money" showIcon={false} /> today
                  </span>
                )}
              </td>
              <td className={cn('whitespace-nowrap py-2.5 text-right', cell(4))}><GainLoss h={h} /></td>
              <td className={cn('py-2.5', cell(5))}><ReturnBar pct={h.returnPct} /></td>
              {/* Edit and delete work for every holding; a synced one becomes your own entry when edited, or is left out when deleted. */}
              <td className={cn('py-2.5', cell(6))}>
                <span className="flex items-center justify-center gap-0.5">
                  <button
                    type="button"
                    onClick={() => onEdit(h)}
                    aria-label={`Edit ${h.assetName}`}
                    title="Edit"
                    className="inline-flex size-7 items-center justify-center rounded-md text-muted hover:bg-background hover:text-ink"
                  >
                    <Pencil className="size-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDelete(h)}
                    aria-label={`Delete ${h.assetName}`}
                    title="Delete"
                    className="inline-flex size-7 items-center justify-center rounded-md text-muted hover:bg-loss-soft hover:text-loss-ink"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
  );
}

function HoldingsGrid({ rows }: { rows: Holding[] }) {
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
          <div className="mt-3"><ReturnBar pct={h.returnPct} /></div>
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

  const [search, setSearch] = useState('');
  const [assetType, setAssetType] = useState('all');
  const [account, setAccount] = useState('all');
  const [performance, setPerformance] = useState<Performance>('all');
  // Always opens sorted by return, best first.
  const [sortKey, setSortKey] = useState<SortKey>('returnPct');
  const [sortDir, setSortDir] = useState<SortDir>('desc');
  const [view, setView] = useState<'list' | 'grid'>(readView);
  const isPhone = useIsPhone();
  const [dialog, setDialog] = useState<{ id?: number; synced?: Holding } | null>(null);
  const [removing, setRemoving] = useState<Holding | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  const holdings = data?.holdings ?? [];
  const types = useMemo(() => assetTypesOf(holdings), [holdings]);
  const accounts = useMemo(() => accountsOf(holdings), [holdings]);
  const rows = useMemo(
    () => queryHoldings(holdings, { search, assetType, account, performance, sortKey, sortDir }),
    [holdings, search, assetType, account, performance, sortKey, sortDir],
  );
  const tiles = useMemo(() => summarizeHoldings(rows), [rows]);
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
  const sortValue = SORTS.find((s) => s.key === sortKey)?.value ?? 'returnPct';

  if (error) return <LoadError error={error} />;
  if (data && !data.available) return <NoData reason={data.reason} />;

  return (
    // On large screens the page fills the window above the footer and the table scrolls inside its card.
    <div className="space-y-4 lg:flex lg:min-h-0 lg:flex-1 lg:basis-0 lg:flex-col lg:gap-3 lg:space-y-0">
      {/* The tiles follow the search and filters: they add up exactly the holdings in the list. */}
      <div className="shrink-0">{data ? <HoldingsKpis s={tiles} /> : <Skeleton className="h-20 w-full" />}</div>

      <Card className="overflow-hidden lg:flex lg:min-h-0 lg:flex-1 lg:flex-col">
        <div className="flex shrink-0 flex-col gap-3 border-b border-border p-3 lg:flex-row lg:items-end">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
            <Input aria-label="Search holdings" placeholder="Search holdings (e.g. TCS, HDFC, fund name)" className="h-9 w-full pl-9" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:flex">
            <Filter label="Asset class">
              <Select aria-label="Filter by asset type" value={assetType} onChange={(e) => setAssetType(e.target.value)} className="h-9 w-full lg:w-44">
                <option value="all">All</option>
                {types.map((t) => <option key={t} value={t}>{t}</option>)}
              </Select>
            </Filter>
            <Filter label="Account">
              <Select aria-label="Filter by account" value={account} onChange={(e) => setAccount(e.target.value)} className="h-9 w-full lg:w-40">
                <option value="all">All accounts</option>
                {accounts.map((a) => <option key={a} value={a}>{a}</option>)}
              </Select>
            </Filter>
            <Filter label="Performance">
              <Select aria-label="Filter by performance" value={performance} onChange={(e) => setPerformance(e.target.value as Performance)} className="h-9 w-full lg:w-36">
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
                className="h-9 w-full lg:w-40"
              >
                {SORTS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
              </Select>
            </Filter>
          </div>
          <div className="flex shrink-0 items-center justify-end gap-2">
          {/* Phones always get cards (a wide table doesn't fit), so the switch only shows from tablet width. */}
          <div className="hidden shrink-0 overflow-hidden rounded-lg border border-border sm:flex" role="group" aria-label="View">
            {(['list', 'grid'] as const).map((v) => (
              <button
                key={v}
                type="button"
                aria-pressed={view === v}
                aria-label={v === 'list' ? 'List view' : 'Card view'}
                onClick={() => setViewMode(v)}
                className={cn('flex size-9 items-center justify-center transition-colors', view === v ? 'bg-brand-soft text-brand-ink' : 'text-muted hover:bg-background')}
              >
                {v === 'list' ? <List className="size-[1.125rem]" /> : <LayoutGrid className="size-[1.125rem]" />}
              </button>
            ))}
          </div>
          <IconButton label="Add investment" icon={<Plus />} variant="outline" className="size-9 shrink-0" onClick={() => setDialog({})} />
          </div>
        </div>

        <div className="overflow-x-auto lg:min-h-0 lg:flex-1 lg:overflow-auto">
        {isLoading ? (
          <div className="p-5"><Skeleton className="h-64 w-full" /></div>
        ) : paged.total === 0 ? (
          <p className="py-14 text-center text-sm text-muted">
            {holdings.length ? 'No holdings match your filters.' : 'No holdings available.'}
          </p>
        ) : view === 'list' && !isPhone ? (
          <HoldingsList rows={paged.rows} sortKey={sortKey} sortDir={sortDir} onSort={sortFromHeader} onEdit={(h) => setDialog(manualIdOf(h) !== null ? { id: manualIdOf(h)! } : { synced: h })} onDelete={setRemoving} />
        ) : (
          <HoldingsGrid rows={paged.rows} />
        )}
        </div>

        {paged.total > 0 && (
          <div className="flex shrink-0 flex-col gap-3 border-t border-border px-5 py-2.5 text-sm sm:flex-row sm:items-center sm:justify-between">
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
      {dialog && <ManualInvestmentDialog id={dialog.id} synced={dialog.synced} assetTypes={types} onClose={() => setDialog(null)} />}
      {removing && <RemoveHoldingDialog h={removing} onClose={() => setRemoving(null)} />}
    </div>
  );
}

function Filter({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[0.6875rem] font-medium text-muted">{label}</span>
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
