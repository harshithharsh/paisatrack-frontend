import { ChevronDown, LogOut, RefreshCw, Settings } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth, useLogOut } from '@/hooks/useAuth';
import { useConnection, useRefresh } from '@/hooks/usePortfolio';
import { cn } from '@/lib/utils';

const item = 'flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm text-ink hover:bg-background disabled:opacity-50 [&_svg]:size-4 [&_svg]:text-muted';

/** Who is signed in, top right: opens to Refresh data, Settings and Log out. */
export function UserMenu() {
  const { data } = useAuth();
  const logOut = useLogOut();
  const refresh = useRefresh();
  const conn = useConnection();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const busy = refresh.isPending || !!conn.data?.syncInProgress;
  const name = data?.authenticated ? data.name ?? 'You' : 'You';

  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', away);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', away);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Account: ${name}`}
        className="flex items-center gap-2 rounded-full border border-border py-1 pl-1 pr-2 text-sm hover:bg-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
      >
        <span className="flex size-7 items-center justify-center rounded-full bg-navy text-xs font-semibold uppercase text-white">{name.slice(0, 1)}</span>
        <span className="hidden max-w-32 truncate font-medium sm:block">{name}</span>
        {busy ? <RefreshCw className="size-3.5 animate-spin text-muted" aria-label="Refreshing" /> : <ChevronDown className={cn('size-3.5 text-muted transition-transform', open && 'rotate-180')} aria-hidden />}
      </button>
      {open && (
        <div role="menu" className="absolute right-0 top-full z-50 mt-1.5 w-48 overflow-hidden rounded-xl border border-border bg-surface py-1 shadow-lg">
          <button type="button" role="menuitem" className={item} disabled={busy} onClick={() => { refresh.mutate(); setOpen(false); }}>
            <RefreshCw className={cn(busy && 'animate-spin')} /> {busy ? 'Refreshing…' : 'Refresh data'}
          </button>
          <Link to="/settings" role="menuitem" className={item} onClick={() => setOpen(false)}><Settings /> Settings</Link>
          {data?.authenticated && (
            <button type="button" role="menuitem" className={cn(item, 'border-t border-border')} disabled={logOut.isPending} onClick={() => logOut.mutate()}>
              <LogOut /> Log out
            </button>
          )}
        </div>
      )}
    </div>
  );
}
