import { type ClassValue, clsx } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';
import { containerKeys } from '@/theme/layout';
import { themeKeys } from '@/theme/tokens';

/**
 * tailwind-merge that knows the design tokens, so `cn('bg-a', 'bg-b')` keeps the last colour. Tailwind's own
 * keywords stay colours too, so `cn('border-transparent', 'border-brand-fiber-cyan')` keeps the cyan.
 */
const merge = extendTailwindMerge<'text-style'>({
  override: {
    theme: {
      color: [...themeKeys.color, 'transparent', 'current', 'inherit'],
      spacing: [...themeKeys.spacing],
      radius: [...themeKeys.radius],
      shadow: [...themeKeys.shadow],
      container: [...containerKeys],
    },
  },
  extend: {
    classGroups: {
      'text-style': [...themeKeys.textStyle],
    },
  },
});

export function cn(...inputs: ClassValue[]): string {
  return merge(clsx(inputs));
}
