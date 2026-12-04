import { cva, type VariantProps } from 'class-variance-authority';
import { Slot } from 'radix-ui';
import { type ComponentPropsWithRef, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Spinner } from './Spinner';

/**
 * Buttons. One `primary` per screen or dialog; `outline` (the default) for the other actions next to it;
 * `secondary` (tonal) for a quiet but visible action such as "Add holiday"; `ghost` inside toolbars, menus and
 * rows; `destructive` (red text and outline) to start a removal, and `danger` (solid red) only on the confirming
 * step. `small` (28 px) sits in rows and cards, `default` (32 px) everywhere else, `large` (36 px) in page headers
 * and on the sign-in pages. A button is only as wide as its label, unless `fullWidth`.
 */
export const buttonVariants = cva(
  [
    'inline-flex shrink-0 items-center justify-center gap-6 rounded-control border border-transparent whitespace-nowrap',
    'transition-colors duration-150 outline-none focus-visible:shadow-focus-ring',
    'disabled:pointer-events-none aria-disabled:pointer-events-none',
    '[&_svg]:pointer-events-none [&_svg]:size-16 [&_svg]:shrink-0',
  ],
  {
    variants: {
      variant: {
        primary: [
          'bg-action-primary text-action-on-primary hover:bg-action-primary-pressed active:bg-action-primary-pressed',
          'disabled:bg-action-disabled disabled:text-text-tertiary aria-disabled:bg-action-disabled aria-disabled:text-text-tertiary',
        ],
        secondary: [
          'bg-status-neutral-subtle text-text-primary hover:bg-surface-pressed active:bg-surface-pressed',
          'disabled:text-text-tertiary aria-disabled:text-text-tertiary',
        ],
        outline: [
          'border-admin-border-strong bg-surface-default text-text-primary hover:bg-admin-surface-subtle active:bg-surface-sunken',
          'disabled:border-admin-border-default disabled:text-text-tertiary aria-disabled:border-admin-border-default aria-disabled:text-text-tertiary',
        ],
        ghost: [
          'text-admin-text-secondary hover:bg-status-neutral-subtle hover:text-text-primary active:bg-surface-pressed',
          'disabled:text-text-tertiary aria-disabled:text-text-tertiary',
        ],
        destructive: [
          'border-admin-border-strong bg-surface-default text-status-danger-text hover:border-status-danger hover:bg-status-danger-subtle active:bg-status-danger-subtle-pressed',
          'disabled:border-admin-border-default disabled:text-text-tertiary aria-disabled:border-admin-border-default aria-disabled:text-text-tertiary',
        ],
        danger: [
          'bg-status-danger text-text-on-brand hover:bg-status-danger-pressed active:bg-status-danger-pressed',
          'disabled:bg-action-disabled disabled:text-text-tertiary aria-disabled:bg-action-disabled aria-disabled:text-text-tertiary',
        ],
        link: 'border-0 text-text-accent underline-offset-2 hover:underline disabled:text-text-tertiary',
      },
      size: {
        small: 'h-control-small px-8 fga-label',
        default: 'h-control-default px-12 fga-body-strong',
        large: 'h-control-form px-16 fga-body-strong',
      },
      fullWidth: { true: 'w-full' },
    },
    compoundVariants: [{ variant: 'link', className: 'h-auto px-0' }],
    defaultVariants: { variant: 'outline', size: 'default' },
  },
);

export type ButtonVariantProps = VariantProps<typeof buttonVariants>;

export interface ButtonProps extends ComponentPropsWithRef<'button'>, ButtonVariantProps {
  /** Shows a spinner in place of the content without changing the size, and blocks clicks. */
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
      className={cn(classes, loading && 'relative')}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {/* The content stays in place (and in the accessible name) while loading, so the size never changes. */}
      <span className={cn('inline-flex min-w-0 items-center justify-center gap-6', loading && 'opacity-0')}>
        {icon}
        {children}
        {trailingIcon}
      </span>
      {loading ? (
        <span className="absolute inset-0 flex items-center justify-center">
          <Spinner />
        </span>
      ) : null}
    </button>
  );
}
