import { ChevronDown, ChevronUp } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import type { AllocationSlice } from '@/lib/api';
import { assignColors, GREY, OTHER } from '@/lib/allocationColors';
import { formatINR, formatINRCompact, formatShare } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Switch } from '@/components/ui/switch';

/** Physical assets left out by "Financial assets only". */
export const PHYSICAL_ASSET_TYPES = new Set(['Real Estate', 'Vehicles']);

export interface ShareRow extends AllocationSlice {
  /** Share of the rows currently in view, 0–100, unrounded. */
  share: number;
}

/** Recompute shares from current value for the rows in view, so filtering never reuses stale percentages. */
export function sharesOf(slices: AllocationSlice[], financialOnly: boolean): ShareRow[] {
  const rows = financialOnly ? slices.filter((s) => !PHYSICAL_ASSET_TYPES.has(s.assetType)) : slices;
  const total = rows.reduce((a, s) => a + s.currentValue, 0);
  return rows
    .map((s) => ({ ...s, share: total > 0 ? (s.currentValue / total) * 100 : 0 }))
    .sort((a, b) => b.currentValue - a.currentValue);
}

/** Largest N rows get their own slice; the rest fold into one grey "Other" slice. */
function split(rows: ShareRow[], n: number) {
  if (rows.length <= n + 1) return { top: rows, rest: [] as ShareRow[] };
  return { top: rows.slice(0, n), rest: rows.slice(n) };
}

const ring = (rows: ShareRow[], n: number) => {
  const { top, rest } = split(rows, n);
  return [...top.map((r) => r.assetType), ...(rest.length ? [OTHER] : [])];
};

/** Up to 6 coloured slices; fewer if no colour assignment keeps every pair of neighbours distinguishable. */
function planColors(all: ShareRow[], financial: ShareRow[] | null) {
  for (let n = 6; n >= 1; n--) {
    const rings = [ring(all, n), ...(financial ? [ring(financial, n)] : [])];
    const colors = assignColors(rings);
    if (colors) return { n, colors };
  }
  return { n: 0, colors: new Map<string, string>() };
}

interface Slice {
  key: string;
  name: string;
  value: number;
  share: number;
  color: string;
  holdings: number;
}

function SliceTooltip({ active, payload }: { active?: boolean; payload?: { payload: Slice }[] }) {
  const s = active ? payload?.[0]?.payload : undefined;
  if (!s) return null;
  return (
    <div className="rounded-lg border border-border bg-surface px-3 py-2 text-xs shadow-lg">
      <p className="flex items-center gap-2 font-semibold text-ink">
        <span className="size-2.5 rounded-full" style={{ background: s.color }} /> {s.name}
      </p>
      <p className="mt-1 tabular text-ink">{formatINR(s.value)} · {formatShare(s.share)}</p>
      <p className="text-muted">{s.holdings} holding{s.holdings === 1 ? '' : 's'}</p>
    </div>
  );
}

export function AllocationDonut({ data, expandOther = false }: { data: AllocationSlice[]; expandOther?: boolean }) {
  const hasPhysical = data.some((s) => PHYSICAL_ASSET_TYPES.has(s.assetType));
  const [financialOnly, setFinancialOnly] = useState(false);
  const [showOther, setShowOther] = useState(expandOther);
  const [hovered, setHovered] = useState<string | null>(null);

  const allRows = useMemo(() => sharesOf(data, false), [data]);
  const finRows = useMemo(() => (hasPhysical ? sharesOf(data, true) : null), [data, hasPhysical]);
  const { n, colors } = useMemo(() => planColors(allRows, finRows), [allRows, finRows]);

  const rows = financialOnly && finRows ? finRows : allRows;
  const { top, rest } = split(rows, n);
  const total = rows.reduce((a, r) => a + r.currentValue, 0);
  const restValue = rest.reduce((a, r) => a + r.currentValue, 0);

  const slices: Slice[] = [
    ...top.map((r) => ({
      key: r.assetType, name: r.assetType, value: r.currentValue, share: r.share,
      color: colors.get(r.assetType) ?? GREY, holdings: r.holdingsCount,
    })),
    ...(rest.length
      ? [{
          key: OTHER, name: `Other (${rest.length} types)`, value: restValue,
          share: rest.reduce((a, r) => a + r.share, 0), color: GREY,
          holdings: rest.reduce((a, r) => a + r.holdingsCount, 0),
        }]
      : []),
  ];

  return (
    <div className="space-y-4">
      {hasPhysical && (
        <div className="flex justify-end">
          <label className="inline-flex cursor-pointer select-none items-center gap-2 text-sm">
            <span className="text-muted">Financial assets only</span>
            <Switch checked={financialOnly} onChange={setFinancialOnly} label="Financial assets only (exclude real estate and vehicles)" />
          </label>
        </div>
      )}

      <div className="flex flex-col items-center gap-6 md:flex-row md:items-start md:gap-10">
        <div className="relative size-56 shrink-0" role="img" aria-label={`Allocation donut, ${rows.length} asset types, total ${formatINR(total, { whole: true })}`}>
          <ResponsiveContainer>
            <PieChart>
              <Pie
                data={slices}
                dataKey="value"
                nameKey="name"
                innerRadius="64%"
                outerRadius="100%"
                startAngle={90}
                endAngle={-270}
                paddingAngle={slices.length > 1 ? 1.5 : 0}
                cornerRadius={3}
                stroke="#ffffff"
                strokeWidth={2}
                isAnimationActive={false}
                onMouseEnter={(_, i) => setHovered(slices[i]?.key ?? null)}
                onMouseLeave={() => setHovered(null)}
              >
                {slices.map((s) => (
                  <Cell key={s.key} fill={s.color} opacity={hovered && hovered !== s.key ? 0.3 : 1} />
                ))}
              </Pie>
              <Tooltip content={<SliceTooltip />} />
            </PieChart>
          </ResponsiveContainer>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
            <span className="text-[11px] uppercase tracking-wide text-muted">{financialOnly ? 'Financial' : 'Total'}</span>
            <span className="text-xl font-semibold tabular">{formatINRCompact(total)}</span>
            <span className="text-[11px] text-muted">{rows.length} asset types</span>
          </div>
        </div>

        <ul className="w-full max-w-lg space-y-0.5" aria-label="Allocation by asset type">
          {slices.map((s) => (
            <li key={s.key}>
              <div
                className={cn(
                  'grid grid-cols-[minmax(0,1fr)_4.5rem] items-center gap-x-4 rounded-lg px-2 py-2 transition-colors sm:grid-cols-[minmax(0,1fr)_auto_4.5rem]',
                  hovered === s.key ? 'bg-background' : 'hover:bg-background',
                )}
                onMouseEnter={() => setHovered(s.key)}
                onMouseLeave={() => setHovered(null)}
              >
                <span className="flex min-w-0 items-center gap-2.5 text-sm">
                  <span className="size-3 shrink-0 self-start rounded-full mt-1 sm:mt-0 sm:self-center" style={{ background: s.color }} />
                  <span className="flex min-w-0 flex-col">
                  {s.key === OTHER ? (
                    <button
                      type="button"
                      onClick={() => setShowOther((v) => !v)}
                      aria-expanded={showOther}
                      className="inline-flex items-center gap-1 truncate font-medium text-ink hover:text-brand-ink"
                    >
                      {s.name} {showOther ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
                    </button>
                  ) : (
                    <span className="truncate font-medium">{s.name}</span>
                  )}
                  <span className="text-xs text-muted tabular sm:hidden">{formatINR(s.value, { whole: true })}</span>
                  </span>
                </span>
                <span className="hidden text-right text-sm text-muted tabular sm:block">{formatINR(s.value, { whole: true })}</span>
                <span className="text-right text-sm font-semibold tabular">{formatShare(s.share)}</span>
              </div>
              {s.key === OTHER && showOther && (
                <ul className="mb-1 ml-[1.6rem] border-l border-border pl-3">
                  {rest.map((r) => (
                    <li key={r.assetType} className="grid grid-cols-[minmax(0,1fr)_4.5rem] gap-x-4 px-2 py-1.5 text-[13px] sm:grid-cols-[minmax(0,1fr)_auto_4.5rem]">
                      <span className="min-w-0 text-muted">
                        <span className="block truncate">{r.assetType}</span>
                        <span className="block text-xs tabular sm:hidden">{formatINR(r.currentValue, { whole: true })}</span>
                      </span>
                      <span className="hidden text-right text-muted tabular sm:block">{formatINR(r.currentValue, { whole: true })}</span>
                      <span className="text-right tabular">{formatShare(r.share)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
