import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/input';
import { useDeleteTransfer, useSaveTransfer } from '@/hooks/usePortfolio';
import type { BudgetAccount, BudgetKind, BudgetTransfer } from '@/lib/api';
import { accountKey, fmtAmount, localDate, parseAccountKey, parseEntry } from '@/lib/budget';
import { formatINR } from '@/lib/format';
import { EntryTypeToggle } from './TransactionForm';

function defaultDate(month: string) {
  const today = localDate();
  return today.startsWith(month) ? today : `${month}-01`;
}

/**
 * Money moved between two of your own accounts: a card bill paid from savings, cash withdrawn, a wallet topped up.
 * Both balances move; it isn't income or spending, so the budget totals leave it out.
 */
export function TransferForm({ accounts, month, initial, onKind, onDone }: {
  accounts: BudgetAccount[];
  month: string;
  initial?: BudgetTransfer;
  /** Switches a new entry back to an income or an expense. */
  onKind?: (k: BudgetKind) => void;
  onDone: () => void;
}) {
  const save = useSaveTransfer();
  const del = useDeleteTransfer();
  const cards = accounts.filter((a) => a.kind === 'credit_card');
  const [amount, setAmount] = useState(fmtAmount(initial?.amount ?? null));
  const [from, setFrom] = useState(initial ? accountKey(initial.from) : '');
  // Paying a card bill is the usual transfer, so with one card it starts as the "to" account.
  const [to, setTo] = useState(initial ? accountKey(initial.to) : cards.length === 1 ? accountKey(cards[0]) : '');
  const [date, setDate] = useState(initial?.date ?? defaultDate(month));
  const [note, setNote] = useState(initial?.note ?? '');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [confirming, setConfirming] = useState(false);

  const toCard = accounts.find((a) => accountKey(a) === to && a.kind === 'credit_card');
  const owed = toCard ? (toCard.currency === 'INR' ? toCard.balance : toCard.balanceInr) : null;

  const submit = (ev: FormEvent) => {
    ev.preventDefault();
    const e: Record<string, string> = {};
    const amt = parseEntry(amount);
    if (!amt) e.amount = 'Enter an amount above ₹0';
    if (!from) e.from = 'Pick the account the money left';
    if (!to) e.to = 'Pick the account it went into';
    if (from && to && from === to) e.to = 'Pick two different accounts';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) e.date = 'Pick a date';
    const fromRef = from ? parseAccountKey(from) : null;
    const toRef = to ? parseAccountKey(to) : null;
    setErrors(e);
    if (Object.keys(e).length || !amt || !fromRef || !toRef) return;
    save.mutate({ id: initial?.id, transfer: { date, amount: amt, from: fromRef, to: toRef, note: note.trim() || null } }, { onSuccess: onDone });
  };

  const err = (k: string) => errors[k] && <p className="mt-1 text-xs text-loss-ink">{errors[k]}</p>;
  const label = (text: string, htmlFor: string, optional = false) => (
    <label htmlFor={htmlFor} className="block text-xs font-medium text-muted">
      {text}{optional && <span className="font-normal text-muted/70"> · optional</span>}
    </label>
  );
  const field = 'mt-1 h-9 w-full';
  const groups: [string, BudgetAccount[]][] = [
    ['Bank accounts', accounts.filter((a) => a.kind === 'bank')],
    ['Credit cards', cards],
    ['Wallets', accounts.filter((a) => a.kind === 'wallet')],
    ['Cash and other', accounts.filter((a) => a.kind === 'cash' || a.kind === 'other')],
  ];
  const options = groups.filter(([, list]) => list.length).map(([name, list]) => (
    <optgroup key={name} label={name}>
      {list.map((a) => <option key={accountKey(a)} value={accountKey(a)}>{a.name}</option>)}
    </optgroup>
  ));

  return (
    <form onSubmit={submit} noValidate className="space-y-4" aria-label={initial ? 'Edit transfer' : 'Add transfer'}>
      {!initial && onKind && <EntryTypeToggle value="transfer" withTransfer onChange={(k) => k !== 'transfer' && onKind(k)} />}
      <p className="text-xs text-muted">Money moved between your own accounts. Both balances change; it isn’t counted as income or spending.</p>

      <div className="grid gap-x-4 gap-y-3 sm:grid-cols-2">
        <div>
          {label('From', 'xfer-from')}
          <Select id="xfer-from" className={field} value={from} onChange={(e) => setFrom(e.target.value)}>
            <option value="" disabled>Pick an account</option>
            {options}
          </Select>
          {err('from')}
        </div>
        <div>
          {label('To', 'xfer-to')}
          <Select id="xfer-to" className={field} value={to} onChange={(e) => setTo(e.target.value)}>
            <option value="" disabled>Pick an account</option>
            {options}
          </Select>
          {err('to')}
        </div>
        <div>
          {label('Amount (₹)', 'xfer-amount')}
          <Input id="xfer-amount" className={field} inputMode="decimal" placeholder="12,000" value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus={!initial} />
          {toCard && owed !== null && owed > 0 && (
            <p className="mt-1 text-xs text-muted">
              {toCard.name} owes {formatINR(owed)}.{' '}
              <button type="button" className="font-medium text-brand-ink underline" onClick={() => setAmount(fmtAmount(Math.round(owed * 100) / 100))}>Pay in full</button>
            </p>
          )}
          {err('amount')}
        </div>
        <div>
          {label('Date', 'xfer-date')}
          <Input id="xfer-date" className={field} type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          {err('date')}
        </div>
        <div className="sm:col-span-2">
          {label('Note', 'xfer-note', true)}
          <Input id="xfer-note" className={field} placeholder="Card bill for November" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} />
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
          <Button size="sm" type="submit" disabled={save.isPending}>{save.isPending ? 'Saving…' : initial ? 'Save changes' : 'Add transfer'}</Button>
        </span>
      </div>
    </form>
  );
}
