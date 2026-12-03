import { cva, type VariantProps } from 'class-variance-authority';
import { Slot } from 'radix-ui';
import { type ComponentPropsWithRef, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Spinner } from './Spinner';

/**
 * Buttons as drawn on the Design System · Buttons and forms board: one primary action per view, success and
 * danger only for decisions, tonal danger for "Reject" next to "Approve".
 */
export const buttonVariants = cva(
  [
    'inline-flex shrink-0 items-center justify-center gap-6 rounded-control fga-body-default font-medium whitespace-nowrap',
    'transition-colors outline-none focus-visible:shadow-focus-ring',
    'disabled:pointer-events-none disabled:opacity-45 aria-disabled:pointer-events-none aria-disabled:opacity-45',
    '[&_svg]:pointer-events-none [&_svg]:size-16 [&_svg]:shrink-0',
  ],
  {
    variants: {
      variant: {
        primary:
          'bg-action-primary text-action-on-primary hover:bg-action-primary-pressed active:bg-action-primary-pressed',
        secondary:
          'border border-admin-border-strong bg-surface-default text-text-primary hover:bg-admin-surface-subtle active:bg-surface-sunken',
        ghost: 'text-admin-text-secondary hover:bg-surface-sunken active:bg-admin-border-default',
        success:
          'bg-status-success text-status-on-success hover:bg-status-success-pressed active:bg-status-success-pressed',
        danger:
          'bg-status-danger text-action-on-primary hover:bg-status-danger-pressed active:bg-status-danger-pressed',
        dangerTonal:
          'bg-status-danger-subtle text-status-danger-text hover:bg-status-danger-subtle-pressed active:bg-status-danger-subtle-pressed',
        link: 'h-auto px-0 text-text-accent underline-offset-2 hover:underline',
      },
      size: {
        small: 'h-control-small px-10',
        default: 'h-control-default px-12',
        large: 'h-control-large px-16',
      },
      fullWidth: { true: 'w-full' },
    },
    compoundVariants: [{ variant: 'link', className: 'h-auto px-0' }],
    defaultVariants: { variant: 'secondary', size: 'default' },
  },
);

export type ButtonVariantProps = VariantProps<typeof buttonVariants>;

export interface ButtonProps extends ComponentPropsWithRef<'button'>, ButtonVariantProps {
  /** Shows a spinner, keeps the label and blocks clicks. */
  loading?: boolean;
  /** Icon before the label. */
  icon?: ReactNode;
  /** Icon after the label (e.g. a chevron for a menu button). */
  trailingIcon?: ReactNode;
  /** Render the child element (e.g. a Link) with the button's styles. */
  asChild?: boolean;
}

export function Button({
  className,
  variant,
  size,
  fullWidth,
  loading = false,
  icon,
  trailingIcon,
  asChild = false,
  disabled,
  children,
  type = 'button',
  ...props
}: ButtonProps) {
  const classes = cn(buttonVariants({ variant, size, fullWidth }), className);
  if (asChild) {
    return (
      <Slot.Root className={classes} {...props}>
        {children}
      </Slot.Root>
    );
  }
  return (
    <button
      type={type}
      className={classes}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading ? <Spinner /> : icon}
      {children}
      {trailingIcon}
    </button>
  );
}
