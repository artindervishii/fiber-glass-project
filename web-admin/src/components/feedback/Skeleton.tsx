import { cn } from '@/lib/cn';

/**
 * A grey block in the shape of the content that is loading ("Shape of the content, no spinner for lists").
 * Size it with width/height classes; the pulse stops for reduced motion.
 */
export function Skeleton({ className, round = false }: { className?: string; round?: boolean }) {
  return (
    <span
      aria-hidden
      className={cn(
        'block bg-surface-sunken motion-safe:animate-pulse',
        round ? 'rounded-full' : 'rounded-cell',
        className,
      )}
    />
  );
}
