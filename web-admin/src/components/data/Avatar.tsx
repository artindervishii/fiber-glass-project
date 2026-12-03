import { cn } from '@/lib/cn';

const sizes = {
  small: 'size-24 ui-tiny',
  default: 'size-28 ui-initials',
  medium: 'size-32 fga-label font-semibold',
  large: 'size-40 fga-body-strong',
} as const;

/** "Arben Krasniqi" → "AK"; one word gives its first two letters. */
export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '';
  if (words.length === 1) return words[0]!.slice(0, 2).toLocaleUpperCase();
  return `${words[0]![0]}${words[words.length - 1]![0]}`.toLocaleUpperCase();
}

export interface AvatarProps {
  name: string;
  size?: keyof typeof sizes;
  className?: string;
}

/** Initials on Accent/Subtle, as on every person cell and the account menu. Decorative next to the name. */
export function Avatar({ name, size = 'default', className }: AvatarProps) {
  return (
    <span
      aria-hidden
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full bg-accent-subtle font-inter text-admin-accent-strong select-none',
        sizes[size],
        className,
      )}
    >
      {initials(name)}
    </span>
  );
}
