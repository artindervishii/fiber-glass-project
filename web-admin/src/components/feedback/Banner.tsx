import { CircleAlert, CircleCheck, Info, TriangleAlert, type LucideIcon } from 'lucide-react';
import { type ReactNode } from 'react';
import { cn } from '@/lib/cn';

export type BannerTone = 'info' | 'warning' | 'danger' | 'success';

const tones: Record<BannerTone, { box: string; icon: string; Icon: LucideIcon }> = {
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
  /** Replaces the tone's icon where the board draws another one (a clock for "You were signed out"). */
  icon?: LucideIcon;
  className?: string;
}

/**
 * A banner stays until its cause is gone: a tinted block with a 1 px border, a 16 px icon, a title and one line of
 * detail. Danger and warning banners are announced to screen readers.
 */
export function Banner({ tone, title, children, actions, icon: iconOverride, className }: BannerProps) {
  const { box, icon, Icon: ToneIcon } = tones[tone];
  const Icon = iconOverride ?? ToneIcon;
  return (
    <div
      role={tone === 'danger' || tone === 'warning' ? 'alert' : 'status'}
      className={cn(
        'flex flex-wrap items-start gap-x-12 gap-y-8 rounded-menu border px-16 py-12',
        box,
        className,
      )}
    >
      <Icon aria-hidden className={cn('mt-2 size-16 shrink-0', icon)} strokeWidth={1.75} />
      <div className="min-w-0 flex-1 basis-0">
        <p className="fga-body-strong text-text-primary">{title}</p>
        {children ? <div className="fga-body-default text-admin-text-secondary">{children}</div> : null}
      </div>
      {actions ? <div className="ml-auto flex shrink-0 items-center gap-8 self-center">{actions}</div> : null}
    </div>
  );
}
