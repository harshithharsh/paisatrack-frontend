import { Gift, Minus, Plus, Trash2 } from 'lucide-react';
import { useEffect, useState, type KeyboardEvent } from 'react';
import { Button } from '@/components/ui/button';
import { IconButton } from '@/components/ui/icon-button';
import { Input } from '@/components/ui/input';
import { useAddRewardEntry, useDeleteReward, useRewards, useSaveReward } from '@/hooks/usePortfolio';
import type { RewardProgram } from '@/lib/api';
import { fmtAmount, localDate } from '@/lib/budget';
import { formatDate, formatINR } from '@/lib/format';
import { cn } from '@/lib/utils';

const pts = (n: number) => new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(n);
const parseNum = (t: string) => {
  const s = t.replace(/[₹,\s]/g, '');
  return s && /^\d+(\.\d{1,2})?$/.test(s) ? Number(s) : null;
};

/** How close the points are to expiring: amber within 90 days, red within 30, and once expired. */
export function expiryState(expiresOn: string | null, today = localDate()) {
  if (!expiresOn) return null;
  const days = Math.round((Date.parse(`${expiresOn}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
  if (days < 0) return { days, tone: 'danger' as const, text: `expired ${formatDate(expiresOn)}` };
  if (days <= 30) return { days, tone: 'danger' as const, text: days === 0 ? 'expires today' : `expires in ${days} day${days === 1 ? '' : 's'}` };
  if (days <= 90) return { days, tone: 'warning' as const, text: `expires in ${days} days` };
  return { days, tone: 'ok' as const, text: `expires ${formatDate(expiresOn)}` };
}

/** The ₹ value of a program, saved when you leave the field or press Enter. */
function ValueField({ p }: { p: RewardProgram }) {
  const save = useSaveReward();
  const shown = (n: number | null) => (n === null ? '' : `₹${fmtAmount(n)}`);
  const [text, setText] = useState(shown(p.value));
  const [invalid, setInvalid] = useState(false);
  useEffect(() => setText(shown(p.value)), [p.value]);
  const commit = () => {
    const v = text.trim() ? parseNum(text) : null;
    if (text.trim() && v === null) return setInvalid(true);
    setInvalid(false);
    if (v !== p.value) save.mutate({ id: p.id, program: { name: p.name, points: p.points, value: v, expiresOn: p.expiresOn } });
  };
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') e.currentTarget.blur();
    if (e.key === 'Escape') setText(shown(p.value));
  };
  return (
    <Input
      aria-label={`Value of ${p.name}`}
      aria-invalid={invalid}
      inputMode="decimal"
      placeholder="—"
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={onKey}
      className={cn('h-8 w-28 text-right font-medium tabular', invalid && 'border-loss ring-2 ring-loss/30')}
    />
  );
}

/** Earn or use points: the total and ₹ value move together, and the entry joins the history. */
function EntryForm({ p, onDone }: { p: RewardProgram; onDone: () => void }) {
  const add = useAddRewardEntry();
  const [used, setUsed] = useState(false);
  const [points, setPoints] = useState('');
  const [date, setDate] = useState(localDate());
  const [note, setNote] = useState('');
  const [expiresOn, setExpiresOn] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const n = parseNum(points);
  const next = n === null ? null : p.points + (used ? -n : n);
  const perPoint = p.value !== null && p.points > 0 ? p.value / p.points : null;

  return (
    <form
      aria-label={`Add points to ${p.name}`}
      className="mt-2 space-y-2 rounded-lg bg-background p-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (!n) return setErr('Enter the points');
        if (next !== null && next < 0) return setErr(`${p.name} only has ${pts(p.points)} points`);
        setErr(null);
        add.mutate(
          { id: p.id, entry: { date, points: used ? -n : n, note: note.trim() || null, expiresOn: !used && expiresOn ? expiresOn : null } },
          { onSuccess: onDone },
        );
      }}
    >
      <div className="flex w-fit overflow-hidden rounded-md border border-border" role="group" aria-label="Earned or used">
        {([false, true] as const).map((u) => (
          <button
            key={String(u)}
            type="button"
            aria-pressed={used === u}
            onClick={() => setUsed(u)}
            className={cn('flex h-7 items-center gap-1 px-2.5 text-xs transition-colors [&_svg]:size-3', used === u ? 'bg-navy font-medium text-white' : 'text-muted hover:bg-surface')}
          >
            {u ? <><Minus /> Used</> : <><Plus /> Earned</>}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <label className="text-xs text-muted">
          Points {used ? 'used' : 'earned'}
          <Input className="mt-1 h-8 w-full" inputMode="decimal" placeholder="1,200" value={points} onChange={(e) => setPoints(e.target.value)} autoFocus />
        </label>
        <label className="text-xs text-muted">
          Date
          <Input className="mt-1 h-8 w-full" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
      </div>
      <label className="block text-xs text-muted">
        What for <span className="text-muted/80">optional</span>
        <Input className="mt-1 h-8 w-full" placeholder={used ? 'Free night, Ibis Kochi' : 'Novotel stay, Kochi'} maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} />
      </label>
      {!used && (
        <label className="block text-xs text-muted">
          New expiry <span className="text-muted/80">if it moved</span>
          <Input className="mt-1 h-8 w-full" type="date" value={expiresOn} onChange={(e) => setExpiresOn(e.target.value)} />
        </label>
      )}
      {next !== null && next >= 0 && (
        <p className="text-xs">
          New total <span className="font-medium tabular">{pts(next)} points</span>
          {perPoint !== null && <span className="tabular"> ≈ {formatINR(next * perPoint, { whole: true })}</span>}
          {perPoint !== null && <span className="text-muted"> at ₹{perPoint.toFixed(2)} / point</span>}
        </p>
      )}
      {(err || add.error) && <p className="text-xs text-loss-ink" role="alert">{err ?? add.error?.message}</p>}
      <div className="flex gap-2">
        <Button size="sm" type="submit" disabled={add.isPending}>{used ? 'Use points' : 'Add points'}</Button>
        <Button size="sm" type="button" variant="ghost" onClick={onDone}>Cancel</Button>
      </div>
    </form>
  );
}

function ManageRow({ p }: { p: RewardProgram }) {
  const save = useSaveReward();
  const del = useDeleteReward();
  const [name, setName] = useState(p.name);
  const [confirming, setConfirming] = useState(false);
  useEffect(() => setName(p.name), [p.name]);
  const saveWith = (patch: Partial<RewardProgram>) =>
    save.mutate({ id: p.id, program: { name: p.name, points: p.points, value: p.value, expiresOn: p.expiresOn, ...patch } });
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Input aria-label={`Name of ${p.name}`} value={name} maxLength={120} onChange={(e) => setName(e.target.value)} className="h-8 min-w-0 flex-1"
        onBlur={() => (name.trim() && name.trim() !== p.name ? saveWith({ name: name.trim() }) : setName(p.name))}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
      <Input aria-label={`Expiry of ${p.name}`} type="date" value={p.expiresOn ?? ''} onChange={(e) => saveWith({ expiresOn: e.target.value || null })} className="h-8 w-36" />
      {confirming ? (
        <span className="inline-flex items-center gap-1">
          <Button size="sm" variant="destructive" disabled={del.isPending} onClick={() => del.mutate(p.id)}>Remove</Button>
          <Button size="sm" variant="ghost" onClick={() => setConfirming(false)}>Keep</Button>
        </span>
      ) : (
        <Button size="icon" variant="ghost" className="size-8" aria-label={`Remove ${p.name}`} onClick={() => setConfirming(true)}><Trash2 /></Button>
      )}
      {(save.error || del.error) && <p className="w-full text-xs text-loss-ink" role="alert">{(save.error ?? del.error)?.message}</p>}
    </div>
  );
}

function ProgramRow({ p, managing }: { p: RewardProgram; managing: boolean }) {
  const [adding, setAdding] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const exp = expiryState(p.expiresOn);
  if (managing) return <li className="py-1.5"><ManageRow p={p} /></li>;
  return (
    <li className="py-1.5">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setShowHistory(!showHistory)}
          aria-expanded={showHistory}
          title={showHistory ? 'Hide history' : 'Show history'}
          className="min-w-0 text-left leading-tight hover:text-brand-ink"
        >
          <span className="block truncate text-sm">{p.name}</span>
          <span className="flex flex-wrap items-center gap-x-1.5 text-xs text-muted tabular">
            {pts(p.points)} points
            {exp && (
              exp.tone === 'ok'
                ? <span>· {exp.text}</span>
                : <span className={cn('rounded px-1.5', exp.tone === 'danger' ? 'bg-loss-soft text-loss-ink' : 'bg-warn-soft text-warn-ink')}>{exp.text}</span>
            )}
          </span>
        </button>
        <span className="flex items-center gap-1.5">
          <Button size="sm" variant="outline" className="h-7 px-2 text-xs" onClick={() => setAdding(!adding)} aria-expanded={adding} aria-label={`Add or use points on ${p.name}`}>
            <Plus /> Points
          </Button>
          <ValueField p={p} />
        </span>
      </div>
      {adding && <EntryForm p={p} onDone={() => setAdding(false)} />}
      {(showHistory || adding) && p.history.length > 0 && (
        <ul className="mt-2 space-y-0.5 border-l border-border pl-3 text-xs" aria-label={`${p.name} history`}>
          {p.history.slice(0, 8).map((h) => (
            <li key={h.id} className="flex justify-between gap-3">
              <span className="min-w-0 truncate text-muted">{formatDate(h.date)}{h.note ? ` · ${h.note}` : ''}</span>
              <span className={cn('shrink-0 tabular', h.note === 'Starting balance' ? 'text-ink' : h.points > 0 ? 'text-gain-ink' : 'text-loss-ink')}>
                {h.note === 'Starting balance' ? pts(h.points) : `${h.points > 0 ? '+' : '−'}${pts(Math.abs(h.points))}`}
              </span>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

function AddProgram({ onDone }: { onDone: () => void }) {
  const save = useSaveReward();
  const [name, setName] = useState('');
  const [points, setPoints] = useState('');
  const [value, setValue] = useState('');
  const [expiresOn, setExpiresOn] = useState('');
  const [err, setErr] = useState<string | null>(null);
  return (
    <form
      aria-label="Add reward program"
      className="space-y-2 rounded-lg bg-background p-3"
      onSubmit={(e) => {
        e.preventDefault();
        const n = points.trim() ? parseNum(points) : null;
        const v = value.trim() ? parseNum(value) : null;
        if (!name.trim()) return setErr('Name the program, e.g. Accor ALL');
        if (n === null) return setErr('Enter the points you have');
        if (value.trim() && v === null) return setErr('Enter the value in ₹, or leave it empty');
        setErr(null);
        save.mutate({ program: { name: name.trim(), points: n, value: v, expiresOn: expiresOn || null } }, { onSuccess: onDone });
      }}
    >
      <Input aria-label="Program name" placeholder="HDFC Regalia reward points" maxLength={120} value={name} onChange={(e) => setName(e.target.value)} className="h-8 w-full" autoFocus />
      <div className="grid grid-cols-3 gap-2">
        <Input aria-label="Points" placeholder="Points" inputMode="decimal" value={points} onChange={(e) => setPoints(e.target.value)} className="h-8" />
        <Input aria-label="Worth in rupees" placeholder="Worth ₹" inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} className="h-8" />
        <Input aria-label="Expires" type="date" value={expiresOn} onChange={(e) => setExpiresOn(e.target.value)} className="h-8" />
      </div>
      {(err || save.error) && <p className="text-xs text-loss-ink" role="alert">{err ?? save.error?.message}</p>}
      <div className="flex gap-2">
        <Button size="sm" type="submit" disabled={save.isPending}>Add program</Button>
        <Button size="sm" type="button" variant="ghost" onClick={onDone}>Cancel</Button>
      </div>
    </form>
  );
}

/**
 * Loyalty and reward points: points, what they're worth and when they expire. Kept apart from your
 * accounts and never counted in Cash & Bank or Net Available, since points aren't spendable money.
 */
export function RewardsSection({ managing }: { managing: boolean }) {
  const { data } = useRewards();
  const [adding, setAdding] = useState(false);
  const programs = data?.programs ?? [];
  const total = programs.reduce((a, p) => a + (p.value ?? 0), 0);
  return (
    <section aria-label="Rewards">
      <div className="mb-0.5 flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 text-[0.6875rem] font-medium uppercase tracking-wide text-muted [&_svg]:size-3.5"><Gift />Rewards</h3>
        <span className="flex items-center gap-1">
          {total > 0 && <span className="text-xs text-muted tabular">≈ {formatINR(total, { whole: true })}</span>}
          <IconButton size="icon" variant="ghost" className="size-7" label="Add reward program" icon={<Plus />} onClick={() => setAdding(true)} />
        </span>
      </div>
      {adding && <AddProgram onDone={() => setAdding(false)} />}
      {programs.length === 0 && !adding ? (
        <p className="py-1.5 text-xs text-muted">Hotel, airline or card points you want to keep an eye on.</p>
      ) : (
        <ul>{programs.map((p) => <ProgramRow key={p.id} p={p} managing={managing} />)}</ul>
      )}
    </section>
  );
}
