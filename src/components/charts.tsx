import { RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Brush, CartesianGrid, Line, LineChart, ReferenceArea, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { PerformancePoint } from '@/lib/api';
import { formatINR, formatINRCompact } from '@/lib/format';
import { cn } from '@/lib/utils';
import { fitDomain, fullRange, MIN_POINTS, selection, zoomIn, zoomOut, type Range } from '@/lib/zoom';

/** Sync-history chart with zoom: buttons, drag-to-zoom, an overview slider, and an axis that fits the visible values. */
export function PerformanceLine({ points }: { points: PerformancePoint[] }) {
  const data = useMemo(() => {
    const years = new Set(points.map((p) => new Date(p.capturedAt).getFullYear()));
    const dateFmt = new Intl.DateTimeFormat('en-IN', years.size > 1 ? { day: 'numeric', month: 'short', year: 'numeric' } : { day: 'numeric', month: 'short' });
    const fullFmt = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
    return points.map((p) => {
      const d = new Date(p.capturedAt);
      return {
        ...p,
        /** Unique per sync, so several syncs on one day stay separate points. */
        key: p.capturedAt,
        date: dateFmt.format(d),
        label: fullFmt.format(d),
        day: d.toDateString(),
      };
    });
  }, [points]);
  const n = data.length;
  const [range, setRange] = useState<Range>(() => fullRange(n));
  const [fit, setFit] = useState(true);
  const [show, setShow] = useState({ value: true, invested: false });
  const [drag, setDrag] = useState<{ from: number; to: number } | null>(null);
  useEffect(() => setRange(fullRange(n)), [n]);

  const visible = data.slice(range.start, range.end + 1);
  // The axis shows dates only: one tick at the first sync of each day in view.
  const dayTicks = visible.filter((d, i) => i === 0 || d.day !== visible[i - 1].day).map((d) => d.key);
  const dateOf = new Map(data.map((d) => [d.key, d.date]));
  const labelOf = new Map(data.map((d) => [d.key, d.label]));
  const zoomed = range.start > 0 || range.end < n - 1;
  const shownValues = visible.flatMap((d) => [show.value ? d.totalCurrentValue : null, show.invested ? d.totalInvested : null]);
  const domain = fit ? fitDomain(shownValues) : null;
  const canZoomIn = range.end - range.start + 1 > MIN_POINTS;

  // Drag across the chart to zoom into that span. Indices from Recharts are relative to `visible`.
  const indexOf = (e: unknown) => {
    const i = (e as { activeTooltipIndex?: number } | null)?.activeTooltipIndex;
    return typeof i === 'number' ? range.start + i : null;
  };
  const endDrag = () => {
    const sel = drag && selection(drag.from, drag.to);
    if (sel) setRange(sel);
    setDrag(null);
  };

  const SERIES = [
    { key: 'value' as const, label: 'Current value', color: '#10b981', dashed: false },
    { key: 'invested' as const, label: 'Invested', color: '#94a3b8', dashed: true },
  ];
  const iconBtn = 'flex size-8 items-center justify-center rounded-md border border-border text-muted transition-colors hover:bg-background hover:text-ink disabled:opacity-40 disabled:hover:bg-transparent';

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {SERIES.map((sr) => (
          <button
            key={sr.key}
            type="button"
            aria-pressed={show[sr.key]}
            onClick={() => setShow((s) => ({ ...s, [sr.key]: !s[sr.key] }))}
            className={cn('inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs transition-colors', show[sr.key] ? 'border-border bg-surface text-ink' : 'border-dashed border-border text-muted opacity-70')}
          >
            <svg width="16" height="4" aria-hidden><line x1="0" y1="2" x2="16" y2="2" stroke={sr.color} strokeWidth="2.5" strokeDasharray={sr.dashed ? '4 3' : undefined} /></svg>
            {sr.label}
          </button>
        ))}
        <span className="flex-1" />
        <button
          type="button"
          aria-pressed={fit}
          onClick={() => setFit((f) => !f)}
          title={fit ? 'Value axis fits the visible values' : 'Value axis starts at ₹0'}
          className={cn('rounded-md border px-2.5 py-1 text-xs transition-colors', fit ? 'border-brand bg-brand-soft text-brand-ink' : 'border-border text-muted hover:bg-background')}
        >
          {fit ? 'Axis: fit' : 'Axis: from ₹0'}
        </button>
        <div className="flex items-center gap-1" role="group" aria-label="Zoom">
          <button type="button" className={iconBtn} aria-label="Zoom in" disabled={!canZoomIn} onClick={() => setRange((r) => zoomIn(r, n))}><ZoomIn className="size-4" /></button>
          <button type="button" className={iconBtn} aria-label="Zoom out" disabled={!zoomed} onClick={() => setRange((r) => zoomOut(r, n))}><ZoomOut className="size-4" /></button>
          <button type="button" className={iconBtn} aria-label="Reset zoom" disabled={!zoomed} onClick={() => setRange(fullRange(n))}><RotateCcw className="size-4" /></button>
        </div>
      </div>

      <div className="h-64 select-none" style={{ cursor: n > MIN_POINTS ? 'crosshair' : undefined }}>
        <ResponsiveContainer>
          <LineChart
            data={visible}
            margin={{ top: 8, right: 8, left: 8, bottom: 0 }}
            onMouseDown={(e) => {
              const i = indexOf(e);
              if (i !== null) setDrag({ from: i, to: i });
            }}
            onMouseMove={(e) => {
              const i = indexOf(e);
              if (drag && i !== null) setDrag({ ...drag, to: i });
            }}
            onMouseUp={endDrag}
            onMouseLeave={() => setDrag(null)}
          >
            <CartesianGrid stroke="var(--color-chart-grid)" vertical={false} />
            <XAxis
              dataKey="key"
              ticks={dayTicks}
              tickFormatter={(k: string) => dateOf.get(k) ?? ''}
              tick={{ fontSize: 11, fill: 'var(--color-muted)' }}
              tickLine={false}
              axisLine={false}
              interval={0}
              minTickGap={24}
            />
            <YAxis
              domain={domain ?? [0, 'auto']}
              tickFormatter={formatINRCompact}
              tick={{ fontSize: 11, fill: 'var(--color-muted)' }}
              tickLine={false}
              axisLine={false}
              width={70}
              allowDataOverflow
            />
            <Tooltip
              formatter={(v: number) => formatINR(v)}
              labelFormatter={(k: string) => labelOf.get(k) ?? k}
              contentStyle={{ borderRadius: 8, border: '1px solid var(--color-border)', background: 'var(--color-surface)', color: 'var(--color-ink)', fontSize: 12 }}
            />
            {show.value && <Line type="monotone" dataKey="totalCurrentValue" name="Current value" stroke="#10b981" strokeWidth={2} dot={{ r: 3, strokeWidth: 0, fill: '#10b981' }} activeDot={{ r: 5 }} connectNulls isAnimationActive={false} />}
            {show.invested && <Line type="monotone" dataKey="totalInvested" name="Invested" stroke="#94a3b8" strokeWidth={2} strokeDasharray="4 4" dot={false} connectNulls isAnimationActive={false} />}
            {drag && drag.from !== drag.to && (
              <ReferenceArea x1={data[drag.from].key} x2={data[drag.to].key} fill="#10b981" fillOpacity={0.12} stroke="#10b981" strokeOpacity={0.4} />
            )}
          </LineChart>
        </ResponsiveContainer>
      </div>

      {n > MIN_POINTS && (
        <div className="h-12" aria-label="Zoom range">
          <ResponsiveContainer>
            <LineChart data={data} margin={{ top: 0, right: 8, left: 78, bottom: 0 }}>
              <Line type="monotone" dataKey="totalCurrentValue" stroke="#10b981" strokeWidth={1} dot={false} isAnimationActive={false} />
              <Brush
                dataKey="key"
                height={22}
                stroke="#10b981"
                fill="var(--color-background)"
                travellerWidth={8}
                startIndex={range.start}
                endIndex={range.end}
                tickFormatter={() => ''}
                onChange={(r) => {
                  const start = r.startIndex ?? 0;
                  const end = r.endIndex ?? n - 1;
                  if (end - start + 1 >= MIN_POINTS) setRange({ start, end });
                }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
      <p className="text-xs text-muted tabular">
        Showing {range.end - range.start + 1} of {n} syncs{zoomed ? ` · ${data[range.start].label} – ${data[range.end].label}` : ''}. Drag across the chart to zoom in.
      </p>
    </div>
  );
}
