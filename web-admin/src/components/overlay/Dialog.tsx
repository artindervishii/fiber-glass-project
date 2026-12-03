'use client';

import { X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Dialog as DialogPrimitive } from 'radix-ui';
import { type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Button, type ButtonProps } from '../button/Button';
import { IconButton } from '../button/IconButton';

/*
 * Dialogs are for decisions and destructive actions (Dialog, drawer, menu, tooltip board): 440 wide,
 * radius 10, header with an optional icon tile, body text, and a footer bar on Surface/Subtle.
 */

export type DialogTone = 'neutral' | 'danger' | 'success' | 'warning' | 'accent';

const toneTile: Record<DialogTone, string> = {
  neutral: 'bg-surface-sunken text-admin-text-secondary',
  danger: 'bg-status-danger-subtle text-status-danger-text',
  success: 'bg-status-success-subtle text-status-success-text',
  warning: 'bg-status-warning-subtle text-status-warning-text',
  accent: 'bg-accent-subtle text-admin-accent-strong',
};

export interface DialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  /** Line under the title ("FG-2041 · Crew 4"). */
  subtitle?: ReactNode;
  /** Icon in a 36 px tile left of the title. */
  icon?: ReactNode;
  tone?: DialogTone;
  /** Main text; for forms, put the form in children. */
  children?: ReactNode;
  footer?: ReactNode;
  size?: 'default' | 'wide';
  /** Block closing by Escape or the overlay while an action runs. */
  busy?: boolean;
  className?: string;
}

export function Dialog({
  open,
  onOpenChange,
  title,
  subtitle,
  icon,
  tone = 'neutral',
  children,
  footer,
  size = 'default',
  busy = false,
  className,
}: DialogProps) {
  const t = useTranslations('common.actions');
  return (
    <DialogPrimitive.Root
      open={open}
      onOpenChange={(next) => (busy && !next ? undefined : onOpenChange(next))}
    >
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-40 bg-overlay-scrim motion-safe:animate-fade-in" />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          // React events bubble through portals: a form inside the dialog must not submit a form on the page.
          onSubmit={(event) => event.stopPropagation()}
          className={cn(
            'fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-var(--spacing-48))] w-[calc(100vw-var(--spacing-32))] -translate-x-1/2 -translate-y-1/2 flex-col',
            'overflow-hidden rounded-dialog border border-admin-border-default bg-surface-default shadow-overlay outline-none motion-safe:animate-scale-in',
            size === 'default' ? 'max-w-dialog' : 'max-w-dialog-wide',
            className,
          )}
        >
          <div className="flex items-start gap-12 px-24 pt-20">
            {icon ? (
              <span
                aria-hidden
                className={cn(
                  'flex size-36 shrink-0 items-center justify-center rounded-card [&_svg]:size-18',
                  toneTile[tone],
                )}
              >
                {icon}
              </span>
            ) : null}
            <div className="flex min-w-0 flex-1 flex-col">
              <DialogPrimitive.Title className="fga-heading-dialog text-text-primary">
                {title}
              </DialogPrimitive.Title>
              {subtitle ? <p className="fga-body-default text-admin-text-tertiary">{subtitle}</p> : null}
            </div>
            <DialogPrimitive.Close asChild>
              <IconButton label={t('close')} icon={<X strokeWidth={1.75} />} disabled={busy} noTooltip />
            </DialogPrimitive.Close>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-24 pt-16 pb-20 fga-body-default text-admin-text-secondary">
            {children}
          </div>
          {footer ? (
            <div className="flex flex-wrap items-center justify-end gap-8 border-t border-admin-border-default bg-admin-surface-subtle px-24 py-14">
              {footer}
            </div>
          ) : null}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

export interface ConfirmDialogProps extends Omit<DialogProps, 'footer' | 'busy'> {
  confirmLabel: string;
  onConfirm: () => void;
  /** Shows a spinner on the confirm button and keeps the dialog open. */
  pending?: boolean;
  confirmVariant?: ButtonProps['variant'];
  cancelLabel?: string;
}

/** A decision dialog: Cancel plus one confirm button (danger for destructive actions). */
export function ConfirmDialog({
  confirmLabel,
  onConfirm,
  pending = false,
  confirmVariant = 'primary',
  cancelLabel,
  onOpenChange,
  ...props
}: ConfirmDialogProps) {
  const t = useTranslations('common.actions');
  return (
    <Dialog
      {...props}
      onOpenChange={onOpenChange}
      busy={pending}
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)} disabled={pending}>
            {cancelLabel ?? t('cancel')}
          </Button>
          <Button variant={confirmVariant} onClick={onConfirm} loading={pending}>
            {confirmLabel}
          </Button>
        </>
      }
    />
  );
}
