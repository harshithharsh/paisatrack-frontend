import { useMutationState } from '@tanstack/react-query';
import { Briefcase, CreditCard, LayoutDashboard, PieChart, Plug, Target } from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { Alert } from '@/components/ui/alert';
import { useConnection, useSummary } from '@/hooks/usePortfolio';
import type { RefreshResponse } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import { RefreshButton, STATUS_META } from './ConnectionStatus';
import { LogoMark, Tagline, Wordmark } from './Logo';

const NAV = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/investments', label: 'Investments', icon: PieChart },
  { to: '/holdings', label: 'Holdings', icon: Briefcase },
  { to: '/liabilities', label: 'Liabilities', icon: CreditCard },
  { to: '/goals', label: 'Goals', icon: Target },
  { to: '/connections', label: 'Data Connections', icon: Plug },
];

const TITLES: Record<string, string> = Object.fromEntries(NAV.map((n) => [n.to, n.label]));

/** Header, nav bar, page content and footer share one width so their edges line up. */
const CONTAINER = 'mx-auto w-full max-w-7xl px-4 sm:px-6';

const DOT = { success: 'bg-gain', brand: 'bg-brand', warning: 'bg-warn', danger: 'bg-loss' };

/** Logo + name. Links home; the tagline shows only where there is room. */
function Brand() {
  return (
    <Link to="/" aria-label="PaisaTrack home" className="flex shrink-0 items-center gap-2.5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40">
      <LogoMark className="size-9 shrink-0" />
      <span className="flex flex-col gap-1">
        <Wordmark />
        <span className="hidden sm:block"><Tagline /></span>
      </span>
    </Link>
  );
}

/** Connection status as a small chip; the last sync time is in its tooltip. */
function StatusChip() {
  const { data } = useConnection();
  if (!data) return null;
  const meta = STATUS_META[data.status];
  const label = `${meta.label} · Last sync ${formatDateTime(data.lastSuccessfulSyncAt)}`;
  return (
    <Link
      to="/connections"
      title={label}
      aria-label={label}
      className="hidden shrink-0 items-center gap-2 rounded-full border border-border px-3 py-1 text-xs text-muted hover:text-ink md:inline-flex"
    >
      <span className={cn('size-2 rounded-full', DOT[meta.variant])} />
      {meta.label}
    </Link>
  );
}

/** Horizontal navigation below the header. Scrolls sideways on narrow screens. */
function NavBar() {
  const { pathname } = useLocation();
  const listRef = useRef<HTMLUListElement>(null);
  // On narrow screens the bar scrolls; keep the current page's tab in view.
  useEffect(() => {
    const active = listRef.current?.querySelector<HTMLElement>('[aria-current="page"]');
    const list = listRef.current;
    if (active && list && list.scrollWidth > list.clientWidth) {
      const a = active.getBoundingClientRect();
      const l = list.getBoundingClientRect();
      // Centre the tab within the scrolling list (the browser clamps at either end).
      list.scrollTo?.({ left: list.scrollLeft + (a.left - l.left) - (l.width - a.width) / 2 });
    }
  }, [pathname]);
  return (
    <nav aria-label="Main" className="sticky top-16 z-30 border-b border-border bg-surface">
      <div className={cn(CONTAINER, 'flex items-center gap-3')}>
        <ul ref={listRef} className="-mb-px flex min-w-0 flex-1 gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {NAV.map(({ to, label, icon: Icon }) => (
            <li key={to} className="shrink-0">
              <NavLink
                to={to}
                end={to === '/'}
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-2 whitespace-nowrap border-b-2 px-3 py-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand/40',
                    isActive ? 'border-brand text-brand-ink' : 'border-transparent text-muted hover:border-border hover:text-ink',
                  )
                }
              >
                <Icon className="size-[18px] shrink-0" strokeWidth={1.9} />
                {label}
              </NavLink>
            </li>
          ))}
        </ul>
        <StatusChip />
      </div>
    </nav>
  );
}

function RefreshResultBanner() {
  const states = useMutationState({ filters: { mutationKey: ['refresh'] }, select: (m) => m.state });
  const last = states.at(-1);
  if (!last || last.status === 'pending' || last.status === 'idle') return null;
  if (last.status === 'error') return <Alert variant="error" title="Refresh failed">{(last.error as Error).message}</Alert>;
  const r = last.data as RefreshResponse;
  if (!r.ok) {
    return <Alert variant="error" title="Refresh failed">{r.sync?.error ?? r.error?.message ?? 'Unknown error'}</Alert>;
  }
  if (r.sync?.status === 'partial') {
    return (
      <Alert variant="warning" title="Refreshed with partial data">
        <ul className="list-disc pl-4">{r.sync.warnings.map((w) => <li key={w}>{w}</li>)}</ul>
      </Alert>
    );
  }
  return null;
}

export function Layout({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const { data } = useConnection();
  const summary = useSummary();

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-40 h-16 border-b border-border bg-surface/95 backdrop-blur">
        <div className={cn(CONTAINER, 'flex h-full items-center justify-between gap-4')}>
          <Brand />
          <RefreshButton size="sm" />
        </div>
      </header>
      <NavBar />
      <main className={cn(CONTAINER, 'space-y-6 py-6')}>
        {/* The page name isn't shown (the active tab already says it) but stays for screen readers. */}
        <h1 className="sr-only">{TITLES[pathname] ?? 'Dashboard'}</h1>
        {data?.dataSource === 'mock' && (
          <Alert variant="warning" title="MOCK DATA — not your INDmoney portfolio">
            The backend is running with INDMONEY_MODE=mock. Every figure on screen is invented for UI development.
          </Alert>
        )}
        <RefreshResultBanner />
        {children}
      </main>
      <footer className={cn(CONTAINER, 'border-t border-border py-4 text-xs text-muted')}>
        {summary.data?.asOf ? <>Portfolio as of {formatDateTime(summary.data.asOf)}</> : 'No portfolio data synced yet'}
      </footer>
    </div>
  );
}
