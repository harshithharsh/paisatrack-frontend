import { ArrowDownRight, ArrowUpRight } from 'lucide-react';
import { formatINR, formatPct, trendOf, UNAVAILABLE } from '@/lib/format';
import { cn } from '@/lib/utils';

export function Money({ value, className, whole }: { value: number | null | undefined; className?: string; whole?: boolean }) {
  const text = formatINR(value, { whole });
  return <span className={cn('tabular whitespace-nowrap', text === UNAVAILABLE && 'text-muted italic', className)}>{text}</span>;
}

const trendClass = { gain: 'text-gain-ink', loss: 'text-loss-ink', flat: 'text-ink', none: 'text-muted italic' };

/** Green for positive, red for negative, with an arrow so colour is not the only signal. */
export function Change({ value, kind, className, showIcon = true, whole = false }: {
  value: number | null | undefined;
  kind: 'money' | 'pct';
  className?: string;
  showIcon?: boolean;
  /** Money without paise. */
  whole?: boolean;
}) {
  const t = trendOf(value);
  const text = kind === 'money' ? formatINR(value, { signed: true, whole }) : formatPct(value, { signed: true });
  return (
    <span className={cn('tabular inline-flex items-center gap-0.5 whitespace-nowrap', trendClass[t], className)}>
      {showIcon && t === 'gain' && <ArrowUpRight className="size-3.5" aria-label="gain" />}
      {showIcon && t === 'loss' && <ArrowDownRight className="size-3.5" aria-label="loss" />}
      {text}
    </span>
  );
}
