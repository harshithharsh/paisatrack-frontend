import { CalendarCheck, CreditCard, Info, Landmark, Lightbulb, PiggyBank, ShieldCheck, Target, TrendingUp } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { Dialog } from '@/components/ui/dialog';
import type { Strength, StrengthBand } from '@/lib/api';
import { cn } from '@/lib/utils';

export const BAND: Record<StrengthBand, { label: string; stroke: string; text: string; bar: string }> = {
  strong: { label: 'Strong', stroke: 'stroke-gain', text: 'text-gain-ink', bar: 'bg-gain' },
  good: { label: 'Good', stroke: 'stroke-[#3b82f6]', text: 'text-[#1d5fb8] dark:text-[#93c5fd]', bar: 'bg-[#3b82f6]' },
  fair: { label: 'Fair', stroke: 'stroke-warn', text: 'text-warn-ink', bar: 'bg-warn' },
  weak: { label: 'Needs attention', stroke: 'stroke-loss', text: 'text-loss-ink', bar: 'bg-loss' },
};

const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Counts from 0 up to `to` over `ms`, easing out; restarts whenever `run` changes. */
function useCountUp(to: number, run: number, ms = 1100) {
  const [n, setN] = useState(reducedMotion() ? to : 0);
  useEffect(() => {
    if (reducedMotion()) return setN(to);
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / ms);
      setN(Math.round(to * (1 - Math.pow(1 - t, 3))));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    setN(0);
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [to, run, ms]);
  return n;
}

/**
 * The score in a ring: the arc fills and the number counts up to it. `run` replays the animation (Update). While
 * `busy`, the ring spins faintly to show the score is being worked out again.
 */
export function ScoreRing({ score, band, run, busy, size = 52 }: { score: number; band: StrengthBand; run: number; busy?: boolean; size?: number }) {
  const shown = useCountUp(score, run);
  const r = (size - 6) / 2;
  const c = 2 * Math.PI * r;
  return (
    <span className="relative inline-flex shrink-0 items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className={cn('-rotate-90', busy && 'animate-spin [animation-duration:1.2s]')} aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={5} className="stroke-border" />
        <circle
          cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={5} strokeLinecap="round"
          className={cn(BAND[band].stroke, busy && 'opacity-40')}
          strokeDasharray={c}
          strokeDashoffset={c * (1 - (busy ? 0.25 : shown / 100))}
        />
      </svg>
      <span className={cn('absolute text-base font-bold tabular leading-none', BAND[band].text)}>{busy ? '' : shown}</span>
    </span>
  );
}

type PartKey = Strength['parts'][number]['key'];

/** Plain words for each part: what it asks, and what full marks takes. */
const ABOUT: Record<PartKey, { icon: ReactNode; means: string; target: string; tip: string }> = {
  savings: { icon: <PiggyBank />, means: 'Share of your income you keep after expenses', target: 'Target 30% or more', tip: 'Keep more of each month’s income: aim for 30%.' },
  cushion: { icon: <ShieldCheck />, means: 'How many months your cash and bank could cover expenses', target: 'Target 6 months', tip: 'Build cash and bank up to 6 months of expenses.' },
  debt: { icon: <Landmark />, means: 'What you owe compared with what you own', target: 'Target 10% or less', tip: 'Pay down loans so they are 10% or less of what you own.' },
  cards: { icon: <CreditCard />, means: 'Credit card dues compared with your cash in hand', target: 'Target nothing owed', tip: 'Clear card dues in full each month.' },
  bills: { icon: <CalendarCheck />, means: 'Recurring payments paid by their due date', target: 'Target all on time', tip: 'Mark recurring payments paid by their due date.' },
  growth: { icon: <TrendingUp />, means: 'How fast your investments are growing, a year’s pace', target: 'Target +15% a year', tip: 'Grow investments towards 15% a year.' },
  goals: { icon: <Target />, means: 'Your active goals that are on track', target: 'Target all on track', tip: 'Bring goals that are behind back on track.' },
};

/** A part's standing in words, from its share of full marks. */
function standing(share: number | null) {
  if (share === null) return { label: 'No data', pill: 'bg-background text-muted', bar: '' };
  if (share >= 0.8) return { label: 'Great', pill: 'bg-gain-soft text-gain-ink', bar: 'bg-gain' };
  if (share >= 0.5) return { label: 'Okay', pill: 'bg-[#e8f1fd] text-[#1d5fb8] dark:bg-[#132a4a] dark:text-[#93c5fd]', bar: 'bg-[#3b82f6]' };
  if (share >= 0.25) return { label: 'Low', pill: 'bg-warn-soft text-warn-ink', bar: 'bg-warn' };
  return { label: 'Weak', pill: 'bg-loss-soft text-loss-ink', bar: 'bg-loss' };
}

const SUMMARY: Record<StrengthBand, string> = {
  strong: 'Your finances are in strong shape. Keep doing what you are doing.',
  good: 'Your finances are in good shape, with a few areas to build on.',
  fair: 'Your finances are holding up, but some areas need work.',
  weak: 'Several areas need attention. Start with the ones below.',
};

/** Shows `text` in a small dark box on hover or keyboard focus. */
function Tip({ text, children, className }: { text: ReactNode; children: ReactNode; className?: string }) {
  return (
    <span tabIndex={0} className={cn('group/tip relative inline-flex cursor-help items-center gap-1 focus-visible:outline-none', className)}>
      {children}
      <span role="tooltip" className="pointer-events-none absolute left-0 top-full z-30 mt-1.5 w-64 rounded-lg bg-navy px-2.5 py-2 text-xs font-normal leading-snug text-white opacity-0 shadow-lg transition-opacity group-hover/tip:opacity-100 group-focus-visible/tip:opacity-100">
        {text}
      </span>
    </span>
  );
}

const BANDS = [
  { from: 0, to: 40, cls: 'bg-loss' },
  { from: 40, to: 60, cls: 'bg-warn' },
  { from: 60, to: 80, cls: 'bg-[#3b82f6]' },
  { from: 80, to: 100, cls: 'bg-gain' },
];

/** The score explained in one screen: the score, what would lift it, and the seven parts as one-line rows. */
export function StrengthDetails({ strength, onClose }: { strength: Strength; onClose: () => void }) {
  const band = strength.band ? BAND[strength.band] : null;
  const change = strength.score !== null && strength.previous !== null ? strength.score - strength.previous : null;
  const lifts = strength.parts
    .filter((p) => p.points !== null && p.share !== null && p.share < 0.8)
    .map((p) => ({ p, gain: Math.round(p.weight - (p.points ?? 0)) }))
    .filter((x) => x.gain >= 1)
    .sort((a, b) => b.gain - a.gain)
    .slice(0, 2);

  return (
    <Dialog title="Financial strength score" onClose={onClose} className="max-w-[41.5rem]">
      <div className="space-y-4">
        {strength.score !== null && strength.band && band && (
          <section className="flex items-center gap-4">
            <ScoreRing score={strength.score} band={strength.band} run={0} size={74} />
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-center gap-x-2">
                <Tip text={<>{SUMMARY[strength.band]}<br /><br />80+ Strong · 60–79 Good · 40–59 Fair · under 40 Needs attention. Parts with no data are left out and the rest scaled to 100. A guide from your own figures, not advice.</>}>
                  <span className={cn('text-xl font-semibold tracking-tight', band.text)}>{band.label}</span>
                  <Info className="size-3.5 text-muted" aria-label="About the score" />
                </Tip>
                <span className="text-sm text-muted tabular">{strength.score}/100</span>
                {change !== null && (
                  <span className={cn('rounded-full px-2 py-0.5 text-xs font-medium tabular', change > 0 ? 'bg-gain-soft text-gain-ink' : change < 0 ? 'bg-loss-soft text-loss-ink' : 'bg-background text-muted')}>
                    {change === 0 ? 'No change' : `${change > 0 ? '▲' : '▼'} ${Math.abs(change)}`} vs last month
                  </span>
                )}
              </p>
              <div className="relative mt-2.5 flex h-1.5 gap-0.5" aria-hidden>
                {BANDS.map((b) => <div key={b.from} className={cn('h-full rounded-full opacity-80', b.cls)} style={{ width: `${b.to - b.from}%` }} />)}
                <div className="absolute -top-[3px] size-3 -translate-x-1/2 rounded-full border-2 border-surface bg-ink" style={{ left: `${Math.min(Math.max(strength.score, 1), 99)}%` }} />
              </div>
            </div>
          </section>
        )}

        {lifts.length > 0 && (
          <section className="rounded-lg bg-brand-soft/50 px-3 py-2">
            <h3 className="flex items-center gap-1.5 text-[0.6875rem] font-semibold uppercase tracking-wide text-brand-ink"><Lightbulb className="size-3.5" /> What would lift it most</h3>
            <ul className="mt-1 space-y-0.5">
              {lifts.map(({ p, gain }) => (
                <li key={p.key} className="flex justify-between gap-3 text-sm">
                  <Tip text={ABOUT[p.key].tip}><span className="font-medium">{p.label}</span></Tip>
                  <span className="shrink-0 font-semibold text-brand-ink tabular">+{gain} pts</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section aria-label="Breakdown">
          <ol className="divide-y divide-border rounded-lg border border-border">
            {strength.parts.map((p) => {
              const st = standing(p.share);
              const about = ABOUT[p.key];
              return (
                <li key={p.key} className="flex items-center gap-3 px-3.5 py-2.5">
                  <span className="text-muted [&_svg]:size-4" aria-hidden>{about.icon}</span>
                  <Tip className="w-44 shrink-0" text={<><span className="font-medium">{about.means}.</span> {p.points === null ? p.note : `${about.target}.`}</>}>
                    <span className="truncate text-sm font-medium">{p.label}</span>
                  </Tip>
                  <span className={cn('min-w-0 flex-1 truncate text-xs', p.points === null ? 'text-muted' : 'text-ink')} title={p.value}>{p.value}</span>
                  <span className="h-1.5 w-20 shrink-0 overflow-hidden rounded-full bg-border" aria-hidden>
                    {p.share !== null && <span className={cn('block h-full rounded-full', st.bar)} style={{ width: `${Math.max(p.share * 100, 3)}%` }} />}
                  </span>
                  <span className="w-11 shrink-0 text-right text-sm tabular" aria-label={p.points === null ? 'No data' : `${Math.round(p.points)} of ${Math.round(p.weight)} points, ${st.label}`}>
                    {p.points === null ? <span className="text-muted">—</span> : <><span className="font-semibold">{Math.round(p.points)}</span><span className="text-xs text-muted">/{Math.round(p.weight)}</span></>}
                  </span>
                </li>
              );
            })}
          </ol>
        </section>
      </div>
    </Dialog>
  );
}
