import { cn } from '@/lib/utils';

export function Switch({ checked, onChange, label, disabled, className }: {
  checked: boolean;
  onChange: (next: boolean) => void;
  /** Accessible name; also shown as a tooltip. */
  label: string;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        'relative h-6 w-11 shrink-0 rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 disabled:opacity-50',
        checked ? 'bg-brand' : 'bg-slate-300 dark:bg-slate-600',
        className,
      )}
    >
      <span className={cn('absolute left-0.5 top-0.5 size-5 rounded-full bg-white shadow transition-transform', checked ? 'translate-x-5' : 'translate-x-0')} />
    </button>
  );
}
