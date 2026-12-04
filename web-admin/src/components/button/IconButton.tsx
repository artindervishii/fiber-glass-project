import { type ComponentPropsWithRef, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Tooltip } from '../overlay/Tooltip';

const sizes = {
  /** 28 px: inside rows, chips and dense toolbars. */
  small: 'size-control-small',
  /** 32 px: the default, also in the top bar. */
  default: 'size-control-default',
  /** 36 px: next to large buttons in a page header. */
  large: 'size-control-form',
} as const;

const variants = {
  ghost:
    'text-admin-text-secondary hover:bg-status-neutral-subtle hover:text-text-primary active:bg-surface-pressed aria-expanded:bg-status-neutral-subtle aria-expanded:text-text-primary',
  outline:
    'border border-admin-border-strong bg-surface-default text-text-primary hover:bg-admin-surface-subtle active:bg-surface-sunken',
} as const;

export interface IconButtonProps extends Omit<ComponentPropsWithRef<'button'>, 'children'> {
  /** Accessible name, also shown as the tooltip. */
  label: string;
  icon: ReactNode;
  size?: keyof typeof sizes;
  variant?: keyof typeof variants;
  /** Hide the tooltip (e.g. when a visible label is next to the button). */
  noTooltip?: boolean;
  /** Keyboard hint shown in the tooltip ("Ctrl K"). */
  shortcut?: string;
}

/** A square button with only an icon. It always has an accessible name and, by default, a tooltip. */
export function IconButton({
  label,
  icon,
  size = 'default',
  variant = 'ghost',
  noTooltip = false,
  shortcut,
  className,
  type = 'button',
  ...props
}: IconButtonProps) {
  const button = (
    <button
      type={type}
      aria-label={label}
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-control transition-colors duration-150 outline-none',
        'focus-visible:shadow-focus-ring disabled:pointer-events-none disabled:text-text-disabled',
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
  return noTooltip ? (
    button
  ) : (
    <Tooltip content={label} shortcut={shortcut}>
      {button}
    </Tooltip>
  );
}
