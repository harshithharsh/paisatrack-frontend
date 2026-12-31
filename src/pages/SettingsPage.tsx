import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Check, Download, FileText, LifeBuoy, LogIn, LogOut, Monitor, Moon, Pencil, Sun, Trash2, Unplug, X } from 'lucide-react';
import { useState, type FormEvent, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { RefreshButton, STATUS_META } from '@/components/ConnectionStatus';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { AccountsSettings, CurrencySelect, RewardsSettings } from '@/components/settings/MoneySettings';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useAuth, useDeleteAccount, useLogOut, useSetName } from '@/hooks/useAuth';
import { useConnection } from '@/hooks/usePortfolio';
import { api, apiUrl } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { useTheme, type ThemeChoice } from '@/lib/theme';
import { cn } from '@/lib/utils';

/** One setting: its name on the left, its control on the right. */
function Row({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 py-4">
      <div className="min-w-0 text-sm font-medium">{label}</div>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </div>
  );
}

const THEMES: [ThemeChoice, string, ReactNode][] = [
  ['light', 'Light', <Sun key="l" />],
  ['dark', 'Dark', <Moon key="d" />],
  ['system', 'System', <Monitor key="s" />],
];

function ThemeSwitch() {
  const [theme, setTheme] = useTheme();
  return (
    <div className="flex overflow-hidden rounded-lg border border-border" role="radiogroup" aria-label="Theme">
      {THEMES.map(([id, label, icon]) => (
        <button
          key={id}
          type="button"
          role="radio"
          aria-checked={theme === id}
          onClick={() => setTheme(id)}
          className={cn(
            'flex h-8 items-center gap-1.5 px-3 text-xs transition-colors [&_svg]:size-3.5',
            theme === id ? 'bg-navy font-medium text-white' : 'text-muted hover:bg-background',
          )}
        >
          {icon} {label}
        </button>
      ))}
    </div>
  );
}

/** Your own INDmoney account: its status, and the buttons to connect, refresh or disconnect. Everyone has one. */
function IndmoneyRow() {
  const qc = useQueryClient();
  const [params, setParams] = useSearchParams();
  const { data } = useConnection();
  const authorize = useMutation({
    mutationFn: api.authorize,
    onSuccess: (r) => (r.authorizationUrl ? window.location.assign(r.authorizationUrl) : qc.invalidateQueries({ queryKey: ['connection'] })),
  });
  const disconnect = useMutation({ mutationFn: api.disconnect, onSettled: () => qc.invalidateQueries() });
  const result = params.get('auth');
  const canSignIn = data?.authMethod === 'oauth';
  const dismiss = <Button size="sm" variant="ghost" onClick={() => setParams({})}>Dismiss</Button>;
  return (
    <>
      <Row
        label={
          <span className="flex flex-wrap items-center gap-2">
            INDmoney
            {data && <Badge variant={STATUS_META[data.status].variant}>{STATUS_META[data.status].label}</Badge>}
            {data?.lastSuccessfulSyncAt && <span className="text-xs font-normal text-muted">{formatDateTime(data.lastSuccessfulSyncAt)}</span>}
          </span>
        }
      >
        {canSignIn && !data?.authorized && (
          <Button size="sm" onClick={() => authorize.mutate()} disabled={authorize.isPending}><LogIn /> {authorize.isPending ? 'Opening…' : 'Connect'}</Button>
        )}
        <RefreshButton size="sm" />
        {canSignIn && data?.authorized && (
          <Button size="sm" variant="outline" onClick={() => disconnect.mutate()} disabled={disconnect.isPending}><Unplug /> Disconnect</Button>
        )}
      </Row>
      {(result || data?.lastSync?.error || authorize.error) && (
        <div className="space-y-2 px-5 pb-4">
          {result === 'success' && <Alert variant="info" title="INDmoney connected" action={dismiss} />}
          {result === 'error' && <Alert variant="error" title="INDmoney sign-in didn’t work" action={dismiss}>{params.get('message') ?? 'Please try again.'}</Alert>}
          {data?.lastSync?.error && <Alert variant="error" title="Last refresh failed">{data.lastSync.error}</Alert>}
          {authorize.error && <Alert variant="error" title="Couldn’t open INDmoney">{authorize.error.message}</Alert>}
        </div>
      )}
    </>
  );
}

/** Your name, with a pencil to change it in place. Enter saves, Escape cancels. */
function NameField({ name }: { name: string }) {
  const save = useSetName();
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(name);
  const start = () => {
    setText(name);
    save.reset();
    setEditing(true);
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const next = text.trim();
    if (!next || next === name) return setEditing(false);
    save.mutate(next, { onSuccess: () => setEditing(false) });
  };
  if (!editing) {
    return (
      <span className="flex min-w-0 items-center gap-1">
        <span className="truncate">{name}</span>
        <button type="button" onClick={start} aria-label="Edit name" title="Edit name"
          className="flex size-6 shrink-0 items-center justify-center rounded-md text-muted hover:bg-background hover:text-ink">
          <Pencil className="size-3.5" />
        </button>
      </span>
    );
  }
  return (
    <form onSubmit={submit} className="flex flex-wrap items-center gap-1">
      <Input aria-label="Your name" value={text} maxLength={40} autoFocus onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => e.key === 'Escape' && setEditing(false)} className="h-8 w-52" />
      <Button type="submit" size="icon" className="size-8" aria-label="Save name" disabled={save.isPending || !text.trim()}><Check /></Button>
      <Button type="button" size="icon" variant="ghost" className="size-8" aria-label="Cancel" onClick={() => setEditing(false)}><X /></Button>
      {save.error && <span className="w-full text-xs font-normal text-loss-ink" role="alert">{save.error.message}</span>}
    </form>
  );
}

/** Settings: account, theme, your INDmoney connection, your data. */
export function SettingsPage() {
  const auth = useAuth();
  const logOut = useLogOut();
  const del = useDeleteAccount();
  const owner = !!auth.data?.isOwner;
  const link = buttonVariants({ variant: 'outline', size: 'sm' });
  const remove = () => {
    const typed = window.prompt(
      'This permanently deletes your account and everything in it: budget, transactions, goals, investments and settings. It can’t be undone.\n\nType DELETE to confirm.',
    );
    if (typed?.trim().toUpperCase() === 'DELETE') del.mutate();
  };
  const name = auth.data?.name ?? '';
  return (
    <div className="space-y-4">
    <Card className="mx-auto w-full max-w-3xl divide-y divide-border">
      <Row
        label={
          <span className="flex min-w-0 items-center gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-navy text-sm font-semibold text-white" aria-hidden>
              {name.trim().charAt(0).toUpperCase() || '?'}
            </span>
            <span className="min-w-0">
              <NameField name={name} />
              {auth.data?.email && <span className="block truncate text-xs font-normal text-muted">{auth.data.email}</span>}
            </span>
          </span>
        }
      >
        <Button variant="outline" size="sm" onClick={() => logOut.mutate()} disabled={logOut.isPending}><LogOut /> Sign out</Button>
      </Row>
      <Row label="Theme"><ThemeSwitch /></Row>
      <Row label="Default currency"><CurrencySelect slot="app" /></Row>
      <Row label="Budget currency"><CurrencySelect slot="budget" /></Row>
      <IndmoneyRow />
      <Row label="Your data">
        <a className={link} href={apiUrl('/account/export')} download><Download /> Download</a>
        <a className={link} href={apiUrl('/legal/privacy')} target="_blank" rel="noreferrer"><FileText /> Privacy</a>
        <a className={link} href={apiUrl('/legal/support')} target="_blank" rel="noreferrer"><LifeBuoy /> Help</a>
      </Row>
      {!owner && auth.data && (
        <Row label={<span className="text-loss-ink">Delete account</span>}>
          <Button variant="destructive" size="sm" onClick={remove} disabled={del.isPending}><Trash2 /> {del.isPending ? 'Deleting…' : 'Delete'}</Button>
          {del.error && <span className="w-full text-xs text-loss-ink" role="alert">{del.error.message}</span>}
        </Row>
      )}
    </Card>
    <AccountsSettings />
    <RewardsSettings />
    </div>
  );
}
