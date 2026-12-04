'use client';

import { X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Dialog as DialogPrimitive } from 'radix-ui';
import { type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Button, type ButtonProps } from '../button/Button';
import { IconButton } from '../button/IconButton';

/*
 * Dialogs are for decisions, short forms and destructive actions: 420 px wide (600 for forms with two columns),
 * radius 12, a header with the title and Close, a scrolling body, and a footer that stays in view with Cancel and
 * one primary (or, to confirm a removal, one danger) button. Radix traps focus, closes on Escape and returns
 * focus to the trigger.
 */

export type DialogTone = 'neutral' | 'danger' | 'success' | 'warning' | 'accent';

const toneIcon: Record<DialogTone, string> = {
  neutral: 'text-admin-text-tertiary',
  danger: 'text-status-danger-text',
  success: 'text-status-success-text',
  warning: 'text-status-warning-text',
  accent: 'text-admin-accent-strong',
};

export interface DialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  /** Line under the title ("FG-2041 · Crew 4"). */
  subtitle?: ReactNode;
  /** A 16 px icon before the title, in the tone's colour (no tile). */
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
          <div className="flex items-start gap-8 pt-16 pr-16 pl-24">
            {icon ? (
              <span
                aria-hidden
                className={cn('flex h-32 shrink-0 items-center [&_svg]:size-16', toneIcon[tone])}
              >
                {icon}
              </span>
            ) : null}
            <div className="flex min-w-0 flex-1 flex-col pt-4">
              <DialogPrimitive.Title className="fga-heading-dialog text-text-primary">
                {title}
              </DialogPrimitive.Title>
              {subtitle ? <p className="fga-body-default text-admin-text-tertiary">{subtitle}</p> : null}
            </div>
            <DialogPrimitive.Close asChild>
              <IconButton label={t('close')} icon={<X strokeWidth={1.75} />} disabled={busy} noTooltip />
            </DialogPrimitive.Close>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-24 pt-12 pb-24 fga-body-default text-admin-text-secondary">
            {children}
          </div>
          {footer ? (
            <div className="flex shrink-0 flex-wrap items-center justify-end gap-8 border-t border-admin-border-default bg-admin-surface-subtle px-24 py-12">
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

/** A decision dialog: Cancel plus one confirm button (`confirmVariant="danger"` to confirm a removal). */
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
          <Button onClick={() => onOpenChange(false)} disabled={pending}>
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
