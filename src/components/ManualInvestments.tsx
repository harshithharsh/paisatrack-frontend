import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useId, useState, type FormEvent } from 'react';
import { parseAmount } from '@/components/GoalForm';
import { Change, Money } from '@/components/Money';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useDeleteManualInvestment, useManualInvestments, useSaveManualInvestment } from '@/hooks/usePortfolio';
import type { ManualInvestment, ManualInvestmentInput } from '@/lib/api';
import { formatINR, formatQuantity } from '@/lib/format';

/** Common types offered in the asset type field, alongside the ones already in the portfolio. */
const SUGGESTED_TYPES = ['Fixed Deposits', 'Gold', 'Real Estate', 'Bonds', 'Mutual Funds', 'Indian Stocks', 'Crypto', 'Chit Fund', 'Others'];

const fmtAmount = (n: number | null | undefined) =>
  n === null || n === undefined ? '' : new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(n);

/** Optional amount: empty is "not provided", anything else must parse. 0 is allowed here. */
function parseOptional(text: string): { ok: boolean; value: number | null } {
  if (!text.trim()) return { ok: true, value: null };
  if (/^\s*₹?\s*0+(\.0+)?\s*$/.test(text)) return { ok: true, value: 0 };
  const v = parseAmount(text);
  return v === null ? { ok: false, value: null } : { ok: true, value: v };
}

export function validateManual(v: { name: string; assetType: string; quantity: string; invested: string; current: string }) {
  const e: Record<string, string> = {};
  if (!v.name.trim()) e.name = 'Give the investment a name';
  if (!v.assetType.trim()) e.assetType = 'Pick or type an asset type';
  if (!parseOptional(v.current).ok || !v.current.trim()) e.current = 'Enter the current value in ₹';
  if (!parseOptional(v.invested).ok) e.invested = 'Enter an amount in ₹, or leave it empty';
  if (v.quantity.trim() && !(Number(v.quantity.replace(/,/g, '')) >= 0)) e.quantity = 'Enter a number, or leave it empty';
  return e;
}

export function ManualInvestmentForm({
  initial,
  assetTypes,
  submitting,
  serverError,
  onSubmit,
  onCancel,
}: {
  initial?: ManualInvestmentInput;
  assetTypes: string[];
  submitting?: boolean;
  serverError?: string | null;
  onSubmit: (m: ManualInvestmentInput) => void;
  onCancel: () => void;
}) {
  const listId = useId();
  const [name, setName] = useState(initial?.name ?? '');
  const [assetType, setAssetType] = useState(initial?.assetType ?? '');
  const [quantity, setQuantity] = useState(initial?.quantity != null ? String(initial.quantity) : '');
  const [invested, setInvested] = useState(fmtAmount(initial?.investedAmount));
  const [current, setCurrent] = useState(fmtAmount(initial?.currentValue));
  const [errors, setErrors] = useState<Record<string, string>>({});

  const options = [...new Set([...assetTypes, ...SUGGESTED_TYPES])];
  const cur = parseOptional(current).value;
  const inv = parseOptional(invested).value;
  const pnl = cur !== null && inv !== null ? cur - inv : null;

  const submit = (ev: FormEvent) => {
    ev.preventDefault();
    const e = validateManual({ name, assetType, quantity, invested, current });
    setErrors(e);
    if (Object.keys(e).length) return;
    onSubmit({
      name: name.trim(),
      assetType: assetType.trim(),
      quantity: quantity.trim() ? Number(quantity.replace(/,/g, '')) : null,
      investedAmount: inv,
      currentValue: cur!,
    });
  };
  const err = (k: string) => errors[k] && <p className="mt-1 text-xs text-loss-ink">{errors[k]}</p>;

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <label className="block lg:col-span-2">
          <span className="text-sm font-medium">Name</span>
          <Input className="mt-1 w-full" placeholder="e.g. SBI Fixed Deposit" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} />
          {err('name')}
        </label>
        <label className="block">
          <span className="text-sm font-medium">Asset type</span>
          <Input className="mt-1 w-full" list={listId} placeholder="e.g. Fixed Deposits" value={assetType} maxLength={60} onChange={(e) => setAssetType(e.target.value)} />
          <datalist id={listId}>{options.map((t) => <option key={t} value={t} />)}</datalist>
          {err('assetType')}
        </label>
        <label className="block">
          <span className="text-sm font-medium">Current value (₹)</span>
          <Input className="mt-1 w-full" inputMode="decimal" placeholder="e.g. 1,07,500" value={current} onChange={(e) => setCurrent(e.target.value)} />
          {err('current')}
        </label>
        <label className="block">
          <span className="text-sm font-medium">Invested (₹) <span className="font-normal text-muted">optional</span></span>
          <Input className="mt-1 w-full" inputMode="decimal" placeholder="e.g. 1,00,000" value={invested} onChange={(e) => setInvested(e.target.value)} />
          {err('invested')}
        </label>
        <label className="block sm:col-span-1">
          <span className="text-sm font-medium">Quantity <span className="font-normal text-muted">optional</span></span>
          <Input className="mt-1 w-full" inputMode="decimal" placeholder="units, grams…" value={quantity} onChange={(e) => setQuantity(e.target.value)} />
          {err('quantity')}
        </label>
      </div>
      <p className="text-sm text-muted">
        {pnl === null ? 'Add the invested amount to see profit / loss.' : <>Profit / loss: <Change value={pnl} kind="money" showIcon={false} /></>}
      </p>
      {serverError && <p className="text-sm text-loss-ink" role="alert">{serverError}</p>}
      <div className="flex gap-2">
        <Button type="submit" disabled={submitting}>{submitting ? 'Saving…' : initial ? 'Save changes' : 'Add investment'}</Button>
        <Button type="button" variant="outline" onClick={onCancel}>Cancel</Button>
      </div>
    </form>
  );
}

function Row({ m, onEdit }: { m: ManualInvestment; onEdit: () => void }) {
  const del = useDeleteManualInvestment();
  const [confirming, setConfirming] = useState(false);
  const pnl = m.investedAmount !== null ? m.currentValue - m.investedAmount : null;
  const ret = pnl !== null && m.investedAmount ? (pnl / m.investedAmount) * 100 : null;
  return (
    <TableRow>
      <TableCell className="font-medium">{m.name}</TableCell>
      <TableCell><Badge variant="neutral" className="whitespace-nowrap">{m.assetType}</Badge></TableCell>
      <TableCell className="tabular text-right">{m.quantity === null ? '—' : formatQuantity(m.quantity)}</TableCell>
      <TableCell className="text-right"><Money value={m.investedAmount} /></TableCell>
      <TableCell className="text-right font-medium"><Money value={m.currentValue} /></TableCell>
      <TableCell className="text-right"><Change value={pnl} kind="money" showIcon={false} /></TableCell>
      <TableCell className="text-right"><Change value={ret} kind="pct" /></TableCell>
      <TableCell className="text-right">
        {confirming ? (
          <span className="inline-flex items-center gap-1 whitespace-nowrap">
            <Button size="sm" variant="destructive" onClick={() => del.mutate(m.id)} disabled={del.isPending}>Delete</Button>
            <Button size="sm" variant="ghost" onClick={() => setConfirming(false)}>Keep</Button>
          </span>
        ) : (
          <span className="inline-flex gap-1">
            <Button size="icon" variant="ghost" aria-label={`Edit ${m.name}`} onClick={onEdit}><Pencil /></Button>
            <Button size="icon" variant="ghost" aria-label={`Delete ${m.name}`} onClick={() => setConfirming(true)}><Trash2 /></Button>
          </span>
        )}
      </TableCell>
    </TableRow>
  );
}

/** Investments INDmoney doesn't track, entered by hand. They count everywhere a synced holding does. */
export function ManualInvestmentsCard({ assetTypes }: { assetTypes: string[] }) {
  const { data, isLoading, error } = useManualInvestments();
  const save = useSaveManualInvestment();
  const [editing, setEditing] = useState<number | 'new' | null>(null);
  const items = data?.investments ?? [];
  const editingItem = typeof editing === 'number' ? items.find((m) => m.id === editing) : undefined;
  const close = () => {
    setEditing(null);
    save.reset();
  };

  return (
    <Card>
      <CardHeader className="flex-row items-start justify-between gap-4">
        <div>
          <CardTitle>Manual investments</CardTitle>
          <CardDescription>
            Investments INDmoney doesn't track. They count in your totals, allocation and goals, but not in INDmoney's net worth.
          </CardDescription>
        </div>
        {editing === null && (
          <Button size="sm" onClick={() => setEditing('new')}><Plus /> Add investment</Button>
        )}
      </CardHeader>
      <CardContent className="space-y-5">
        {editing !== null && (
          <div className="rounded-xl border border-border bg-background/60 p-4">
            <p className="mb-3 text-sm font-semibold">{editingItem ? `Edit “${editingItem.name}”` : 'New investment'}</p>
            <ManualInvestmentForm
              key={editing}
              initial={editingItem}
              assetTypes={assetTypes}
              submitting={save.isPending}
              serverError={save.error?.message ?? null}
              onCancel={close}
              onSubmit={(investment) => save.mutate({ id: editingItem?.id, investment }, { onSuccess: close })}
            />
          </div>
        )}
        {isLoading && <Skeleton className="h-16 w-full" />}
        {error && <p className="text-sm text-loss-ink">{error.message}</p>}
        {data && items.length === 0 && editing === null && (
          <p className="text-sm text-muted">No manual investments yet. Add an FD at another bank, physical gold, a chit fund, or anything else you hold outside INDmoney.</p>
        )}
        {items.length > 0 && (
          <Table>
            <TableHeader>
              <tr>
                <TableHead>Name</TableHead>
                <TableHead>Type</TableHead>
                <TableHead className="text-right">Quantity</TableHead>
                <TableHead className="text-right">Invested</TableHead>
                <TableHead className="text-right">Current value</TableHead>
                <TableHead className="text-right">Profit / Loss</TableHead>
                <TableHead className="text-right">Return</TableHead>
                <TableHead className="text-right"><span className="sr-only">Actions</span></TableHead>
              </tr>
            </TableHeader>
            <TableBody>
              {items.map((m) => <Row key={m.id} m={m} onEdit={() => setEditing(m.id)} />)}
            </TableBody>
          </Table>
        )}
        {items.length > 0 && (
          <p className="text-xs text-muted tabular">
            Total {formatINR(items.reduce((a, m) => a + m.currentValue, 0), { whole: true })} across {items.length} investment{items.length === 1 ? '' : 's'}.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
