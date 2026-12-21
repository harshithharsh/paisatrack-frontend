import { useId } from 'react';
import { cn } from '@/lib/utils';

/** PaisaTrack mark: the "P" with rising bars, trend arrow and leaf. Same drawing as public/favicon.svg. */
export function LogoMark({ className }: { className?: string }) {
  const id = useId().replace(/:/g, '');
  return (
    <svg viewBox="0 0 64 64" className={cn('size-10', className)} role="img" aria-label="PaisaTrack">
      <defs>
        <linearGradient id={`p${id}`} x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" stopColor="#1d4ed8" />
          <stop offset=".45" stopColor="#10b981" />
          <stop offset="1" stopColor="#7ee23f" />
        </linearGradient>
        <linearGradient id={`l${id}`} x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" stopColor="#0b8f6a" />
          <stop offset="1" stopColor="#34d399" />
        </linearGradient>
      </defs>
      <path fill={`url(#p${id})`} d="M9 4h22c11.6 0 21 9.4 21 21s-9.4 21-21 21h-5v12a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3z" />
      <g fill="#fff">
        <rect x="11" y="30" width="5.5" height="12" rx="1.5" />
        <rect x="19.5" y="25" width="5.5" height="14" rx="1.5" />
        <rect x="28" y="21" width="5.5" height="14" rx="1.5" />
      </g>
      <path d="M10 25.5 23 17l6 3.5 12.5-11" fill="none" stroke="#fff" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M35.5 8.5 43 8l-.5 7.5" fill="none" stroke="#fff" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
      <path fill={`url(#l${id})`} stroke="#fff" strokeWidth="2" d="M17 61c2-13 13-21 32-24-2 13-12 22-32 24z" />
    </svg>
  );
}

/** "Paisa" in navy, "Track" in brand green. */
export function Wordmark() {
  return (
    <p className="text-[1.3125rem] font-extrabold leading-none tracking-tight">
      <span className="text-navy dark:text-ink">Paisa</span>
      <span className="bg-gradient-to-b from-brand-bright to-brand-ink bg-clip-text text-transparent">Track</span>
    </p>
  );
}

export function Tagline() {
  return (
    <p className="flex items-center gap-1.5 whitespace-nowrap text-[0.5rem] font-medium uppercase tracking-[0.14em] text-muted">
      Track today <span className="size-1 rounded-full bg-brand" aria-hidden /> Build tomorrow
    </p>
  );
}
