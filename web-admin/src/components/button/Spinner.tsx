import { LoaderCircle } from 'lucide-react';
import { cn } from '@/lib/cn';

/** The 16 px spinner used inside loading buttons and inline busy states. Decorative: the caller labels the state. */
export function Spinner({ className }: { className?: string }) {
  return <LoaderCircle aria-hidden className={cn('size-16 animate-spin', className)} strokeWidth={1.75} />;
}
