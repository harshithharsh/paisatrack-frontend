import { forwardRef, type ReactNode } from 'react';
import { Button, type ButtonProps } from '@/components/ui/button';
import { cn } from '@/lib/utils';

/** An icon-only button whose label shows as a tooltip on hover and keyboard focus (and is its accessible name). */
export const IconButton = forwardRef<HTMLButtonElement, Omit<ButtonProps, 'children'> & { label: string; icon: ReactNode }>(
  ({ label, icon, className, ...props }, ref) => (
    <span className="group relative inline-flex">
      <Button ref={ref} size="icon" aria-label={label} className={className} {...props}>{icon}</Button>
      <span
        role="tooltip"
        className={cn(
          'pointer-events-none absolute right-0 top-full z-20 mt-1.5 whitespace-nowrap rounded-md bg-navy px-2 py-1 text-xs font-medium text-white opacity-0 shadow-md transition-opacity',
          'group-hover:opacity-100 group-focus-within:opacity-100',
        )}
      >
        {label}
      </span>
    </span>
  ),
);
IconButton.displayName = 'IconButton';
