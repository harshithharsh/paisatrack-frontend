import { RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useConnection, useRefresh } from '@/hooks/usePortfolio';
import type { ConnectionState } from '@/lib/api';
import { cn } from '@/lib/utils';

export const STATUS_META: Record<ConnectionState, { label: string; variant: 'success' | 'brand' | 'warning' | 'danger' }> = {
  connected: { label: 'Connected', variant: 'success' },
  authorized: { label: 'Signed in · not synced yet', variant: 'brand' },
  authorization_required: { label: 'Sign-in required', variant: 'warning' },
  not_configured: { label: 'Not configured', variant: 'danger' },
  error: { label: 'Last sync failed', variant: 'danger' },
  mock: { label: 'Mock data', variant: 'warning' },
};

export function RefreshButton({ className, size }: { className?: string; size?: 'sm' | 'default' }) {
  const refresh = useRefresh();
  const conn = useConnection();
  const busy = refresh.isPending || conn.data?.syncInProgress;
  return (
    <Button className={className} size={size} onClick={() => refresh.mutate()} disabled={busy}>
      <RefreshCw className={cn(busy && 'animate-spin')} />
      {busy ? 'Refreshing…' : 'Refresh Data'}
    </Button>
  );
}
