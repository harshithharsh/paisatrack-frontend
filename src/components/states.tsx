import { Database } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { RefreshButton } from './ConnectionStatus';

export function NoData({ reason }: { reason?: string }) {
  return (
    <Card className="flex flex-col items-center gap-3 px-6 py-14 text-center">
      <span className="flex size-11 items-center justify-center rounded-full bg-brand-soft text-brand-ink">
        <Database className="size-5" />
      </span>
      <div>
        <p className="font-semibold">No portfolio data yet</p>
        <p className="mt-1 max-w-md text-sm text-muted">{reason ?? 'Connect INDmoney and refresh to load your holdings.'}</p>
      </div>
      <div className="flex gap-2">
        <Link to="/connections"><Button variant="outline">Data Connections</Button></Link>
        <RefreshButton />
      </div>
    </Card>
  );
}

export function LoadError({ error }: { error: Error }) {
  return <Alert variant="error" title="Could not load data">{error.message}</Alert>;
}

export function Unavailable({ children }: { children: React.ReactNode }) {
  return <p className="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted">{children}</p>;
}
