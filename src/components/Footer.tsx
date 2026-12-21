import { formatDateTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import { LogoMark } from './Logo';

/** "1.0.0" → "1.0", as AgileBoard shows it. */
const VERSION = __APP_VERSION__.replace(/\.0$/, '');

/** Product footer, laid out like AgileBoard's: brand and copyright on the left; version, build time and Quadpact on the right. */
export function Footer({ className }: { className?: string }) {
  return (
    <footer className={cn('flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 border-t border-border py-2.5 text-[0.6875rem] text-muted', className)}>
      <div className="flex flex-wrap items-center gap-2">
        <LogoMark className="size-4" />
        <span className="text-xs font-extrabold tracking-tight">
          <span className="text-navy dark:text-ink">Paisa</span>
          <span className="bg-gradient-to-b from-brand-bright to-brand-ink bg-clip-text text-transparent">Track</span>
        </span>
        <span className="border-l border-border pl-3 ml-1">© {new Date().getFullYear()} PaisaTrack. All rights reserved.</span>
      </div>
      <ul className="flex flex-wrap items-center tabular [&>li+li]:before:mx-2.5 [&>li+li]:before:inline-block [&>li+li]:before:h-2.5 [&>li+li]:before:w-px [&>li+li]:before:bg-border [&>li+li]:before:content-['']">
        <li className="inline-flex items-center">Version {VERSION}</li>
        <li className="inline-flex items-center" title={new Date(__BUILD_TIME__).toLocaleString('en-IN')}>Last updated {formatDateTime(__BUILD_TIME__)}</li>
        <li className="inline-flex items-center">Powered by&nbsp;<strong className="font-semibold text-ink">Quadpact</strong></li>
      </ul>
    </footer>
  );
}
