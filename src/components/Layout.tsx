import { useMutationState } from '@tanstack/react-query';
import { Briefcase, CreditCard, LayoutDashboard, PieChart, Settings, Target, Wallet } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { Alert } from '@/components/ui/alert';
import { useConnection } from '@/hooks/usePortfolio';
import type { RefreshResponse } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import { AssistantChat } from './assistant/AssistantChat';
import { Footer } from './Footer';
import { UserMenu } from './UserMenu';
import { LogoMark, Tagline, Wordmark } from './Logo';

const NAV = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/investments', label: 'Investments', icon: PieChart },
  { to: '/holdings', label: 'Holdings', icon: Briefcase },
  { to: '/liabilities', label: 'Liabilities', icon: CreditCard },
  { to: '/budget', label: 'Budget', icon: Wallet },
  { to: '/goals', label: 'Goals', icon: Target },
  { to: '/settings', label: 'Settings', icon: Settings },
];

const TITLES: Record<string, string> = Object.fromEntries(NAV.map((n) => [n.to, n.label]));

/** Header, page content and footer share one width so their edges line up. */
const CONTAINER = 'mx-auto w-full max-w-[105rem] px-4 sm:px-6';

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

/** Every page as an icon down the left edge, below the header. Each icon's name shows as a tooltip. */
function Sidebar() {
  return (
    // Phones: a tab bar along the bottom (the side rail would take a seventh of the width). Wider: the icon rail.
    <aside className="fixed inset-x-0 bottom-0 z-30 h-14 border-t border-border bg-surface pb-[env(safe-area-inset-bottom)] sm:inset-x-auto sm:left-0 sm:top-16 sm:h-auto sm:w-16 sm:border-r sm:border-t-0 sm:pb-0">
      <nav aria-label="Main" className="h-full sm:py-3">
        <ul className="flex h-full items-center justify-around sm:flex-col sm:justify-start sm:gap-1.5">
          {NAV.map(({ to, label, icon: Icon }) => (
            // Settings sits apart at the foot of the rail (on phones it stays last in the tab bar).
            <li key={to} className={to === '/settings' ? 'sm:mt-auto' : undefined}>
              <NavLink
                to={to}
                end={to === '/'}
                aria-label={label}
                className={({ isActive }) =>
                  cn(
                    'group relative flex size-10 items-center justify-center rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40',
                    isActive ? 'bg-brand-soft text-brand-ink' : 'text-muted hover:bg-background hover:text-ink',
                  )
                }
              >
                <Icon className="size-5 shrink-0" strokeWidth={1.9} aria-hidden />
                {/* The link's name, shown as a tooltip on hover and keyboard focus. */}
                <span aria-hidden className="pointer-events-none absolute left-full top-1/2 z-50 ml-3 hidden -translate-y-1/2 whitespace-nowrap sm:block rounded-md bg-navy px-2 py-1 text-xs font-medium text-white opacity-0 shadow-md transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                  {label}
                </span>
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </aside>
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

  return (
    // A full-height column, so the footer sits at the bottom of the window even when a page is short.
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-40 h-16 border-b border-border bg-surface/95 backdrop-blur">
        <div className="flex h-full items-center justify-between gap-4 px-4 sm:px-6">
          <Brand />
          <UserMenu />
        </div>
      </header>
      <Sidebar />
      <div className="flex flex-1 flex-col pb-16 sm:pb-0 sm:pl-16">
        {/* Pages that fill the window on large screens (lg:flex-1 lg:basis-0) take whatever height is left here. */}
        <main className={cn(CONTAINER, 'flex flex-1 flex-col gap-6 py-6')}>
          {/* The page name isn't shown (the highlighted sidebar icon already says it) but stays for screen readers. */}
          <h1 className="sr-only">{TITLES[pathname] ?? 'Dashboard'}</h1>
          {data?.dataSource === 'mock' && (
            <Alert variant="warning" title="MOCK DATA — not your INDmoney portfolio">
              The backend is running with INDMONEY_MODE=mock. Every figure on screen is invented for UI development.
            </Alert>
          )}
          <RefreshResultBanner />
          {children}
        </main>
        {/* Room on the right for the floating assistant button. */}
        <Footer className={cn(CONTAINER, 'shrink-0 pr-20 sm:pr-24')} />
      </div>
      <AssistantChat />
    </div>
  );
}
