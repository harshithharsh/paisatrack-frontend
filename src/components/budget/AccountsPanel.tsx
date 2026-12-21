import { CreditCard, Landmark, Pencil, Plus, Trash2, Wallet, WalletCards } from 'lucide-react';
import { useEffect, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { IconButton } from '@/components/ui/icon-button';
import { Input, Select } from '@/components/ui/input';
import { useDeleteBudgetAccount, useSaveBudgetAccount } from '@/hooks/usePortfolio';
import { RewardsSection } from './RewardsSection';
import type { AccountKind, AccountRef, BudgetAccount, Currency } from '@/lib/api';
import { ACCOUNT_KIND_LABEL, fmtAmount } from '@/lib/budget';
import { formatDate, formatINR } from '@/lib/format';
import { cn } from '@/lib/utils';

/** A typed ₹ figure; minus allowed (an overdrawn account). Empty means "not entered"; undefined means unreadable. */
export function parseBalance(text: string): number | null | undefined {
  const t = text.replace(/[₹$,\s]/g, '');
  if (!t) return null;
  if (!/^-?\d+(\.\d{1,2})?$/.test(t)) return undefined;
  return Number(t);
}

/** Bank, cash and other balances added up, what cards owe, and the difference. Only accounts with a balance count. */
/** A balance in ₹: dollar accounts at today's rate (null without a rate). */
const inr = (a: BudgetAccount) => (a.currency === 'INR' ? a.balance : a.balanceInr);

/**
 * Cash & Bank is only bank accounts and cash; wallets and other accounts are shown with their own total
 * instead. Net Available is Cash & Bank minus what the cards owe.
 */
export function realMoney(accounts: BudgetAccount[]) {
  const mine = accounts.filter((a) => a.id !== null && inr(a) !== null);
  const sum = (xs: BudgetAccount[]) => xs.reduce((t, a) => t + inr(a)!, 0);
  const money = sum(mine.filter((a) => a.kind === 'bank' || a.kind === 'cash'));
  const owed = sum(mine.filter((a) => a.kind === 'credit_card'));
  const wallets = sum(mine.filter((a) => a.kind === 'wallet'));
  return { money, owed, net: money - owed, wallets, entered: mine.length, total: accounts.filter((a) => a.id !== null).length };
}

/** Your balance for one account. Saves when you leave the field or press Enter; Escape puts it back. */
/** "₹52,292" for a balance, empty for none. The ₹ is part of the text, so it sits right next to the number. */
const shown = (n: number | null, currency: Currency = 'INR') => (n === null ? '' : `${currency === 'USD' ? '$' : '₹'}${fmtAmount(n)}`);

function BalanceField({ account }: { account: BudgetAccount }) {
  const save = useSaveBudgetAccount();
  const [text, setText] = useState(shown(account.balance, account.currency));
  const [invalid, setInvalid] = useState(false);
  useEffect(() => setText(shown(account.balance, account.currency)), [account.balance, account.currency]);
  const commit = () => {
    const v = parseBalance(text);
    if (v === undefined) return setInvalid(true);
    setInvalid(false);
    if (v !== account.balance) save.mutate({ id: account.id!, account: { kind: account.kind, name: account.name, balance: v, currency: account.currency } });
  };
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') e.currentTarget.blur();
    if (e.key === 'Escape') {
      setText(shown(account.balance, account.currency));
      setInvalid(false);
    }
  };
  return (
    <Input
      aria-label={`${account.kind === 'credit_card' ? 'Amount owed on' : 'Balance of'} ${account.name}`}
      aria-invalid={invalid}
      title={invalid ? 'Enter an amount in ₹' : undefined}
      inputMode="decimal"
      placeholder="—"
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={onKey}
      // Always a box, so it reads as something you can edit.
      className={cn('h-8 w-32 text-right font-medium tabular', invalid && 'border-loss ring-2 ring-loss/30')}
    />
  );
}

/** INDmoney's figure, shown only when it differs from yours (that's when it's worth a look). */
function Reference({ a }: { a: BudgetAccount }) {
  const r = a.reference;
  if (!r || r.amount === null || (a.balance !== null && Math.round(a.balance) === Math.round(r.amount))) return null;
  return (
    <span className="text-xs text-muted tabular">
      {r.source === 'indmoney' ? 'INDmoney' : 'Liabilities'} {formatINR(r.amount, { whole: true })}
    </span>
  );
}

/** The rest of an account's detail, for the tooltip on its name: when you updated it, this month's flow, INDmoney's figure. */
export function accountDetails(a: BudgetAccount): string {
  const out: string[] = [];
  if (a.balanceUpdatedAt) {
    const since = a.sinceEntered;
    const money = (n: number) => (a.currency === 'USD' ? `$${n.toFixed(2)}` : formatINR(n, { whole: true }));
    const typed = formatDate(a.balanceUpdatedAt.slice(0, 10));
    out.push(
      since && since.count > 0 && a.enteredBalance != null
        ? `${money(a.enteredBalance)} typed ${typed}, ${since.change >= 0 ? '+' : '−'}${money(Math.abs(since.change))} from ${since.count} transaction${since.count === 1 ? '' : 's'} since`
        : `Updated ${typed}`,
    );
  }
  if (a.spent > 0) out.push(`−${formatINR(a.spent, { whole: true })} out this month`);
  if (a.received > 0) out.push(`+${formatINR(a.received, { whole: true })} in this month`);
  const r = a.reference;
  if (r && r.amount !== null) {
    out.push(`${r.source === 'indmoney' ? 'INDmoney' : 'Liabilities'} ${a.kind === 'credit_card' ? 'due ' : ''}${formatINR(r.amount, { whole: true })}${r.dueDate ? ` by ${formatDate(r.dueDate)}` : ''}`);
  }
  return out.join('\n');
}

function ManageRow({ a }: { a: BudgetAccount }) {
  const save = useSaveBudgetAccount();
  const del = useDeleteBudgetAccount();
  const [name, setName] = useState(a.name);
  const [confirming, setConfirming] = useState(false);
  useEffect(() => setName(a.name), [a.name]);
  const rename = () =>
    name.trim() && name.trim() !== a.name
      ? save.mutate({ id: a.id!, account: { kind: a.kind, name: name.trim(), balance: a.balance, currency: a.currency } })
      : setName(a.name);
  // Switching currency keeps the number; you'd then retype the balance in the new currency.
  const setCurrency = (currency: Currency) => save.mutate({ id: a.id!, account: { kind: a.kind, name: a.name, balance: a.balance, currency } });
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Select aria-label={`Currency of ${a.name}`} value={a.currency} onChange={(e) => setCurrency(e.target.value as Currency)} className="h-8 w-16 pr-6">
        <option value="INR">₹</option>
        <option value="USD">$</option>
      </Select>
      <Input aria-label={`Name of ${a.name}`} value={name} maxLength={120} onChange={(e) => setName(e.target.value)} onBlur={rename}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} className="h-8 min-w-0 flex-1" />
      {confirming ? (
        <span className="inline-flex items-center gap-1">
          <Button size="sm" variant="destructive" disabled={del.isPending} onClick={() => del.mutate(a.id!)}>Remove</Button>
          <Button size="sm" variant="ghost" onClick={() => setConfirming(false)}>Keep</Button>
        </span>
      ) : (
        <Button size="icon" variant="ghost" className="size-8" aria-label={`Remove ${a.name}`} onClick={() => setConfirming(true)}><Trash2 /></Button>
      )}
      {(save.error || del.error) && <p className="w-full text-xs text-loss-ink" role="alert">{(save.error ?? del.error)?.message}</p>}
    </div>
  );
}

function AccountRow({ a, managing, onPick }: { a: BudgetAccount; managing: boolean; onPick?: (a: AccountRef) => void }) {
  const save = useSaveBudgetAccount();
  if (a.id !== null && managing) return <li className="py-1.5"><ManageRow a={a} /></li>;
  return (
    <li className="group flex items-center justify-between gap-3 py-1.5">
      <div className="min-w-0 leading-tight" title={accountDetails(a) || undefined}>
        {onPick ? (
          <button type="button" onClick={() => onPick({ kind: a.kind, name: a.name })} aria-label={`Show ${a.name} transactions`}
            className="block max-w-full truncate text-left text-sm hover:text-brand-ink hover:underline">{a.name}</button>
        ) : (
          <p className="truncate text-sm">{a.name}</p>
        )}
        {a.currency === 'USD' && a.balanceInr !== null && <span className="text-xs text-muted tabular">≈ {formatINR(a.balanceInr, { whole: true })}</span>}
        <Reference a={a} />
      </div>
      {a.id !== null ? (
        <span className="flex items-center gap-1">
          <Pencil className="size-3 text-muted opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100" aria-hidden />
          <BalanceField account={a} />
        </span>
      ) : (
        <Button size="sm" variant="outline" disabled={save.isPending} title="Only on transactions so far"
          onClick={() => save.mutate({ account: { kind: a.kind, name: a.name, balance: null, currency: 'INR' } })}>
          Add to my list
        </Button>
      )}
    </li>
  );
}

function AddAccount({ onDone }: { onDone: () => void }) {
  const save = useSaveBudgetAccount();
  const [name, setName] = useState('');
  const [kind, setKind] = useState<AccountKind>('bank');
  const [currency, setCurrency] = useState<Currency>('INR');
  const [balance, setBalance] = useState('');
  const [err, setErr] = useState<string | null>(null);
  return (
    <form
      aria-label="Add account"
      className="space-y-2 rounded-xl border border-border p-3"
      onSubmit={(e) => {
        e.preventDefault();
        const b = parseBalance(balance);
        if (!name.trim()) return setErr('Give the account a name');
        if (b === undefined) return setErr(`Enter the balance in ${currency === 'USD' ? '$' : '₹'}, or leave it empty`);
        setErr(null);
        save.mutate({ account: { kind, name: name.trim(), balance: b, currency } }, { onSuccess: onDone });
      }}
    >
      <div className="flex flex-wrap gap-2">
        <Input aria-label="New account name" placeholder="e.g. Kotak salary account" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} className="h-8 min-w-0 flex-1" autoFocus />
        <Select aria-label="New account type" value={kind} onChange={(e) => setKind(e.target.value as AccountKind)} className="h-8">
          {(Object.keys(ACCOUNT_KIND_LABEL) as AccountKind[]).map((k) => <option key={k} value={k}>{ACCOUNT_KIND_LABEL[k]}</option>)}
        </Select>
        <Select aria-label="New account currency" value={currency} onChange={(e) => setCurrency(e.target.value as Currency)} className="h-8 w-16 pr-6">
          <option value="INR">₹</option>
          <option value="USD">$</option>
        </Select>
        <Input aria-label="New account balance" placeholder={`${kind === 'credit_card' ? 'Owed' : 'Balance'} ${currency === 'USD' ? '$' : '₹'}`} inputMode="decimal" value={balance}
          onChange={(e) => setBalance(e.target.value)} className="h-8 w-28 text-right" />
      </div>
      <div className="flex gap-2">
        <Button size="sm" type="submit" disabled={save.isPending}>{save.isPending ? 'Adding…' : 'Add account'}</Button>
        <Button size="sm" type="button" variant="ghost" onClick={onDone}>Cancel</Button>
      </div>
      {(err || save.error) && <p className="text-xs text-loss-ink" role="alert">{err ?? save.error?.message}</p>}
    </form>
  );
}

function Group({ title, icon, total, children }: { title: string; icon: ReactNode; total?: ReactNode; children: ReactNode }) {
  return (
    <section>
      <div className="mb-0.5 flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 text-[0.6875rem] font-medium uppercase tracking-wide text-muted [&_svg]:size-3.5">{icon}{title}</h3>
        {total && <span className="text-xs text-muted tabular">{total}</span>}
      </div>
      <ul>{children}</ul>
    </section>
  );
}

/**
 * Your accounts and the real money in them, as you enter it. INDmoney's figure for each account shows
 * underneath for reference only; it never changes your balance.
 */
export function AccountsPanel({ accounts, onPick }: { accounts: BudgetAccount[]; /** Click an account's name to list its transactions. */ onPick?: (a: AccountRef) => void }) {
  const [managing, setManaging] = useState(false);
  const [adding, setAdding] = useState(false);
  const t = realMoney(accounts);
  const banks = accounts.filter((a) => a.kind === 'bank');
  const cards = accounts.filter((a) => a.kind === 'credit_card');
  const wallets = accounts.filter((a) => a.kind === 'wallet');
  const rest = accounts.filter((a) => a.kind === 'cash' || a.kind === 'other');

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3 rounded-xl bg-background px-4 py-3">
        <dl className="grid grid-cols-3 gap-3 text-xs">
          <div><dt className="text-muted">Cash & Bank</dt><dd className="text-base font-semibold tabular">{formatINR(t.money, { whole: true })}</dd></div>
          <div><dt className="text-muted">Card Dues</dt><dd className="text-base font-semibold tabular">{formatINR(t.owed, { whole: true })}</dd></div>
          <div><dt className="text-muted">Net Available</dt><dd className={cn('text-base font-semibold tabular', t.net < 0 && 'text-loss-ink')}>{formatINR(t.net, { whole: true })}</dd></div>
        </dl>
        <div className="flex shrink-0 gap-1">
          <IconButton size="icon" variant={managing ? 'default' : 'ghost'} className="size-8" label={managing ? 'Done' : 'Rename or remove accounts'}
            icon={<Pencil />} aria-pressed={managing} onClick={() => setManaging(!managing)} />
          <IconButton size="icon" variant="ghost" className="size-8" label="Add account" icon={<Plus />} onClick={() => setAdding(true)} />
        </div>
      </div>
      {adding && <AddAccount onDone={() => setAdding(false)} />}
      {banks.length > 0 && <Group title="Bank accounts" icon={<Landmark />}>{banks.map((a) => <AccountRow key={`${a.kind}:${a.name}`} a={a} managing={managing} onPick={onPick} />)}</Group>}
      {cards.length > 0 && <Group title="Credit cards" icon={<CreditCard />}>{cards.map((a) => <AccountRow key={`${a.kind}:${a.name}`} a={a} managing={managing} onPick={onPick} />)}</Group>}
      {wallets.length > 0 && <Group title="Wallets" icon={<WalletCards />} total={t.wallets > 0 ? <>≈ {formatINR(t.wallets, { whole: true })}</> : undefined}>{wallets.map((a) => <AccountRow key={`${a.kind}:${a.name}`} a={a} managing={managing} onPick={onPick} />)}</Group>}
      {rest.length > 0 && <Group title="Cash and other" icon={<Wallet />}>{rest.map((a) => <AccountRow key={`${a.kind}:${a.name}`} a={a} managing={managing} onPick={onPick} />)}</Group>}
      <RewardsSection managing={managing} />
    </div>
  );
}
