import { CircleAlert, CircleCheck, RefreshCw, TrendingUp } from 'lucide-react';
import { RupaLogo } from '@/components/assistant/RupaLogo';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useBrief, useWriteBrief } from '@/hooks/useAssistant';
import { ApiError } from '@/lib/api';
import { cn } from '@/lib/utils';

const PROVIDER = { anthropic: 'Claude', gemini: 'Gemini' } as const;
const when = (iso: string) => new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

function Points({ title, icon, tone, items, empty }: { title: string; icon: React.ReactNode; tone: 'gain' | 'warn'; items: string[]; empty: string }) {
  return (
    <section className="min-w-0">
      <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted">
        <span className={cn('[&_svg]:size-3.5', tone === 'gain' ? 'text-gain-ink' : 'text-warn-ink')}>{icon}</span>
        {title}
      </h3>
      {items.length ? (
        <ul className="mt-1.5 space-y-1.5">
          {items.map((t, i) => (
            <li key={i} className="flex gap-2 text-sm leading-snug text-ink">
              <span className={cn('mt-[0.4rem] size-1.5 shrink-0 rounded-full', tone === 'gain' ? 'bg-gain' : 'bg-warn')} aria-hidden />
              <span>{t}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-1.5 flex items-center gap-1.5 text-sm text-muted"><CircleCheck className="size-4 text-gain-ink" /> {empty}</p>
      )}
    </section>
  );
}

/** The AI's short read of the portfolio: how it is going, and what needs a look. Written only when asked. */
export function BriefCard() {
  const { data, isLoading } = useBrief();
  const write = useWriteBrief();
  const brief = data?.brief;
  const error = write.error;
  const needsSetup = error instanceof ApiError && error.status === 409 && /Settings/.test(error.message);

  return (
    <Card className="px-4 py-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <RupaLogo />
        <div className="min-w-0 flex-1 basis-48">
          <h2 className="text-base font-semibold leading-tight tracking-tight">{brief?.headline || 'Rupa’s brief'}</h2>
          <p className="truncate text-[0.6875rem] text-muted">
            {brief ? `Rupa’s brief · ${PROVIDER[brief.provider] ?? brief.provider} · ${when(brief.generatedAt)}` : 'How your portfolio is doing, and what needs a look'}
          </p>
        </div>
        <Button size="sm" variant="outline" className="h-8" disabled={write.isPending} onClick={() => write.mutate()}>
          <RefreshCw className={cn(write.isPending && 'animate-spin')} /> {write.isPending ? 'Writing…' : brief ? 'Update' : 'Write brief'}
        </Button>
      </div>

      {error && (
        <p className="mt-2 text-xs text-loss-ink" role="alert">
          {error.message} {needsSetup && <Link to="/settings?tab=assistant" className="font-medium underline">Open Settings</Link>}
        </p>
      )}
      {isLoading && <Skeleton className="mt-3 h-16 w-full" />}
      {brief && (
        <div className={cn('mt-3 grid gap-x-8 gap-y-3 border-t border-border pt-3 md:grid-cols-2', write.isPending && 'opacity-50')}>
          <Points title="How it’s going" icon={<TrendingUp />} tone="gain" items={brief.progress} empty="Nothing to report yet." />
          <Points title="Needs attention" icon={<CircleAlert />} tone="warn" items={brief.attention} empty="Nothing needs attention right now." />
        </div>
      )}
    </Card>
  );
}
