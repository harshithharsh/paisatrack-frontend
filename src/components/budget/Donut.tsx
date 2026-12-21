import { ChevronDown } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Cell, Pie, PieChart, ResponsiveContainer } from 'recharts';
import { assignColors, GREY, OTHER } from '@/lib/allocationColors';
import { formatINR, formatINRCompact, formatShare } from '@/lib/format';
import { cn } from '@/lib/utils';

export interface DonutRow {
  key: string;
  name: string;
  value: number;
}
interface Row extends DonutRow {
  share: number;
}
interface Slice extends Row {
  color: string;
  folded?: Row[];
}

/** Positive rows, largest first, with each one's share of the total. */
export function withShares(rows: DonutRow[]): Row[] {
  const kept = rows.filter((r) => r.value > 0);
  const total = kept.reduce((a, r) => a + r.value, 0);
  return kept.map((r) => ({ ...r, share: total > 0 ? (r.value / total) * 100 : 0 })).sort((a, b) => b.value - a.value);
}

const split = (rows: Row[], n: number) => (rows.length <= n + 1 ? { top: rows, rest: [] as Row[] } : { top: rows.slice(0, n), rest: rows.slice(n) });
const ring = (rows: Row[], n: number) => {
  const { top, rest } = split(rows, n);
  return [...top.map((r) => r.key), ...(rest.length ? [OTHER] : [])];
};

/**
 * Up to 6 coloured slices, fewer if neighbours can't all be told apart; the rest fold into grey "Other".
 * Colours are planned over every view in `rings`, so an entity keeps its colour when the view changes.
 */
function planColors(rings: Row[][]) {
  for (let n = 6; n >= 1; n--) {
    const colors = assignColors(rings.map((r) => ring(r, n)));
    if (colors) return { n, colors };
  }
  return { n: 0, colors: new Map<string, string>() };
}

export type DonutSlice = Slice;

/** Rows as coloured slices: the largest get a colour each, the rest fold into grey "Other". */
export function useDonutSlices(rows: DonutRow[], views: DonutRow[][] = [rows]) {
  const shown = useMemo(() => withShares(rows), [rows]);
  const { n, colors } = useMemo(() => planColors(views.map(withShares)), [views]);
  const { top, rest } = split(shown, n);
  const slices: Slice[] = [
    ...top.map((r) => ({ ...r, color: colors.get(r.key) ?? GREY })),
    ...(rest.length
      ? [{
          key: OTHER, name: `Other (${rest.length})`, color: GREY, folded: rest,
          value: rest.reduce((a, r) => a + r.value, 0), share: rest.reduce((a, r) => a + r.share, 0),
        }]
      : []),
  ];
  /** Colour for any row, folded ones included (grey). */
  const colorOf = (key: string) => slices.find((s) => s.key === key)?.color ?? (rest.some((r) => r.key === key) ? GREY : undefined);
  return { slices, total: shown.reduce((a, r) => a + r.value, 0), colorOf };
}

/** The ring itself, with the total in the middle. */
export function DonutRing({ slices, total, label, centerLabel, size = 'size-48', small = false, hovered, onHover }: {
  slices: Slice[];
  total: number;
  label: string;
  centerLabel: string;
  size?: string;
  small?: boolean;
  hovered?: string | null;
  onHover?: (key: string | null) => void;
}) {
  // The slice under the pointer. Its details replace the total in the middle: a floating tooltip gets cut off by
  // the card's edge, because the donut is small and sits in a scrolling panel.
  const [over, setOver] = useState<string | null>(null);
  const shown = slices.find((s) => s.key === (over ?? hovered));
  return (
    <div className={cn('relative shrink-0', size)} role="img" aria-label={`${label}, ${slices.length} parts, total ${formatINR(total, { whole: true })}`}>
      <ResponsiveContainer>
        <PieChart>
          <Pie
            data={slices}
            dataKey="value"
            nameKey="name"
            innerRadius="62%"
            outerRadius="100%"
            startAngle={90}
            endAngle={-270}
            paddingAngle={slices.length > 1 ? 1.5 : 0}
            cornerRadius={3}
            stroke="var(--color-surface)"
            strokeWidth={2}
            isAnimationActive={false}
            onMouseEnter={(_, i) => { setOver(slices[i]?.key ?? null); onHover?.(slices[i]?.key ?? null); }}
            onMouseLeave={() => { setOver(null); onHover?.(null); }}
          >
            {slices.map((s) => <Cell key={s.key} fill={s.color} opacity={hovered && hovered !== s.key ? 0.3 : 1} />)}
          </Pie>
        </PieChart>
      </ResponsiveContainer>
      {/* The middle shows the total, or the slice under the pointer: its name, amount and share. */}
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-[21%] text-center">
        {shown ? (
          <>
            <span className={cn('line-clamp-2 w-full break-words font-medium leading-tight text-ink', small ? 'text-[0.5625rem]' : 'text-[0.6875rem]')}>{shown.name}</span>
            <span className={cn('font-semibold tabular', small ? 'text-xs' : 'text-sm')}>{formatINR(shown.value, { whole: true })}</span>
            <span className={cn('tabular text-muted', small ? 'text-[0.5625rem]' : 'text-[0.6875rem]')}>{formatShare(shown.share)}</span>
          </>
        ) : (
          <>
            <span className={cn('uppercase tracking-wide text-muted', small ? 'text-[0.625rem]' : 'text-[0.6875rem]')}>{centerLabel}</span>
            <span className={cn('font-semibold tabular', small ? 'text-xs' : 'text-lg')}>{formatINRCompact(total)}</span>
          </>
        )}
      </div>
    </div>
  );
}

/** A donut with a legend of amounts and shares. `views` are the other row sets this donut can switch to. */
export function Donut({ rows, views = [rows], label, centerLabel, onPick }: {
  rows: DonutRow[];
  views?: DonutRow[][];
  label: string;
  centerLabel: string;
  /** Set to make each name a button (e.g. to list that category's transactions). */
  onPick?: (row: DonutRow) => void;
}) {
  const { slices, total } = useDonutSlices(rows, views);
  const [hovered, setHovered] = useState<string | null>(null);
  const [showOther, setShowOther] = useState(false);

  return (
    <div className="space-y-3">
      <div className="mx-auto w-fit">
        <DonutRing slices={slices} total={total} label={label} centerLabel={centerLabel} size="size-40" hovered={hovered} onHover={setHovered} />
      </div>

      <ul className="space-y-0.5" aria-label={label}>
        {slices.map((s) => (
          <li key={s.key}>
            <div
              className={cn('grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 rounded-lg px-2 py-1 text-sm transition-colors', hovered === s.key && 'bg-background')}
              onMouseEnter={() => setHovered(s.key)}
              onMouseLeave={() => setHovered(null)}
            >
              <span className="flex min-w-0 items-start gap-2">
                <span className="mt-1.5 size-2.5 shrink-0 rounded-full" style={{ background: s.color }} aria-hidden />
                <span className="min-w-0">
                  {s.folded ? (
                    <button
                      type="button"
                      onClick={() => setShowOther((v) => !v)}
                      aria-expanded={showOther}
                      className="inline-flex max-w-full items-center gap-1 truncate hover:text-brand-ink"
                    >
                      {s.name} <ChevronDown className={cn('size-3.5 shrink-0 transition-transform', showOther && 'rotate-180')} />
                    </button>
                  ) : onPick ? (
                    <button type="button" onClick={() => onPick(s)} title={`Show ${s.name} transactions`} aria-label={`Show ${s.name} transactions`} className="block max-w-full truncate text-left hover:text-brand-ink hover:underline">{s.name}</button>
                  ) : (
                    <span className="block truncate">{s.name}</span>
                  )}
                  <span className="block text-xs text-muted tabular">{formatINR(s.value, { whole: true })}</span>
                </span>
              </span>
              <span className="text-right font-semibold tabular">{formatShare(s.share)}</span>
            </div>
            {s.folded && showOther && (
              <ul className="mb-1 ml-[1.1rem] border-l border-border pl-3">
                {s.folded.map((r) => (
                  <li key={r.key} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 px-2 py-1 text-xs text-muted">
                    <span className="min-w-0">
                      {onPick ? (
                        <button type="button" onClick={() => onPick(r)} title={`Show ${r.name} transactions`} aria-label={`Show ${r.name} transactions`} className="block max-w-full truncate text-left hover:text-brand-ink hover:underline">{r.name}</button>
                      ) : (
                        <span className="block truncate">{r.name}</span>
                      )}
                      <span className="block tabular">{formatINR(r.value, { whole: true })}</span>
                    </span>
                    <span className="text-right tabular">{formatShare(r.share)}</span>
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
