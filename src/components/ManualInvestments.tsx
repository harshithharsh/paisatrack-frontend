import { useId, useState, type FormEvent } from 'react';
import { parseAmount } from '@/components/GoalForm';
import { Change } from '@/components/Money';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { useDeleteManualInvestment, useManualInvestments, useSaveManualInvestment } from '@/hooks/usePortfolio';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api, type DepositTerms, type Holding, type ManualInvestmentInput } from '@/lib/api';
import { daysBetween, depositValue, formatTerm, isDepositType, maturityPhrase, today } from '@/lib/deposit';
import { formatDate, formatINR } from '@/lib/format';

/** Common types offered in the asset type field, alongside the ones already in the portfolio. */
const SUGGESTED_TYPES = ['Fixed Deposits', 'Gold', 'Real Estate', 'Bonds', 'Mutual Funds', 'Indian Stocks', 'Crypto', 'Chit Fund', 'Watches', 'Others'];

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

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** The fixed deposit fields: all empty means no terms; otherwise maturity date and rate are needed. */
export function validateDeposit(v: { start: string; maturity: string; rate: string }) {
  const e: Record<string, string> = {};
  if (!v.start && !v.maturity && !v.rate.trim()) return e;
  const rate = Number(v.rate.replace('%', '').trim());
  if (!DATE.test(v.maturity)) e.maturity = 'Pick the date it matures';
  if (!v.rate.trim() || !(rate > 0 && rate <= 30)) e.rate = 'Enter the interest rate, e.g. 7.1';
  if (v.start && !DATE.test(v.start)) e.start = 'Pick the date it was opened, or leave it empty';
  if (v.start && DATE.test(v.maturity) && v.maturity <= v.start) e.maturity = 'The maturity date must be after the start date';
  return e;
}

export function ManualInvestmentForm({
  initial,
  defaultType = '',
  assetTypes,
  submitting,
  serverError,
  onSubmit,
  onCancel,
  onDelete,
  deleting,
}: {
  initial?: ManualInvestmentInput;
  /** Asset type filled in for a new investment (e.g. the tile it was added from). */
  defaultType?: string;
  assetTypes: string[];
  submitting?: boolean;
  serverError?: string | null;
  onSubmit: (m: ManualInvestmentInput) => void;
  onCancel: () => void;
  /** Shown only when editing. */
  onDelete?: () => void;
  deleting?: boolean;
}) {
  const listId = useId();
  const [name, setName] = useState(initial?.name ?? '');
  const [assetType, setAssetType] = useState(initial?.assetType ?? defaultType);
  const [quantity, setQuantity] = useState(initial?.quantity != null ? String(initial.quantity) : '');
  const [invested, setInvested] = useState(fmtAmount(initial?.investedAmount));
  const [current, setCurrent] = useState(fmtAmount(initial?.currentValue));
  const [start, setStart] = useState(initial?.deposit?.startDate ?? '');
  const [maturity, setMaturity] = useState(initial?.deposit?.maturityDate ?? '');
  const [rate, setRate] = useState(initial?.deposit ? String(initial.deposit.interestRate) : '');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [confirming, setConfirming] = useState(false);

  const options = [...new Set([...assetTypes, ...SUGGESTED_TYPES])];
  const cur = parseOptional(current).value;
  const inv = parseOptional(invested).value;
  const showDeposit = isDepositType(assetType) || !!initial?.deposit;
  const rateNum = Number(rate.replace('%', '').trim());
  const termsOk = showDeposit && DATE.test(maturity) && rateNum > 0 && rateNum <= 30 && (!start || (DATE.test(start) && maturity > start));
  const termDays = termsOk && start ? daysBetween(start, maturity) : null;
  const atMaturity = termDays !== null && inv !== null ? depositValue(inv, rateNum, termDays) : null;
  const estimateToday = termDays !== null && inv !== null
    ? depositValue(inv, rateNum, Math.min(Math.max(daysBetween(start, today()), 0), termDays)) : null;
  const curOrEstimate = !current.trim() && estimateToday !== null ? estimateToday : cur;
  const pnl = curOrEstimate !== null && inv !== null ? curOrEstimate - inv : null;

  const submit = (ev: FormEvent) => {
    ev.preventDefault();
    // An FD with its terms and invested amount can leave the current value empty: today's estimate is used.
    const valueText = !current.trim() && estimateToday !== null ? String(estimateToday) : current;
    const e = { ...validateManual({ name, assetType, quantity, invested, current: valueText }), ...(showDeposit ? validateDeposit({ start, maturity, rate }) : {}) };
    setErrors(e);
    if (Object.keys(e).length) return;
    const deposit: DepositTerms | null | undefined = !showDeposit
      ? undefined
      : maturity || rate.trim() || start ? { startDate: start || null, maturityDate: maturity, interestRate: rateNum } : null;
    onSubmit({
      name: name.trim(),
      assetType: assetType.trim(),
      quantity: quantity.trim() ? Number(quantity.replace(/,/g, '')) : null,
      investedAmount: inv,
      currentValue: curOrEstimate!,
      ...(deposit !== undefined ? { deposit } : {}),
    });
  };
  const err = (k: string) => errors[k] && <p className="mt-1 text-xs text-loss-ink">{errors[k]}</p>;
  const label = 'block text-xs font-medium text-muted';
  const field = 'mt-1 h-9 w-full';
  const optional = <span className="font-normal text-muted/70"> · optional</span>;

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <div className="grid gap-x-4 gap-y-3 sm:grid-cols-2">
        <label className="block sm:col-span-2">
          <span className={label}>Name</span>
          <Input className={field} placeholder="e.g. SBI Fixed Deposit" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} />
          {err('name')}
        </label>
        <label className="block">
          <span className={label}>Asset type</span>
          <Input className={field} list={listId} placeholder="e.g. Fixed Deposits" value={assetType} maxLength={60} onChange={(e) => setAssetType(e.target.value)} />
          <datalist id={listId}>{options.map((t) => <option key={t} value={t} />)}</datalist>
          {err('assetType')}
        </label>
        <label className="block">
          <span className={label}>Quantity{optional}</span>
          <Input className={field} inputMode="decimal" placeholder="units, grams…" value={quantity} onChange={(e) => setQuantity(e.target.value)} />
          {err('quantity')}
        </label>
        <label className="block">
          <span className={label}>Invested (₹){optional}</span>
          <Input className={field} inputMode="decimal" placeholder="e.g. 1,00,000" value={invested} onChange={(e) => setInvested(e.target.value)} />
          {err('invested')}
        </label>
        <label className="block">
          <span className={label}>Current value (₹)</span>
          <Input className={field} inputMode="decimal" placeholder={estimateToday !== null ? fmtAmount(estimateToday) : 'e.g. 1,07,500'} value={current} onChange={(e) => setCurrent(e.target.value)} />
          {err('current')}
        </label>
      </div>
      {showDeposit && (
        <fieldset className="space-y-3 rounded-lg border border-border px-3 pb-3 pt-2">
          <legend className="px-1 text-xs font-semibold text-ink">Deposit terms</legend>
          <div className="grid gap-x-4 gap-y-3 sm:grid-cols-3">
            <label className="block">
              <span className={label}>Start date{optional}</span>
              <Input className={field} type="date" value={start} max={maturity || undefined} onChange={(e) => setStart(e.target.value)} />
              {err('start')}
            </label>
            <label className="block">
              <span className={label}>Maturity date</span>
              <Input className={field} type="date" value={maturity} min={start || undefined} onChange={(e) => setMaturity(e.target.value)} />
              {err('maturity')}
            </label>
            <label className="block">
              <span className={label}>Interest (% a year)</span>
              <Input className={field} inputMode="decimal" placeholder="e.g. 7.1" value={rate} onChange={(e) => setRate(e.target.value)} />
              {err('rate')}
            </label>
          </div>
          {termsOk && (
            <p className="text-xs text-muted" aria-live="polite">
              {termDays !== null && <>Term {formatTerm(termDays)} · </>}
              {maturityPhrase(daysBetween(today(), maturity))} ({formatDate(maturity)})
              {atMaturity !== null && <> · About <span className="font-semibold text-ink">{formatINR(atMaturity)}</span> at maturity</>}
              {estimateToday !== null && !current.trim() && <> · Current value will be today’s estimate, {formatINR(estimateToday)}</>}
            </p>
          )}
          {termsOk && atMaturity === null && (
            <p className="text-xs text-muted">Add the start date and the invested amount to see the amount at maturity.</p>
          )}
        </fieldset>
      )}
      <p className="text-xs text-muted">
        {pnl === null ? 'Add the invested amount to see profit / loss.' : <>Profit / loss: <Change value={pnl} kind="money" showIcon={false} /></>}
      </p>
      {serverError && <p className="text-sm text-loss-ink" role="alert">{serverError}</p>}
      <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
        {onDelete &&
          (confirming ? (
            <span className="inline-flex items-center gap-1">
              <Button size="sm" type="button" variant="destructive" disabled={deleting} onClick={onDelete}>Delete</Button>
              <Button size="sm" type="button" variant="ghost" onClick={() => setConfirming(false)}>Keep</Button>
            </span>
          ) : (
            <Button size="sm" type="button" variant="ghost" className="text-loss-ink" onClick={() => setConfirming(true)}>Delete</Button>
          ))}
        <span className="ml-auto flex gap-2">
          <Button size="sm" type="button" variant="outline" onClick={onCancel}>Cancel</Button>
          <Button size="sm" type="submit" disabled={submitting}>{submitting ? 'Saving…' : initial ? 'Save changes' : 'Add investment'}</Button>
        </span>
      </div>
    </form>
  );
}

/** Add (no id) or edit one of your own investments in a dialog. Used from Holdings and the Investments tiles. */
export function ManualInvestmentDialog({ id, assetType, assetTypes, synced, onClose }: {
  id?: number;
  assetType?: string;
  assetTypes: string[];
  /**
   * A synced holding (INDmoney, Upstox) to edit. Saving keeps your figures as your own entry and leaves the synced
   * copy out from then on, so nothing counts twice and a sync doesn't overwrite your edit.
   */
  synced?: Holding;
  onClose: () => void;
}) {
  const { data } = useManualInvestments();
  const save = useSaveManualInvestment();
  const del = useDeleteManualInvestment();
  const qc = useQueryClient();
  const takeOver = useMutation({
    mutationFn: async (investment: ManualInvestmentInput) => {
      await api.createManualInvestment(investment);
      await api.hideHolding(synced!.assetName, synced!.broker);
    },
    onSuccess: () => {
      qc.invalidateQueries();
      onClose();
    },
  });
  const item = id === undefined ? undefined : data?.investments.find((m) => m.id === id);
  if (id !== undefined && !item) return null;
  if (synced) {
    const from = synced.source === 'upstox' || (synced.broker ?? '').toLowerCase() === 'upstox' ? 'Upstox' : 'INDmoney';
    return (
      <Dialog title={`Edit “${synced.assetName}”`} onClose={onClose}>
        <p className="mb-3 rounded-lg bg-background px-3 py-2 text-xs text-muted">
          From {from}. Saving keeps your figures as your own entry; {from}’s copy is left out from then on, so its value
          no longer updates by itself.
        </p>
        <ManualInvestmentForm
          initial={{
            name: synced.assetName, assetType: synced.assetType, quantity: synced.quantity,
            investedAmount: synced.investedAmount, currentValue: synced.currentValue ?? 0,
          }}
          assetTypes={assetTypes}
          submitting={takeOver.isPending}
          serverError={takeOver.error?.message ?? null}
          onCancel={onClose}
          onSubmit={(investment) => takeOver.mutate(investment)}
        />
      </Dialog>
    );
  }
  return (
    <Dialog title={item ? `Edit “${item.name}”` : assetType ? `Add to ${assetType}` : 'Add investment'} onClose={onClose}>
      <ManualInvestmentForm
        initial={item}
        defaultType={assetType}
        assetTypes={assetTypes}
        submitting={save.isPending}
        serverError={(save.error ?? del.error)?.message ?? null}
        onCancel={onClose}
        onSubmit={(investment) => save.mutate({ id: item?.id, investment }, { onSuccess: onClose })}
        onDelete={item ? () => del.mutate(item.id, { onSuccess: onClose }) : undefined}
        deleting={del.isPending}
      />
    </Dialog>
  );
}
