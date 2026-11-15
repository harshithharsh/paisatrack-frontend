import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { DownloadCloud } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { api, type UpstoxStatus } from '@/lib/api';
import { formatDate, formatDateTime } from '@/lib/format';

const STATUS: Record<UpstoxStatus['status'], { label: string; variant: 'success' | 'brand' | 'warning' }> = {
  synced: { label: 'Synced · stored copy in use', variant: 'success' },
  configured: { label: 'Token set · not synced yet', variant: 'brand' },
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

/**
 * Upstox, synced once: "Sync once" reads your Upstox holdings a single time and stores them. Every later refresh
 * takes the purchase cost from that copy (INDmoney doesn't get it from Upstox) and keeps INDmoney's daily prices.
 * The token itself never reaches the browser.
 */
export function UpstoxCard() {
  const qc = useQueryClient();
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ['upstox'], queryFn: api.upstox });
  const once = useMutation({
    mutationFn: api.syncUpstoxOnce,
    onSettled: () => {
      refetch();
      qc.invalidateQueries();
    },
  });

  if (error) return <Alert variant="error" title="Upstox status unavailable">{error.message}</Alert>;
  if (isLoading || !data) return <Skeleton className="h-40 w-full" />;
  const meta = STATUS[data.status];
  const days = data.tokenExpiresAt ? Math.round((Date.parse(data.tokenExpiresAt) - Date.now()) / 86_400_000) : null;
  const failed = once.data && !once.data.ok ? once.data.error : null;

  return (
    <Card>
      <CardHeader className="flex-row items-start justify-between gap-4">
        <CardTitle>Upstox</CardTitle>
        <Badge variant={meta.variant}>{meta.label}</Badge>
      </CardHeader>
      <CardContent className="space-y-5">
        <dl className="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Synced" value={data.snapshot ? `${formatDateTime(data.snapshot.fetchedAt)} · ${data.snapshot.holdings} holdings` : 'Never'} />
          <Field label="In INDmoney too" value={data.lastSync ? `${data.lastSync.replaced} · cost added` : '—'} />
          <Field label="Only in Upstox" value={data.lastSync ? `${data.lastSync.added ?? 0} · added from the copy` : '—'} />
          <Field
            label="Token expires"
            value={data.tokenExpiresAt ? <>{formatDate(data.tokenExpiresAt.slice(0, 10))}{days !== null && <span className="text-xs font-normal text-muted"> ({days} days)</span>}</> : '—'}
          />
        </dl>

        <p className="text-sm text-muted">
          PaisaTrack reads Upstox only when you press <span className="text-ink">Sync once</span>, and stores what it gets.
          Holdings INDmoney also lists keep INDmoney’s daily prices and get their purchase cost from the copy; holdings only in
          Upstox show the prices from the sync day. Sync again after you buy or sell on Upstox, or to update those prices.
        </p>

        {data.status === 'not_configured' && (
          <div className="rounded-xl border border-border bg-background/60 p-4 text-sm">
            <p className="font-medium">Set up</p>
            <ol className="mt-2 list-decimal space-y-1 pl-5 text-muted">
              <li>Upstox <span className="text-ink">Developer Apps → Analytics → Generate Token</span> (valid 1 year, read-only).</li>
              <li>Add <code className="rounded bg-surface px-1 text-xs text-ink">UPSTOX_ANALYTICS_TOKEN=…</code> to <code className="rounded bg-surface px-1 text-xs text-ink">backend/.env</code>, then restart the backend.</li>
            </ol>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" onClick={() => once.mutate()} disabled={once.isPending || !data.configured}>
            <DownloadCloud /> {once.isPending ? 'Syncing…' : data.snapshot ? 'Sync again' : 'Sync once'}
          </Button>
        </div>
        {once.data?.ok && (
          <Alert variant="info" title={`Stored ${once.data.holdings} Upstox holdings`}>
            {once.data.refreshed ? 'Your holdings now use their purchase cost.' : 'Press Refresh Data to apply them.'}
          </Alert>
        )}
        {failed && (
          <Alert variant="error" title="Upstox couldn’t be read">
            {failed.message}
            {failed.code === 'forbidden' && (
              <> Upstox only answers from the static IP whitelisted in its developer console: add this network’s IP there (or sync from that network), then press Sync once. You only need to do this once.</>
            )}
          </Alert>
        )}
        {once.error && <Alert variant="error" title="Upstox couldn’t be read">{once.error.message}</Alert>}
      </CardContent>
    </Card>
  );
}
