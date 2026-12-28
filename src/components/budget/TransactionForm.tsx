import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/input';
import { useDeleteTransaction, useSaveTransaction } from '@/hooks/usePortfolio';
import type { AccountRef, BudgetAccount, BudgetCategoryView, BudgetKind, BudgetTransaction, Currency } from '@/lib/api';
import { accountKey, fmtAmount, localDate, parseAccountKey, parseEntry } from '@/lib/budget';
import { cn } from '@/lib/utils';

const OTHER = '__other__';

export type EntryType = BudgetKind | 'transfer';

/** Income / Expense / Transfer: what a new entry is. An entry being edited can't change between a transaction and a transfer. */
export function EntryTypeToggle({ value, onChange, withTransfer }: { value: EntryType; onChange: (t: EntryType) => void; withTransfer: boolean }) {
  const types: EntryType[] = withTransfer ? ['income', 'expense', 'transfer'] : ['income', 'expense'];
  return (
    <div className="flex w-fit overflow-hidden rounded-lg border border-border" role="group" aria-label="Type">
      {types.map((k) => (
        <button
          key={k}
          type="button"
          aria-pressed={value === k}
          onClick={() => onChange(k)}
          className={cn('h-8 px-3 text-xs transition-colors', value === k ? 'bg-brand-soft font-medium text-brand-ink' : 'text-muted hover:bg-background')}
        >
          {k === 'expense' ? 'Expense' : k === 'income' ? 'Income' : 'Transfer'}
        </button>
      ))}
    </div>
  );
}

/** A date inside `month`: today when the month is the current one, else its first day. */
function defaultDate(month: string) {
  const today = localDate();
  return today.startsWith(month) ? today : `${month}-01`;
}

/** Add or edit one transaction: what it was for (category and line), when, how much, and from which account. */
export function TransactionForm({ categories, accounts, month, initial, presetCategoryId, presetKind, onTransfer, usdInr = null, onDone }: {
  categories: BudgetCategoryView[];
  /** Today's USD → INR, to pre-fill the rate for a dollar entry. */
  usdInr?: number | null;
  accounts: BudgetAccount[];
  month: string;
  initial?: BudgetTransaction;
  presetCategoryId?: number;
  /** Income or expense to start a new entry as (coming back from Transfer). */
  presetKind?: BudgetKind;
  /** Switches a new entry to a transfer between your own accounts. */
  onTransfer?: () => void;
  onDone: () => void;
}) {
  const save = useSaveTransaction();
  const del = useDeleteTransaction();
  const startCat = categories.find((c) => c.id === (initial?.categoryId ?? presetCategoryId));
  const [kind, setKind] = useState<BudgetKind>(startCat?.kind ?? presetKind ?? 'expense');
  const [categoryId, setCategoryId] = useState<number | ''>(startCat?.id ?? '');
  const [itemId, setItemId] = useState<number | ''>(initial?.itemId ?? '');
  const [date, setDate] = useState(initial?.date ?? defaultDate(month));
  const [amount, setAmount] = useState(fmtAmount(initial?.amount ?? null));
  const [currency, setCurrency] = useState<Currency>(initial?.currency ?? 'INR');
  const [usd, setUsd] = useState(fmtAmount(initial?.foreignAmount ?? null));
  const [rate, setRate] = useState(String(initial?.fxRate ?? usdInr ?? ''));
  const usdValue = parseEntry(usd);
  const rateValue = Number(rate.replace(/[₹,\s]/g, ''));
  const inrFromUsd = usdValue && rateValue > 0 ? Math.round(usdValue * rateValue * 100) / 100 : null;
  const chooseCurrency = (c: Currency) => {
    setCurrency(c);
    if (c === 'USD' && !rate && usdInr) setRate(String(usdInr));
  };
  const [account, setAccount] = useState(initial?.account ? accountKey(initial.account) : '');
  const [otherName, setOtherName] = useState('');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [confirming, setConfirming] = useState(false);

  const cats = categories.filter((c) => c.kind === kind);
  const cat = categories.find((c) => c.id === categoryId);
  const banks = accounts.filter((a) => a.kind === 'bank');
  const cards = accounts.filter((a) => a.kind === 'credit_card');
  const wallets = accounts.filter((a) => a.kind === 'wallet');
  const rest = accounts.filter((a) => a.kind !== 'bank' && a.kind !== 'credit_card' && a.kind !== 'wallet');

  const submit = (ev: FormEvent) => {
    ev.preventDefault();
    const e: Record<string, string> = {};
    const amt = currency === 'USD' ? inrFromUsd : parseEntry(amount);
    if (currency === 'USD') {
      if (!usdValue) e.amount = 'Enter an amount above $0';
      else if (!(rateValue > 0)) e.amount = 'Enter the rate (₹ per $)';
    } else if (!amt) e.amount = 'Enter an amount above ₹0';
    if (!cat) e.category = 'Pick a category';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) e.date = 'Pick a date';
    let acct: AccountRef | null = account ? parseAccountKey(account) : null;
    if (!account) e.account = kind === 'expense' ? 'Pick the account this was paid from' : 'Pick the account this came into';
    if (account === OTHER) {
      if (!otherName.trim()) e.account = 'Name the account';
      acct = { kind: 'other', name: otherName.trim() };
    }
    setErrors(e);
    if (Object.keys(e).length || !amt || !cat) return;
    save.mutate(
      {
        id: initial?.id,
        txn: {
          date, amount: amt, categoryId: cat.id, itemId: itemId === '' ? null : itemId, account: acct, description: description.trim() || null,
          currency,
          foreignAmount: currency === 'USD' ? usdValue! : null,
          fxRate: currency === 'USD' ? rateValue : null,
        },
      },
      { onSuccess: onDone },
    );
  };
  const err = (k: string) => errors[k] && <p className="mt-1 text-xs text-loss-ink">{errors[k]}</p>;
  // Every field gets the same label line, so the inputs in a row line up.
  const label = (text: string, optional = false, htmlFor?: string) => (
    <label htmlFor={htmlFor} className="block text-xs font-medium text-muted">
      {text}{optional && <span className="font-normal text-muted/70"> · optional</span>}
    </label>
  );
  const field = 'mt-1 h-9 w-full';

  return (
    <form onSubmit={submit} noValidate className="space-y-4" aria-label={initial ? 'Edit transaction' : 'Add transaction'}>
      <EntryTypeToggle
        value={kind}
        withTransfer={!initial && !!onTransfer}
        onChange={(k) => {
          if (k === 'transfer') return onTransfer?.();
          setKind(k);
          if (cat?.kind !== k) {
            setCategoryId('');
            setItemId('');
          }
        }}
      />

      <div className="grid gap-x-4 gap-y-3 sm:grid-cols-2">
        <div>
          {label('Amount', false, 'txn-amount')}
          <div className="relative mt-1">
            <Input
              id="txn-amount"
              className="h-9 w-full pr-16"
              inputMode="decimal"
              placeholder={currency === 'USD' ? '5.16' : '1,250'}
              value={currency === 'USD' ? usd : amount}
              onChange={(e) => (currency === 'USD' ? setUsd(e.target.value) : setAmount(e.target.value))}
              autoFocus
            />
            {/* ₹ / $ sits inside the field so it doesn't push the label out of line. */}
            <div className="absolute inset-y-1.5 right-1.5 flex overflow-hidden rounded-md border border-border" role="group" aria-label="Currency">
              {(['INR', 'USD'] as const).map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-pressed={currency === c}
                  aria-label={c === 'INR' ? 'Rupees' : 'Dollars'}
                  onClick={() => chooseCurrency(c)}
                  className={cn('w-6 text-xs transition-colors', currency === c ? 'bg-navy font-medium text-white' : 'text-muted hover:bg-background')}
                >
                  {c === 'INR' ? '₹' : '$'}
                </button>
              ))}
            </div>
          </div>
          {currency === 'USD' && (
            <div className="mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-1 whitespace-nowrap text-xs text-muted">
              <label htmlFor="txn-rate">at ₹</label>
              <Input id="txn-rate" aria-label="Rate, rupees per dollar" inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} className="h-7 w-20 px-2 text-xs" />
              <span>per $</span>
              {inrFromUsd !== null && <span className="font-medium text-ink tabular">= ₹{fmtAmount(inrFromUsd)}</span>}
            </div>
          )}
          {err('amount')}
        </div>
        <div>
          {label('Date', false, 'txn-date')}
          <Input id="txn-date" className={field} type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          {err('date')}
        </div>
        <div>
          {label('Category', false, 'txn-category')}
          <Select
            id="txn-category"
            className={field}
            value={categoryId}
            onChange={(e) => {
              setCategoryId(e.target.value ? Number(e.target.value) : '');
              setItemId('');
            }}
          >
            <option value="">Choose…</option>
            {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
          {err('category')}
        </div>
        <div>
          {label('Line', true, 'txn-line')}
          <Select id="txn-line" className={field} value={itemId} disabled={!cat} onChange={(e) => setItemId(e.target.value ? Number(e.target.value) : '')}>
            <option value="">Whole category</option>
            {cat?.items.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
          </Select>
        </div>
        <div>
          {label(kind === 'expense' ? 'Paid from' : 'Received in', false, 'txn-account')}
          <Select
            id="txn-account"
            className={field}
            value={account}
            onChange={(e) => {
              setAccount(e.target.value);
              // A dollar account is usually paid in dollars.
              const picked = accounts.find((a) => accountKey(a) === e.target.value);
              if (picked?.currency === 'USD' && !amount) chooseCurrency('USD');
            }}
          >
            <option value="" disabled>Pick an account</option>
            {banks.length > 0 && (
              <optgroup label="Bank accounts">
                {banks.map((a) => <option key={accountKey(a)} value={accountKey(a)}>{a.name}</option>)}
              </optgroup>
            )}
            {cards.length > 0 && kind === 'expense' && (
              <optgroup label="Credit cards">
                {cards.map((a) => <option key={accountKey(a)} value={accountKey(a)}>{a.name}</option>)}
              </optgroup>
            )}
            {wallets.length > 0 && (
              <optgroup label="Wallets">
                {wallets.map((a) => <option key={accountKey(a)} value={accountKey(a)}>{a.name}</option>)}
              </optgroup>
            )}
            {rest.map((a) => <option key={accountKey(a)} value={accountKey(a)}>{a.name}</option>)}
            <option value={OTHER}>Other account…</option>
          </Select>
          {account === OTHER && (
            <Input className="mt-2 h-9 w-full" placeholder="Account name, e.g. Paytm wallet" maxLength={120} value={otherName} onChange={(e) => setOtherName(e.target.value)} aria-label="Other account name" />
          )}
          {err('account')}
        </div>
        <div>
          {label('Description', true, 'txn-description')}
          <Input id="txn-description" className={field} placeholder="DMart weekly shop" maxLength={200} value={description} onChange={(e) => setDescription(e.target.value)} />
        </div>
      </div>

      {(save.error || del.error) && <p className="text-sm text-loss-ink" role="alert">{(save.error ?? del.error)?.message}</p>}
      <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
        {initial &&
          (confirming ? (
            <span className="inline-flex items-center gap-1">
              <Button size="sm" type="button" variant="destructive" disabled={del.isPending} onClick={() => del.mutate(initial.id, { onSuccess: onDone })}>Delete</Button>
              <Button size="sm" type="button" variant="ghost" onClick={() => setConfirming(false)}>Keep</Button>
            </span>
          ) : (
            <Button size="sm" type="button" variant="ghost" className="text-loss-ink" onClick={() => setConfirming(true)}>Delete</Button>
          ))}
        <span className="ml-auto flex gap-2">
          <Button size="sm" type="button" variant="outline" onClick={onDone}>Cancel</Button>
          <Button size="sm" type="submit" disabled={save.isPending}>{save.isPending ? 'Saving…' : initial ? 'Save changes' : 'Add transaction'}</Button>
        </span>
      </div>
    </form>
  );
}
