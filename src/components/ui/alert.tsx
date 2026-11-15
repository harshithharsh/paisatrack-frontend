import { AlertTriangle, CircleX, Info } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

const styles = {
  info: { box: 'border-border bg-surface text-ink', icon: Info, iconClass: 'text-muted' },
  warning: { box: 'border-warn/25 bg-warn-soft text-warn-ink', icon: AlertTriangle, iconClass: 'text-warn-ink' },
  error: { box: 'border-loss/25 bg-loss-soft text-loss-ink', icon: CircleX, iconClass: 'text-loss-ink' },
};

export function Alert({ variant = 'info', title, children, className, action }: {
  variant?: keyof typeof styles;
  title: string;
  children?: ReactNode;
  className?: string;
  action?: ReactNode;
}) {
  const s = styles[variant];
  const Icon = s.icon;
  return (
    <div role={variant === 'error' ? 'alert' : 'status'} className={cn('flex gap-3 rounded-xl border p-4 text-sm', s.box, className)}>
      <Icon className={cn('mt-0.5 size-4 shrink-0', s.iconClass)} />
      <div className="min-w-0 flex-1">
        <p className="font-medium">{title}</p>
        {children && <div className="mt-1 text-[0.8125rem] opacity-90">{children}</div>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
