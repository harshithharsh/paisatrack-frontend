import { useQueryClient } from '@tanstack/react-query';
import { KeyRound } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { RupaLogo } from '@/components/assistant/RupaLogo';
import { ConnectionsPage } from '@/pages/ConnectionsPage';
import { AccountSettings } from '@/pages/AccountSettings';
import { LoadError } from '@/components/states';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Select } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { useAssistantSettings, useGeminiModels, useSaveAssistantSettings } from '@/hooks/useAssistant';
import type { AssistantProvider, AssistantSettingsInput, KeyStatus } from '@/lib/api';
import { cn } from '@/lib/utils';

const label = 'block text-xs font-medium text-muted';

const PROVIDER = {
  anthropic: { name: 'Claude', keyLabel: 'Anthropic API key', placeholder: 'sk-ant-…', field: 'apiKey', help: 'Create one at console.anthropic.com → API keys. Usage is billed to that Anthropic account.' },
  gemini: { name: 'Gemini', keyLabel: 'Gemini API key', placeholder: 'AIza…', field: 'geminiApiKey', help: 'Create one at aistudio.google.com → Get API key. Google’s free tier has daily limits, and Google may use free-tier conversations to improve its products.' },
} as const;

/** A provider's API key: write-only. Shows whether one is set and its last 4 characters, never the key. */
function ApiKeyField({ provider, status }: { provider: AssistantProvider; status: KeyStatus }) {
  const save = useSaveAssistantSettings();
  const qc = useQueryClient();
  const [key, setKey] = useState('');
  const [confirming, setConfirming] = useState(false);
  const p = PROVIDER[provider];
  const saveKey = (value: string | null, done?: () => void) =>
    save.mutate({ [p.field]: value } as AssistantSettingsInput, {
      onSuccess: () => {
        done?.();
        if (provider === 'gemini') qc.invalidateQueries({ queryKey: ['gemini-models'] });
      },
    });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (key.trim()) saveKey(key.trim(), () => setKey(''));
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <span className={label}>{p.keyLabel}</span>
        {status.configured ? (
          status.source === 'shared' ? (
            <Badge variant="brand">Set · shared by the app owner</Badge>
          ) : (
            <Badge variant="brand">Set · ends in {status.last4}{status.source === 'environment' ? ' · from the backend .env' : ''}</Badge>
          )
        ) : (
          <Badge variant="neutral">Not set</Badge>
        )}
      </div>
      <form onSubmit={submit} className="flex flex-wrap gap-2">
        <Input
          type="password"
          aria-label={p.keyLabel}
          placeholder={status.source === 'shared' ? 'Optional: paste your own key to use it instead' : status.configured ? 'Paste a new key to replace it' : p.placeholder}
          autoComplete="off"
          spellCheck={false}
          value={key}
          onChange={(e) => setKey(e.target.value)}
          className="min-w-0 flex-1 basis-64 font-mono"
        />
        <Button type="submit" size="sm" className="h-9" disabled={!key.trim() || save.isPending}>
          <KeyRound /> {status.configured && status.source !== 'shared' ? 'Replace key' : 'Save key'}
        </Button>
        {status.source === 'settings' &&
          (confirming ? (
            <span className="inline-flex items-center gap-1">
              <Button type="button" size="sm" variant="destructive" className="h-9" onClick={() => saveKey(null, () => setConfirming(false))}>Remove</Button>
              <Button type="button" size="sm" variant="ghost" className="h-9" onClick={() => setConfirming(false)}>Keep</Button>
            </span>
          ) : (
            <Button type="button" size="sm" variant="ghost" className="h-9 text-loss-ink" onClick={() => setConfirming(true)}>Remove key</Button>
          ))}
      </form>
      {save.error && <p className="text-xs text-loss-ink" role="alert">{save.error.message}</p>}
      <p className="text-xs text-muted">{p.help} The key is stored in PaisaTrack’s own database on this computer and is never shown again.</p>
    </div>
  );
}

function ClaudeModel() {
  const { data } = useAssistantSettings();
  const save = useSaveAssistantSettings();
  if (!data) return null;
  return (
    <label className="block space-y-1">
      <span className={label}>Model</span>
      <Select value={data.model} onChange={(e) => save.mutate({ model: e.target.value })} className="w-full max-w-sm">
        {data.models.map((m) => <option key={m.id} value={m.id}>{m.label} — {m.note}</option>)}
      </Select>
    </label>
  );
}

/** Gemini's model list comes from Google for this key, so it is always current. */
function GeminiModel() {
  const { data } = useAssistantSettings();
  const save = useSaveAssistantSettings();
  const configured = !!data?.gemini.apiKey.configured;
  const models = useGeminiModels(configured);
  if (!data || !configured) return null;
  return (
    <label className="block space-y-1">
      <span className={label}>Model</span>
      {models.isLoading && <Skeleton className="h-9 w-full max-w-sm" />}
      {models.error && <p className="text-xs text-loss-ink" role="alert">{models.error.message}</p>}
      {models.data && (
        <Select value={data.gemini.model ?? ''} onChange={(e) => save.mutate({ geminiModel: e.target.value })} className="w-full max-w-sm">
          {!data.gemini.model && <option value="">Choose…</option>}
          {models.data.models.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
        </Select>
      )}
      <span className="block text-xs text-muted">“Flash” models are fast and on Google’s free tier.</span>
    </label>
  );
}

/** Things the assistant should know: who people are, which payee goes where. Sent with every message. */
function NotesField() {
  const { data } = useAssistantSettings();
  const save = useSaveAssistantSettings();
  const [notes, setNotes] = useState('');
  useEffect(() => setNotes(data?.notes ?? ''), [data?.notes]);
  if (!data) return null;
  const changed = notes.trim() !== data.notes;
  return (
    <div className="space-y-1">
      <label htmlFor="assistant-notes" className={label}>Notes for Rupa</label>
      <textarea
        id="assistant-notes"
        rows={8}
        maxLength={5000}
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        placeholder={'e.g.\nAnjith and Anju are the same person: money from Anjith goes to “Anju – for debt repayment”.\nS Sajayan and Shafeek pay rent.'}
        className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-brand/30"
      />
      <div className="flex items-center gap-2">
        <Button size="sm" disabled={!changed || save.isPending} onClick={() => save.mutate({ notes })}>Save notes</Button>
        {!changed && data.notes && <span className="text-xs text-muted">Saved</span>}
      </div>
    </div>
  );
}

/** The AI assistant: provider, API key, model and notes. */
function AssistantSettings() {
  const { data, isLoading, error } = useAssistantSettings();
  const save = useSaveAssistantSettings();
  const provider = data?.provider ?? 'anthropic';
  return (
    <Card className="max-w-3xl">
      <CardHeader className="border-b border-border py-3">
        <CardTitle className="flex items-center gap-2"><RupaLogo className="size-6" /> Rupa, your AI assistant</CardTitle>
      </CardHeader>
      <CardContent className="space-y-6 pt-4">
        {isLoading && <Skeleton className="h-40 w-full" />}
        {error && <LoadError error={error} />}
        {data && (
          <>
            <div className="space-y-1">
              <span className={label}>Provider</span>
              <div className="flex w-fit overflow-hidden rounded-lg border border-border" role="group" aria-label="Provider">
                {(['anthropic', 'gemini'] as const).map((p) => (
                  <button
                    key={p}
                    type="button"
                    aria-pressed={provider === p}
                    onClick={() => provider !== p && save.mutate({ provider: p })}
                    className={cn('h-8 px-3 text-xs transition-colors', provider === p ? 'bg-brand-soft font-medium text-brand-ink' : 'text-muted hover:bg-background')}
                  >
                    {PROVIDER[p].name}
                  </button>
                ))}
              </div>
            </div>
            {provider === 'anthropic' ? (
              <>
                <ApiKeyField provider="anthropic" status={data.apiKey} />
                <ClaudeModel />
              </>
            ) : (
              <>
                <ApiKeyField provider="gemini" status={data.gemini.apiKey} />
                <GeminiModel />
              </>
            )}
            <NotesField />
            <p className="text-xs text-muted">
              When you use the chat, your budget categories, transactions and account balances are sent to the provider chosen above ({PROVIDER[provider].name}) to answer. Nothing is sent until you add a key and send a message.
            </p>
          </>
        )}
      </CardContent>
    </Card>
  );
}

const TABS = [
  { id: 'connections', label: 'Data connections' },
  { id: 'assistant', label: 'Rupa' },
  { id: 'account', label: 'Account & data' },
] as const;
type Tab = (typeof TABS)[number]['id'];

/** Everything to set up in one place: where the data comes from (INDmoney, Upstox) and the AI assistant. */
export function SettingsPage() {
  const [params, setParams] = useSearchParams();
  const asked = params.get('tab');
  const tab: Tab = asked === 'assistant' || asked === 'account' ? asked : 'connections';
  return (
    <div className="space-y-4">
      <div className="flex w-fit overflow-hidden rounded-lg border border-border" role="tablist" aria-label="Settings">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setParams(t.id === 'connections' ? {} : { tab: t.id })}
            className={cn('h-8 px-3 text-xs transition-colors', tab === t.id ? 'bg-navy font-medium text-white' : 'text-muted hover:bg-background')}
          >
            {t.label}
          </button>
        ))}
      </div>
      {tab === 'connections' ? <ConnectionsPage /> : tab === 'assistant' ? <AssistantSettings /> : <AccountSettings />}
    </div>
  );
}
