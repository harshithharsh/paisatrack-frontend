import { CreditCard, Landmark, Plus } from 'lucide-react';
import { useState } from 'react';
import { AddAccount, ManageAccountRow } from '@/components/budget/AccountsPanel';
import { AddProgram, ManageRewardRow } from '@/components/budget/RewardsSection';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Select } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { useBudget, useRewards } from '@/hooks/usePortfolio';
import { api, type AccountKind, type BudgetAccount, type Currency } from '@/lib/api';
import { thisMonth } from '@/lib/budget';
import { CURRENCIES } from '@/lib/currencies';
import { getDisplay, perInrOf, saveDisplay, type DisplaySlot } from '@/lib/display';

/**
 * Default currency (every page) or budget currency (the Budget page, and where new entries start). Amounts stay as
 * recorded and are converted at today's rate; choosing one saves it to your account and redraws the page.
 */
export function CurrencySelect({ slot }: { slot: DisplaySlot }) {
  const current = getDisplay(slot).currency;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const choose = async (c: Currency) => {
    if (c === current) return;
    setBusy(true);
    setError(null);
    try {
      const perInr = c === 'INR' ? 1 : perInrOf(c, (await api.fx()).rates);
      if (perInr === null) throw new Error(`There’s no exchange rate for ${c} right now. Try again later.`);
      await (slot === 'app' ? api.setDisplayCurrency(c) : api.setBudgetCurrency(c));
      saveDisplay({ currency: c, perInr }, slot);
      window.location.reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Couldn’t change the currency.');
      setBusy(false);
    }
  };
  return (
    <span className="flex flex-col items-end gap-1">
      <Select
        aria-label={slot === 'app' ? 'Default currency' : 'Budget currency'}
        value={current}
        disabled={busy}
        onChange={(e) => choose(e.target.value)}
        className="h-8 w-56"
      >
        {CURRENCIES.map((c) => <option key={c.code} value={c.code}>{c.code} · {c.name}</option>)}
      </Select>
      {error && <span className="text-xs text-loss-ink" role="alert">{error}</span>}
    </span>
  );
}

const GROUPS: { title: string; kinds: AccountKind[] }[] = [
  { title: 'Bank accounts', kinds: ['bank'] },
  { title: 'Cash and other', kinds: ['cash', 'other'] },
  { title: 'Credit cards', kinds: ['credit_card'] },
  { title: 'Wallets', kinds: ['wallet'] },
];

/** Settings › Accounts: every account by type, to rename or remove, and buttons to add a bank account or a card. */
export function AccountsSettings() {
  const { data, isLoading } = useBudget(thisMonth());
  const [adding, setAdding] = useState<AccountKind | null>(null);
  const mine: BudgetAccount[] = data?.accounts.filter((a) => a.id !== null) ?? [];
  const startCurrency = getDisplay('budget').currency;
  return (
    <Card className="mx-auto w-full max-w-3xl">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-5 py-3">
        <h2 className="text-sm font-semibold">Accounts</h2>
        <span className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={() => setAdding('bank')}><Landmark /> Add account</Button>
          <Button size="sm" variant="outline" onClick={() => setAdding('credit_card')}><CreditCard /> Add credit card</Button>
        </span>
      </div>
      <div className="space-y-4 px-5 py-4">
        {adding && <AddAccount key={adding} startKind={adding} startCurrency={startCurrency} onDone={() => setAdding(null)} />}
        {isLoading && <Skeleton className="h-24 w-full" />}
        {data && !mine.length && !adding && <p className="text-sm text-muted">No accounts yet.</p>}
        {GROUPS.map((g) => {
          const list = mine.filter((a) => g.kinds.includes(a.kind));
          if (!list.length) return null;
          return (
            <section key={g.title} aria-label={g.title}>
              <h3 className="mb-1 text-[0.6875rem] font-medium uppercase tracking-wide text-muted">{g.title}</h3>
              <ul className="space-y-1.5">{list.map((a) => <li key={a.id}><ManageAccountRow a={a} /></li>)}</ul>
            </section>
          );
        })}
      </div>
    </Card>
  );
}

/** Settings › Reward programs: add a program, change its name, value or expiry, or remove it. */
export function RewardsSettings() {
  const { data, isLoading } = useRewards();
  const [adding, setAdding] = useState(false);
  const programs = data?.programs ?? [];
  return (
    <Card className="mx-auto w-full max-w-3xl">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-5 py-3">
        <h2 className="text-sm font-semibold">Reward programs</h2>
        <Button size="sm" variant="outline" onClick={() => setAdding(true)}><Plus /> Add program</Button>
      </div>
      <div className="space-y-2 px-5 py-4">
        {adding && <AddProgram onDone={() => setAdding(false)} />}
        {isLoading && <Skeleton className="h-16 w-full" />}
        {data && !programs.length && !adding && <p className="text-sm text-muted">No reward programs yet.</p>}
        {programs.length > 0 && <ul className="space-y-1.5">{programs.map((p) => <li key={p.id}><ManageRewardRow p={p} /></li>)}</ul>}
      </div>
    </Card>
  );
}
