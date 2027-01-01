import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Pencil, Plus, Trash2 } from 'lucide-react';
import { useEffect, useId, useMemo, useState } from 'react';
import { AllocationDonut, PHYSICAL_ASSET_TYPES } from '@/components/AllocationDonut';
import { ManualInvestmentDialog } from '@/components/ManualInvestments';
import { Change, Money } from '@/components/Money';
import { ReturnBar } from '@/components/ReturnBar';
import { LoadError, NoData } from '@/components/states';
import { HoldingsKpis } from '@/pages/HoldingsPage';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { IconButton } from '@/components/ui/icon-button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { useHoldings } from '@/hooks/usePortfolio';
import { api, type AllocationSlice, type DepositInfo, type Holding } from '@/lib/api';
import { maturityPhrase } from '@/lib/deposit';
import { formatDate, formatINR, formatShare } from '@/lib/format';
import { summarizeByType, summarizeHoldings, type TypeSummary } from '@/lib/holdings';
import { cn } from '@/lib/utils';

const FINANCIAL_KEY = 'investments-financial-only';
const readFinancial = () => {
  try {
    return localStorage.getItem(FINANCIAL_KEY) === '1';
  } catch {
    return false;
  }
};

/** A manual investment's own id, from its holding id ("manual-12" → 12). */
const manualIdOf = (h: Holding) => (h.source === 'manual' ? Number(h.id.replace(/^manual-/, '')) : null);

/** An asset class as a tile, like a Budget category: open it with its title, add to it with +. */
/** An asset class worth nothing (only ₹0 holdings): the one kind of tile that offers Delete. */
const isEmptyClass = (t: TypeSummary) => !t.currentValue;

/** Removes an empty asset class: your own entries in it are deleted, synced ones are left out from now on. */
function RemoveClassDialog({ t, rows, onClose }: { t: TypeSummary; rows: Holding[]; onClose: () => void }) {
  const qc = useQueryClient();
  const remove = useMutation({
    mutationFn: async () => {
      for (const h of rows) {
        const id = manualIdOf(h);
        if (id !== null) await api.deleteManualInvestment(id);
        else await api.hideHolding(h.assetName, h.broker);
      }
    },
    onSuccess: () => {
      qc.invalidateQueries();
      onClose();
    },
  });
  return (
    <Dialog title={`Delete ${t.assetType}?`} onClose={onClose} className="max-w-md">
      <p className="text-sm text-muted">
        Its {rows.length} holding{rows.length === 1 ? '' : 's'} ({rows.map((h) => h.assetName).join(', ')}) are worth ₹0.
        Your own entries are deleted; synced ones stay in INDmoney or Upstox but are left out of PaisaTrack, including after future syncs.
      </p>
      {remove.error && <p className="mt-2 text-sm text-loss-ink" role="alert">{remove.error.message}</p>}
      <div className="mt-4 flex justify-end gap-2 border-t border-border pt-3">
        <Button size="sm" variant="outline" onClick={onClose}>Cancel</Button>
        <Button size="sm" variant="destructive" disabled={remove.isPending} onClick={() => remove.mutate()}>{remove.isPending ? 'Deleting…' : 'Delete'}</Button>
      </div>
    </Dialog>
  );
}

/** Renames an asset class; picking a name that already exists merges the two classes. */
function RenameClassDialog({ from, classes, onClose, onRenamed }: { from: string; classes: string[]; onClose: () => void; onRenamed: (to: string) => void }) {
  const qc = useQueryClient();
  const [name, setName] = useState(from);
  const listId = useId();
  const to = name.trim();
  const merging = to !== from && classes.includes(to);
  const rename = useMutation({
    mutationFn: () => api.renameAssetType(from, to),
    onSuccess: () => {
      qc.invalidateQueries();
      onRenamed(to);
      onClose();
    },
  });
  return (
    <Dialog title={`Rename ${from}`} onClose={onClose} className="max-w-md">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (to && to !== from) rename.mutate();
        }}
        className="space-y-3"
      >
        <label className="block">
          <span className="block text-xs font-medium text-muted">Asset class name</span>
          <Input className="mt-1 h-9 w-full" list={listId} maxLength={60} value={name} onChange={(e) => setName(e.target.value)} autoFocus />
          <datalist id={listId}>{classes.filter((c) => c !== from).map((c) => <option key={c} value={c} />)}</datalist>
        </label>
        {merging && <p className="text-xs text-muted">{from} will be merged into {to}.</p>}
        {rename.error && <p className="text-sm text-loss-ink" role="alert">{rename.error.message}</p>}
        <div className="flex justify-end gap-2 border-t border-border pt-3">
          <Button size="sm" type="button" variant="outline" onClick={onClose}>Cancel</Button>
          <Button size="sm" type="submit" disabled={!to || to === from || rename.isPending}>
            {rename.isPending ? 'Saving…' : merging ? 'Merge' : 'Rename'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

function ClassTile({ t, share, onOpen, onAdd, onDelete, onRename }: {
  t: TypeSummary; share: number | null; onOpen: () => void; onAdd: () => void; onDelete: () => void; onRename: () => void;
}) {
  return (
    <li className="flex flex-col gap-1.5 rounded-xl border border-border bg-surface px-3 py-2.5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <button
            type="button"
            onClick={onOpen}
            aria-label={`Open ${t.assetType}`}
            title={`Open ${t.assetType}`}
            className="group/open -mx-1 flex max-w-full items-center gap-0.5 rounded-md px-1 text-left text-sm font-medium hover:text-brand-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
          >
            <span className="truncate">{t.assetType}</span>
            <ChevronRight className="size-4 shrink-0 text-muted transition-transform group-hover/open:translate-x-0.5 group-hover/open:text-brand-ink" aria-hidden />
          </button>
          <p className="text-xs text-muted tabular">{t.count} holding{t.count === 1 ? '' : 's'} · {formatShare(share)}</p>
        </div>
        <span className="flex shrink-0 items-center">
          <IconButton label={`Rename ${t.assetType}`} icon={<Pencil />} variant="ghost" className="size-7 text-muted" onClick={onRename} />
          {isEmptyClass(t) && (
            <IconButton label={`Delete ${t.assetType}`} icon={<Trash2 />} variant="ghost" className="size-7 text-muted hover:text-loss-ink" onClick={onDelete} />
          )}
          <IconButton label={`Add investment to ${t.assetType}`} icon={<Plus />} variant="ghost" className="size-7" onClick={onAdd} />
        </span>
      </div>
      <div className="text-lg font-semibold leading-tight tracking-tight"><Money value={t.currentValue} whole /></div>
      <ReturnBar pct={t.returnPct} />
      <p className="text-xs text-muted tabular">
        {t.investedCovered === null ? 'No purchase cost reported' : (
          <>{formatINR(t.investedCovered, { whole: true })} invested · <Change value={t.profitLoss} kind="money" whole showIcon={false} /></>
        )}
      </p>
    </li>
  );
}

/** One asset class opened in place of the tiles: its holdings, best return first. */
/** One fixed deposit's terms under its name: rate, maturity, time left and the amount at maturity. */
function DepositLine({ d }: { d: DepositInfo }) {
  const matured = d.daysToMaturity <= 0;
  return (
    <span className={cn('mt-0.5 block text-xs tabular', matured ? 'font-medium text-loss-ink' : 'text-muted')}>
      {d.interestRate}% · {maturityPhrase(d.daysToMaturity)} · {formatDate(d.maturityDate)}
      {d.maturityValue !== null && <> · {formatINR(d.maturityValue, { whole: true })} at maturity</>}
    </span>
  );
}

function ClassOpen({ t, rows, onBack, onAdd, onEdit }: {
  t: TypeSummary;
  rows: Holding[];
  onBack: () => void;
  onAdd: () => void;
  onEdit: (manualId: number) => void;
}) {
  const sorted = [...rows].sort((a, b) => (b.returnPct ?? -Infinity) - (a.returnPct ?? -Infinity));
  return (
    <>
      <CardHeader className="flex-row items-center justify-between gap-3 border-b border-border py-3">
        <div className="min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label={`Back to asset classes from ${t.assetType}`}
            className="-mx-1 flex items-center gap-0.5 rounded-md px-1 text-sm font-semibold hover:text-brand-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
          >
            <ChevronLeft className="size-4 text-muted" aria-hidden /> {t.assetType}
          </button>
          <p className="ml-4 text-xs text-muted tabular">
            <Money value={t.currentValue} whole /> · {t.count} holding{t.count === 1 ? '' : 's'}
            {t.returnPct !== null && <> · <Change value={t.returnPct} kind="pct" showIcon={false} /></>}
          </p>
        </div>
        <IconButton label={`Add investment to ${t.assetType}`} icon={<Plus />} variant="outline" className="size-8" onClick={onAdd} />
      </CardHeader>
      <div className="overflow-x-auto lg:min-h-0 lg:flex-1 lg:overflow-auto">
        <table className="w-full min-w-[40rem] table-fixed text-sm" aria-label={`${t.assetType} holdings`}>
          <thead className="sticky top-0 z-10 bg-background shadow-[inset_0_-1px_0_var(--color-border)]">
            <tr className="text-xs font-semibold text-ink">
              <th className="py-2.5 pl-5 pr-3 text-left">Name</th>
              <th className="w-32 px-3 text-right">Invested</th>
              <th className="w-32 px-3 text-right">Current value</th>
              <th className="w-32 px-3 text-right">Gain / loss</th>
              <th className="w-52 px-3 text-left">Return</th>
              <th className="w-10 pr-4"><span className="sr-only">Edit</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {sorted.map((h) => {
              const manualId = manualIdOf(h);
              return (
                <tr key={h.id} className="hover:bg-background/60">
                  <td className="py-2.5 pl-5 pr-3">
                    <span className="block truncate font-medium" title={h.assetName}>{h.assetName}</span>
                    {h.deposit && <DepositLine d={h.deposit} />}
                  </td>
                  <td className="whitespace-nowrap px-3 text-right tabular">
                    {h.investedAmount === null ? <span className="text-muted">—</span> : <Money value={h.investedAmount} whole />}
                  </td>
                  <td className="whitespace-nowrap px-3 text-right font-semibold"><Money value={h.currentValue} whole /></td>
                  <td className="whitespace-nowrap px-3 text-right">
                    {h.profitLoss === null ? <span className="text-muted">—</span> : <Change value={h.profitLoss} kind="money" whole showIcon={false} />}
                  </td>
                  <td className="px-3"><ReturnBar pct={h.returnPct} /></td>
                  <td className="pr-4 text-right">
                    {manualId !== null && (
                      <button
                        type="button"
                        onClick={() => onEdit(manualId)}
                        aria-label={`Edit ${h.assetName}`}
                        title="Edit"
                        className="inline-flex size-7 items-center justify-center rounded-md text-muted hover:bg-background hover:text-ink"
                      >
                        <Pencil className="size-3.5" />
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}

/**
 * Investments by asset class, laid out like Budget: a summary row, a tile per class (open it to see its holdings,
 * + to add one by hand) and the allocation donut, whose slices open a class too.
 */
export function InvestmentsPage() {
  const holdings = useHoldings();
  const [financialOnly, setFinancialOnly] = useState(readFinancial);
  const [open, setOpen] = useState<string | null>(null);
  const [dialog, setDialog] = useState<{ id?: number; assetType?: string } | null>(null);
  const [removing, setRemoving] = useState<TypeSummary | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(FINANCIAL_KEY, financialOnly ? '1' : '0');
    } catch {
      /* storage unavailable: the switch lasts for this visit */
    }
  }, [financialOnly]);

  const all = useMemo(() => holdings.data?.holdings ?? [], [holdings.data]);
  const hasPhysical = all.some((h) => PHYSICAL_ASSET_TYPES.has(h.assetType));
  const visible = useMemo(
    () => (financialOnly ? all.filter((h) => !PHYSICAL_ASSET_TYPES.has(h.assetType)) : all),
    [all, financialOnly],
  );
  const totals = useMemo(() => summarizeHoldings(visible), [visible]);
  const classes = useMemo(() => summarizeByType(visible), [visible]);
  const slices: AllocationSlice[] = useMemo(
    () => summarizeByType(all).filter((t) => (t.currentValue ?? 0) > 0)
      .map((t) => ({ assetType: t.assetType, currentValue: t.currentValue!, percentage: 0, holdingsCount: t.count })),
    [all],
  );
  const assetTypes = useMemo(() => [...new Set(all.map((h) => h.assetType))], [all]);
  const shareOf = (t: TypeSummary) => (totals.totalCurrentValue && t.currentValue !== null ? (t.currentValue / totals.totalCurrentValue) * 100 : null);
  const opened = classes.find((t) => t.assetType === open) ?? null;

  // A class hidden by the Financial switch can't stay open.
  useEffect(() => {
    if (open && !opened) setOpen(null);
  }, [open, opened]);

  if (holdings.error) return <LoadError error={holdings.error} />;
  if (holdings.data && !holdings.data.available) return <NoData reason={holdings.data.reason} />;

  return (
    // On large screens the page fills the window above the footer; the left card scrolls inside.
    <div className="space-y-4 lg:flex lg:min-h-0 lg:flex-1 lg:basis-0 lg:flex-col lg:gap-3 lg:space-y-0">
      {/* The same four tiles as Holdings, for the asset classes in view. */}
      <div className="shrink-0">{holdings.isLoading ? <Skeleton className="h-16 w-full" /> : <HoldingsKpis s={totals} />}</div>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:min-h-0 lg:flex-1 lg:grid-cols-3 lg:grid-rows-[minmax(0,1fr)]">
        <Card className="min-w-0 lg:col-span-2 lg:flex lg:min-h-0 lg:flex-col">
          {opened ? (
            <ClassOpen
              t={opened}
              rows={visible.filter((h) => h.assetType === opened.assetType)}
              onBack={() => setOpen(null)}
              onAdd={() => setDialog({ assetType: opened.assetType })}
              onEdit={(id) => setDialog({ id })}
            />
          ) : (
            <>
              <CardHeader className="flex-row items-center justify-between gap-3 border-b border-border py-3">
                <CardTitle>Asset classes</CardTitle>
                <span className="flex items-center gap-3">
                  {hasPhysical && (
                    <label className="inline-flex cursor-pointer select-none items-center gap-2 text-xs">
                      <span className="text-muted">Financial only</span>
                      <Switch checked={financialOnly} onChange={setFinancialOnly} label="Financial assets only (leave out real estate, vehicles and watches)" />
                    </label>
                  )}
                  <IconButton label="Add investment" icon={<Plus />} variant="outline" className="size-8" onClick={() => setDialog({})} />
                </span>
              </CardHeader>
              <CardContent className="pt-3 lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
                {holdings.isLoading ? <Skeleton className="h-48 w-full" /> : (
                  <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" aria-label="Asset classes">
                    {classes.map((t) => (
                      <ClassTile key={t.assetType} t={t} share={shareOf(t)} onOpen={() => setOpen(t.assetType)} onAdd={() => setDialog({ assetType: t.assetType })} onDelete={() => setRemoving(t)} onRename={() => setRenaming(t.assetType)} />
                    ))}
                  </ul>
                )}
              </CardContent>
            </>
          )}
        </Card>

        <Card className={cn('min-w-0 lg:flex lg:min-h-0 lg:flex-col')}>
          <CardHeader className="border-b border-border py-3">
            <CardTitle>Allocation</CardTitle>
          </CardHeader>
          <CardContent className="pt-3 lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
            {holdings.isLoading ? <Skeleton className="h-48 w-full" /> : (
              <AllocationDonut data={slices} financialOnly={financialOnly} onSelect={setOpen} compact stacked expandOther />
            )}
          </CardContent>
        </Card>
      </div>

      {renaming && (
        <RenameClassDialog
          from={renaming}
          classes={assetTypes}
          onClose={() => setRenaming(null)}
          onRenamed={(to) => open === renaming && setOpen(to)}
        />
      )}
      {removing && (
        <RemoveClassDialog t={removing} rows={visible.filter((h) => h.assetType === removing.assetType)} onClose={() => setRemoving(null)} />
      )}
      {dialog && <ManualInvestmentDialog id={dialog.id} assetType={dialog.assetType} assetTypes={assetTypes} onClose={() => setDialog(null)} />}
    </div>
  );
}
