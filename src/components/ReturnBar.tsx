import { Change } from '@/components/Money';
import { cn } from '@/lib/utils';

/** Return since purchase as a bar: green for a gain, red for a loss; full at 100% or more. */
export function ReturnBar({ pct }: { pct: number | null }) {
  if (pct === null) return <span className="text-xs italic text-muted">No cost data</span>;
  const gain = pct >= 0;
  return (
    <div className="flex items-center gap-3" title="Return since purchase (not per year)">
      <span className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-background ring-1 ring-inset ring-border">
        <span className={cn('block h-full rounded-full', gain ? 'bg-gain' : 'bg-loss')} style={{ width: `${Math.min(Math.abs(pct), 100)}%`, minWidth: pct ? 3 : 0 }} />
      </span>
      <Change value={pct} kind="pct" showIcon={false} className="w-20 shrink-0 justify-end text-xs font-medium" />
    </div>
  );
}
