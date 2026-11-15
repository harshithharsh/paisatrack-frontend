import { useId } from 'react';
import { cn } from '@/lib/utils';

/**
 * Rupa's mark: a rupee sign in a green-to-navy badge with a small spark for "AI".
 * `plain` draws only the white sign and spark, for use on a dark button.
 */
export function RupaLogo({ className, plain = false }: { className?: string; plain?: boolean }) {
  const id = useId();
  return (
    <svg viewBox="0 0 32 32" className={cn('size-7 shrink-0', className)} role="img" aria-label="Rupa" fill="none">
      {!plain && (
        <>
          <defs>
            <linearGradient id={id} x1="4" y1="2" x2="28" y2="30" gradientUnits="userSpaceOnUse">
              <stop stopColor="#34d399" />
              <stop offset="0.55" stopColor="#059669" />
              <stop offset="1" stopColor="#0f2a3f" />
            </linearGradient>
          </defs>
          <rect width="32" height="32" rx="9" fill={`url(#${id})`} />
        </>
      )}
      {/* ₹: two bars, the bowl, and the leg */}
      <path d="M9.5 9.5h11M9.5 13.5h11M9.5 9.5h3.75a4 4 0 0 1 0 8H9.5l7.25 6.5" stroke="#fff" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
      {/* spark */}
      <path d="M23.5 16.5c.35 1.9 1.1 2.65 3 3-1.9.35-2.65 1.1-3 3-.35-1.9-1.1-2.65-3-3 1.9-.35 2.65-1.1 3-3Z" fill="#fde68a" />
    </svg>
  );
}
