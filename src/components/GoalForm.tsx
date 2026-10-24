import { Search, X } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { GoalHolding, GoalInput, GoalsResponse } from '@/lib/api';
import { formatINR } from '@/lib/format';
import { initialism } from '@/lib/holdings';
import { cn } from '@/lib/utils';

const todayIso = () => new Date().toLocaleDateString('en-CA');

/** Accepts "50,00,000", "₹5000000", "5000000.50". */
export function parseAmount(text: string): number | null {
  const cleaned = text.replace(/[₹,\s]/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const n = Number(cleaned);
  return n > 0 ? n : null;
}

export function validateGoal(v: { name: string; amount: string; date: string; types: string[]; holdings?: GoalHolding[] }): Record<string, string> {
  const e: Record<string, string> = {};
  if (!v.name.trim()) e.name = 'Give the goal a name';
  else if (v.name.trim().length > 80) e.name = 'Keep the name under 80 characters';
  if (parseAmount(v.amount) === null) e.amount = 'Enter a target amount in ₹, more than 0';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v.date)) e.date = 'Pick a target date';
  if (v.types.length === 0 && (v.holdings?.length ?? 0) === 0) e.types = 'Pick at least one asset type or holding that counts toward this goal';
  return e;
}

export function GoalForm({
  initial,
  available,
  availableHoldings = [],
  submitting,
  serverError,
  onSubmit,
  onCancel,
}: {
  initial?: GoalInput;
  available: GoalsResponse['availableAssetTypes'];
  availableHoldings?: GoalsResponse['availableHoldings'];
  submitting?: boolean;
  serverError?: string | null;
  onSubmit: (goal: GoalInput) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState(initial?.name ?? '');
  const [amount, setAmount] = useState(initial ? new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(initial.targetAmount) : '');
  const [date, setDate] = useState(initial?.targetDate ?? '');
  const [types, setTypes] = useState<string[]>(initial?.assetTypes ?? []);
  const [picked, setPicked] = useState<GoalHolding[]>(initial?.holdings ?? []);
  const [query, setQuery] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  // Keep asset types from an existing goal visible even if the latest sync no longer has them.
  const options = useMemo(() => {
    const known = new Map(available.map((a) => [a.assetType, a.currentValue]));
    for (const t of initial?.assetTypes ?? []) if (!known.has(t)) known.set(t, 0);
    return [...known].map(([assetType, currentValue]) => ({ assetType, currentValue }));
  }, [available, initial]);
  // Same rule as the backend: a holding counts once, whether matched by asset type or by tag.
  const valueOf = new Map(availableHoldings.map((h) => [h.key, h]));
  const countsToday =
    options.filter((o) => types.includes(o.assetType)).reduce((a, o) => a + o.currentValue, 0) +
    picked.filter((p) => !types.includes(p.assetType)).reduce((a, p) => a + (valueOf.get(p.key)?.currentValue ?? 0), 0);
  const term = query.trim().toLowerCase();
  const matches = term
    ? availableHoldings
        .filter(
          (h) =>
            !picked.some((p) => p.key === h.key) &&
            (`${h.name} ${h.assetType} ${h.broker ?? ''}`.toLowerCase().includes(term) ||
              (term.length >= 2 && !term.includes(' ') && initialism(h.name).startsWith(term))),
        )
        .slice(0, 8)
    : [];
  const parsed = parseAmount(amount);

  const toggle = (t: string) => setTypes((xs) => (xs.includes(t) ? xs.filter((x) => x !== t) : [...xs, t]));

  const submit = (ev: FormEvent) => {
    ev.preventDefault();
    const e = validateGoal({ name, amount, date, types, holdings: picked });
    setErrors(e);
    if (Object.keys(e).length === 0) onSubmit({ name: name.trim(), targetAmount: parsed!, targetDate: date, assetTypes: types, holdings: picked });
  };

  const err = (k: string) => errors[k] && <p className="mt-1 text-xs text-loss-ink">{errors[k]}</p>;

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-3">
        <label className="block sm:col-span-1">
          <span className="text-sm font-medium">Goal name</span>
          <Input className="mt-1 w-full" placeholder="e.g. Retirement" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} aria-invalid={!!errors.name} />
          {err('name')}
        </label>
        <label className="block">
          <span className="text-sm font-medium">Target amount (₹)</span>
          <Input className="mt-1 w-full" inputMode="decimal" placeholder="e.g. 50,00,000" value={amount} onChange={(e) => setAmount(e.target.value)} aria-invalid={!!errors.amount} />
          {parsed !== null ? <p className="mt-1 text-xs text-muted tabular">{formatINR(parsed)}</p> : err('amount')}
        </label>
        <label className="block">
          <span className="text-sm font-medium">Target date</span>
          <Input className="mt-1 w-full" type="date" min={initial ? undefined : todayIso()} value={date} onChange={(e) => setDate(e.target.value)} aria-invalid={!!errors.date} />
          {err('date')}
        </label>
      </div>

      <fieldset>
        <legend className="text-sm font-medium">Whole asset types that count</legend>
        {options.length === 0 ? (
          <p className="mt-2 text-sm text-muted">No asset types yet. Refresh your INDmoney data first.</p>
        ) : (
          <div className="mt-2 flex flex-wrap gap-2">
            {options.map((o) => {
              const on = types.includes(o.assetType);
              return (
                <button
                  key={o.assetType}
                  type="button"
                  role="checkbox"
                  aria-checked={on}
                  onClick={() => toggle(o.assetType)}
                  className={cn(
                    'rounded-full border px-3 py-1.5 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40',
                    on ? 'border-brand bg-brand-soft text-brand-ink' : 'border-border bg-surface text-ink hover:bg-background',
                  )}
                >
                  {o.assetType} <span className="text-xs text-muted tabular">{formatINR(o.currentValue, { whole: true })}</span>
                </button>
              );
            })}
          </div>
        )}
      </fieldset>

      <fieldset>
        <legend className="text-sm font-medium">Specific holdings that count <span className="font-normal text-muted">(optional)</span></legend>
        {picked.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-2">
            {picked.map((p) => {
              const viaType = types.includes(p.assetType);
              return (
                <span key={p.key} className="inline-flex items-center gap-1.5 rounded-full border border-brand bg-brand-soft py-1 pl-3 pr-1.5 text-sm text-brand-ink">
                  {p.name}
                  <span className="text-xs text-muted tabular">
                    {valueOf.has(p.key) ? formatINR(valueOf.get(p.key)!.currentValue, { whole: true }) : 'not in latest sync'}
                    {viaType ? ' · already counted via ' + p.assetType : ''}
                  </span>
                  <button type="button" aria-label={`Remove ${p.name}`} onClick={() => setPicked((xs) => xs.filter((x) => x.key !== p.key))} className="rounded-full p-0.5 hover:bg-brand/10">
                    <X className="size-3.5" />
                  </button>
                </span>
              );
            })}
          </div>
        )}
        <div className="relative mt-2 max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
          <Input
            className="w-full pl-9"
            placeholder="Search a fund, stock or ETF, e.g. HDFC ELSS"
            aria-label="Search holdings to add"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {matches.length > 0 && (
            <ul className="absolute z-20 mt-1 w-full overflow-hidden rounded-lg border border-border bg-surface shadow-lg" role="listbox" aria-label="Matching holdings">
              {matches.map((h) => (
                <li key={h.key}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={false}
                    onClick={() => {
                      setPicked((xs) => [...xs, { key: h.key, name: h.name, assetType: h.assetType }]);
                      setQuery('');
                    }}
                    className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-background"
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{h.name}</span>
                      <span className="block text-xs text-muted">{[h.assetType, h.broker].filter(Boolean).join(' · ')}</span>
                    </span>
                    <span className="shrink-0 text-xs text-muted tabular">{formatINR(h.currentValue, { whole: true })}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {term && matches.length === 0 && <p className="mt-1 text-xs text-muted">No matching holdings.</p>}
        </div>
        {err('types')}
        {(types.length > 0 || picked.length > 0) && (
          <p className="mt-2 text-sm text-muted">
            Counts <span className="font-semibold text-ink tabular">{formatINR(countsToday, { whole: true })}</span> toward this goal today
            {parsed ? <> ({Math.floor((countsToday / parsed) * 1000) / 10}% of target)</> : null}.
          </p>
        )}
      </fieldset>

      {serverError && <p className="text-sm text-loss-ink" role="alert">{serverError}</p>}
      <div className="flex gap-2">
        <Button type="submit" disabled={submitting}>{submitting ? 'Saving…' : initial ? 'Save changes' : 'Add goal'}</Button>
        <Button type="button" variant="outline" onClick={onCancel}>Cancel</Button>
      </div>
    </form>
  );
}
