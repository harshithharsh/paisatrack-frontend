import { useMutation, useQuery } from '@tanstack/react-query';
import { PlugZap } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { api, type UpstoxStatus } from '@/lib/api';
import { formatDate, formatDateTime } from '@/lib/format';

const STATUS: Record<UpstoxStatus['status'], { label: string; variant: 'success' | 'brand' | 'warning' | 'danger' }> = {
  connected: { label: 'Connected', variant: 'success' },
  configured: { label: 'Token set · refresh to load', variant: 'brand' },
  error: { label: 'Last fetch failed', variant: 'danger' },
  not_configured: { label: 'Not configured', variant: 'warning' },
};

function Field({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-0.5 font-medium">{value}</dd>
    </div>
  );
}

/** Upstox via a read-only analytics token: status, test, and setup steps. The token itself never reaches the browser. */
export function UpstoxCard() {
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ['upstox'], queryFn: api.upstox });
  const test = useMutation({ mutationFn: api.testUpstox, onSettled: () => refetch() });

  if (error) return <Alert variant="error" title="Upstox status unavailable">{error.message}</Alert>;
  if (isLoading || !data) return <Skeleton className="h-40 w-full" />;
  const meta = STATUS[data.status];
  const days = data.tokenExpiresAt ? Math.round((Date.parse(data.tokenExpiresAt) - Date.now()) / 86_400_000) : null;

  return (
    <Card>
      <CardHeader className="flex-row items-start justify-between gap-4">
        <div>
          <CardTitle>Upstox</CardTitle>
          <CardDescription>Real purchase cost for your Upstox stocks. On each refresh, Upstox holdings replace INDmoney's Upstox rows.</CardDescription>
        </div>
        <Badge variant={meta.variant}>{meta.label}</Badge>
      </CardHeader>
      <CardContent className="space-y-5">
        <dl className="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Authentication" value="Analytics token (read-only)" />
          <Field label="Data" value={<code className="text-xs">{data.endpoint}</code>} />
          <Field
            label="Token expires"
            value={data.tokenExpiresAt ? <>{formatDate(data.tokenExpiresAt.slice(0, 10))}{days !== null && <span className="text-xs font-normal text-muted"> ({days} days)</span>}</> : '—'}
          />
          <Field
            label="Last fetch"
            value={
              data.lastSync
                ? data.lastSync.status === 'ok'
                  ? `${data.lastSync.holdings} holdings · ${formatDateTime(data.lastSync.at)}`
                  : `Failed · ${formatDateTime(data.lastSync.at)}`
                : 'Never'
            }
          />
        </dl>

        {data.lastSync?.status === 'error' && data.lastSync.error && (
          <Alert variant="error" title="Upstox couldn't be read on the last refresh">
            {data.lastSync.error} INDmoney's Upstox rows are shown until this works.
          </Alert>
        )}

        {(data.status === 'not_configured' || data.status === 'error') && (
          <div className="rounded-xl border border-border bg-background/60 p-4 text-sm">
            <p className="font-medium">Set up</p>
            <ol className="mt-2 list-decimal space-y-1 pl-5 text-muted">
              <li>Upstox <span className="text-ink">Developer Apps → Analytics → Generate Token</span> (valid 1 year, read-only).</li>
              <li>Whitelist this computer's public <span className="text-ink">static IP</span> in the Upstox developer console. Portfolio calls are refused from any other IP.</li>
              <li>Add <code className="rounded bg-surface px-1 text-xs text-ink">UPSTOX_ANALYTICS_TOKEN=…</code> to <code className="rounded bg-surface px-1 text-xs text-ink">backend/.env</code>, then restart the backend.</li>
              <li>Click <span className="text-ink">Test Connection</span>, then <span className="text-ink">Refresh Data</span>.</li>
            </ol>
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => test.mutate()} disabled={test.isPending || !data.configured}>
            <PlugZap /> {test.isPending ? 'Testing…' : 'Test Connection'}
          </Button>
        </div>
        {test.data &&
          (test.data.ok ? (
            <Alert variant="info" title={`Upstox OK · ${test.data.holdings} holdings · ${test.data.latencyMs} ms`}>Press Refresh Data to use them.</Alert>
          ) : (
            <Alert variant="error" title="Upstox test failed">{test.data.error?.message}</Alert>
          ))}
        {test.error && <Alert variant="error" title="Upstox test failed">{test.error.message}</Alert>}
      </CardContent>
    </Card>
  );
}
