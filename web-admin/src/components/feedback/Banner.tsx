import { CircleAlert, CircleCheck, Info, TriangleAlert } from 'lucide-react';
import { type ReactNode } from 'react';
import { cn } from '@/lib/cn';

export type BannerTone = 'info' | 'warning' | 'danger' | 'success';

const tones: Record<BannerTone, { box: string; icon: string; Icon: typeof Info }> = {
  info: { box: 'border-admin-accent-border bg-accent-subtle', icon: 'text-admin-accent-strong', Icon: Info },
  warning: {
    box: 'border-status-warning/40 bg-status-warning-subtle',
    icon: 'text-status-warning-text',
    Icon: TriangleAlert,
  },
  danger: {
    box: 'border-status-danger/30 bg-status-danger-subtle',
    icon: 'text-status-danger-text',
    Icon: CircleAlert,
  },
  success: {
    box: 'border-status-success/30 bg-status-success-subtle',
    icon: 'text-status-success-text',
    Icon: CircleCheck,
  },
};

export interface BannerProps {
  tone: BannerTone;
  title: ReactNode;
  children?: ReactNode;
  /** Buttons or links on the right ("Status page", "Send reminder"). */
  actions?: ReactNode;
  className?: string;
}

/**
 * A banner stays until its cause is gone (Toasts and banners board): tinted card, 16 px icon, bold title and
 * one line of detail. Danger and warning banners are announced to screen readers.
 */
export function Banner({ tone, title, children, actions, className }: BannerProps) {
  const { box, icon, Icon } = tones[tone];
  return (
    <div
      role={tone === 'danger' || tone === 'warning' ? 'alert' : 'status'}
      className={cn('flex items-start gap-10 rounded-card border px-12 py-10', box, className)}
    >
      <Icon aria-hidden className={cn('mt-2 size-16 shrink-0', icon)} strokeWidth={1.75} />
      <div className="min-w-0 flex-1">
        <p className="fga-body-strong text-text-primary">{title}</p>
        {children ? <div className="fga-body-default text-admin-text-secondary">{children}</div> : null}
      </div>
      {actions ? <div className="flex shrink-0 items-center gap-8 self-center">{actions}</div> : null}
    </div>
  );
}
