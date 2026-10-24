import { useMutation, useQueryClient } from '@tanstack/react-query';
import { LogIn, PlugZap, Unplug } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { RefreshButton, STATUS_META } from '@/components/ConnectionStatus';
import { LoadError } from '@/components/states';
import { UpstoxCard } from '@/components/UpstoxCard';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useConnection } from '@/hooks/usePortfolio';
import { api } from '@/lib/api';
import { formatDateTime } from '@/lib/format';

const AUTH_LABEL = { oauth: 'OAuth 2.1 (PKCE)', static_token: 'Access token from .env', mock: 'None (mock)', not_configured: 'Not configured' };

export function ConnectionsPage() {
  const qc = useQueryClient();
  const [params, setParams] = useSearchParams();
  const { data, isLoading, error } = useConnection();

  const test = useMutation({ mutationFn: api.testConnection, onSettled: () => qc.invalidateQueries({ queryKey: ['connection'] }) });
  const authorize = useMutation({
    mutationFn: api.authorize,
    onSuccess: (r) => {
      if (r.authorizationUrl) window.location.assign(r.authorizationUrl);
      else qc.invalidateQueries({ queryKey: ['connection'] });
    },
  });
  const disconnect = useMutation({ mutationFn: api.disconnect, onSettled: () => qc.invalidateQueries() });

  const authResult = params.get('auth');
  const clearAuth = () => setParams({});

  if (error) return <LoadError error={error} />;
  if (isLoading || !data) return <Skeleton className="h-72 w-full" />;

  const canSignIn = data.authMethod === 'oauth';

  return (
    <>
      {authResult === 'success' && (
        <Alert variant="info" title="INDmoney account connected" action={<Button size="sm" variant="ghost" onClick={clearAuth}>Dismiss</Button>}>
          Press Refresh Data to load your portfolio.
        </Alert>
      )}
      {authResult === 'error' && (
        <Alert variant="error" title="INDmoney sign-in failed" action={<Button size="sm" variant="ghost" onClick={clearAuth}>Dismiss</Button>}>
          {params.get('message') ?? 'Unknown error'}
        </Alert>
      )}
      {data.missingConfig.length > 0 && (
        <Alert variant="error" title="Missing backend configuration">
          Add to <code>backend/.env</code> and restart the backend:
          <ul className="mt-1 list-disc pl-4">{data.missingConfig.map((m) => <li key={m}>{m}</li>)}</ul>
        </Alert>
      )}

      <Card>
        <CardHeader className="flex-row items-start justify-between gap-4">
          <div>
            <CardTitle>{data.provider}</CardTitle>
            <CardDescription>Read-only access to your INDmoney portfolio through INDmoney's MCP server.</CardDescription>
          </div>
          <Badge variant={STATUS_META[data.status].variant}>{STATUS_META[data.status].label}</Badge>
        </CardHeader>
        <CardContent className="space-y-5">
          <dl className="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
            <Field label="Server" value={<code className="break-all text-xs">{data.serverUrl}</code>} />
            <Field label="Authentication" value={AUTH_LABEL[data.authMethod]} />
            <Field label="Scopes" value={data.scopes.join(', ')} />
            <Field label="Last successful sync" value={formatDateTime(data.lastSuccessfulSyncAt)} />
            <Field
              label="Last attempt"
              value={data.lastSync ? <span className="capitalize">{data.lastSync.status} · {formatDateTime(data.lastSync.finishedAt ?? data.lastSync.startedAt)}</span> : 'Never'}
            />
            <Field label="Data source" value={data.dataSource === 'mock' ? 'MOCK (labelled sample data)' : 'INDmoney (live)'} />
          </dl>

          {data.lastSync?.error && <Alert variant="error" title="Last sync failed">{data.lastSync.error}</Alert>}
          {data.lastSync && data.lastSync.warnings.length > 0 && (
            <Alert variant="warning" title="Warnings from the last sync">
              <ul className="list-disc pl-4">{data.lastSync.warnings.map((w) => <li key={w}>{w}</li>)}</ul>
            </Alert>
          )}

          <div className="flex flex-wrap gap-2">
            {canSignIn && !data.authorized && (
              <Button onClick={() => authorize.mutate()} disabled={authorize.isPending}>
                <LogIn /> {authorize.isPending ? 'Opening INDmoney…' : 'Connect INDmoney'}
              </Button>
            )}
            <Button variant="outline" onClick={() => test.mutate()} disabled={test.isPending}>
              <PlugZap /> {test.isPending ? 'Testing…' : 'Test Connection'}
            </Button>
            <RefreshButton />
            {canSignIn && data.authorized && (
              <Button variant="destructive" onClick={() => disconnect.mutate()} disabled={disconnect.isPending}>
                <Unplug /> Disconnect
              </Button>
            )}
          </div>

          {authorize.error && <Alert variant="error" title="Could not start INDmoney sign-in">{authorize.error.message}</Alert>}
          {test.data && (
            test.data.ok ? (
              <Alert variant="info" title={`Connection OK · ${test.data.latencyMs} ms`} />
            ) : (
              <Alert variant="error" title="Connection test failed">{test.data.error?.message}</Alert>
            )
          )}
          {test.error && <Alert variant="error" title="Connection test failed">{test.error.message}</Alert>}
        </CardContent>
      </Card>
      <UpstoxCard />
    </>
  );
}

function Field({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-0.5 font-medium">{value}</dd>
    </div>
  );
}
