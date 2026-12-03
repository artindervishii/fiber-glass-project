import { type ComponentPropsWithRef, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Tooltip } from '../overlay/Tooltip';

const sizes = {
  small: 'size-control-small',
  default: 'size-control-default',
  large: 'size-control-large',
  /** 34 px top-bar buttons (bell, search, menu) with 18 px icons. */
  shell: 'size-34 [&_svg]:size-18',
} as const;

const variants = {
  ghost: 'text-admin-text-secondary hover:bg-surface-sunken active:bg-admin-border-default',
  secondary:
    'border border-admin-border-strong bg-surface-default text-text-primary hover:bg-admin-surface-subtle active:bg-surface-sunken',
  onBrand: 'text-admin-sidebar-text hover:bg-admin-sidebar-item-active hover:text-text-on-brand',
} as const;

export interface IconButtonProps extends Omit<ComponentPropsWithRef<'button'>, 'children'> {
  /** Accessible name, also shown as the tooltip. */
  label: string;
  icon: ReactNode;
  size?: keyof typeof sizes;
  variant?: keyof typeof variants;
  /** Hide the tooltip (e.g. when a visible label is next to the button). */
  noTooltip?: boolean;
}

/** A square button with only an icon. It always has an accessible name and, by default, a tooltip. */
export function IconButton({
  label,
  icon,
  size = 'default',
  variant = 'ghost',
  noTooltip = false,
  className,
  type = 'button',
  ...props
}: IconButtonProps) {
  const button = (
    <button
      type={type}
      aria-label={label}
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-control transition-colors outline-none',
        'focus-visible:shadow-focus-ring disabled:pointer-events-none disabled:opacity-45',
        '[&_svg]:size-16 [&_svg]:shrink-0',
        sizes[size],
        variants[variant],
        className,
      )}
      {...props}
    >
      {icon}
    </button>
  );
  return noTooltip ? button : <Tooltip content={label}>{button}</Tooltip>;
}
