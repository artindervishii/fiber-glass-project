import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

/** The white card of the sign-in pages: 430 px wide, 32 px inside, 20 px between its parts. */
export function AuthCard({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        'flex w-full max-w-auth-card flex-col gap-20 rounded-dialog border border-admin-border-default bg-surface-default p-24 shadow-card tablet:p-32',
        className,
      )}
    >
      {children}
    </div>
  );
}

const tileTones = {
  accent: 'bg-accent-subtle text-admin-accent-strong',
  warning: 'bg-status-warning-subtle text-status-warning-text',
  success: 'bg-status-success-subtle text-status-success-text',
} as const;

/** Optional 36 px icon tile, the page title (the only h1) and one line below it. */
export function AuthHeading({
  title,
  subtitle,
  icon,
  tone = 'accent',
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  icon?: ReactNode;
  tone?: keyof typeof tileTones;
}) {
  return (
    <>
      {icon ? (
        <span
          aria-hidden
          className={cn(
            'flex size-36 items-center justify-center rounded-card [&_svg]:size-18',
            tileTones[tone],
          )}
        >
          {icon}
        </span>
      ) : null}
      <div className="flex flex-col gap-2">
        <h1 className="fga-display-kpi text-text-primary">{title}</h1>
        {subtitle ? <p className="fga-body-default text-admin-text-tertiary">{subtitle}</p> : null}
      </div>
    </>
  );
}

/** "🔒 Accounts are created by your administrator." under the sign-in button. */
export function AuthNote({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <p className="flex items-center justify-center gap-6 text-center fga-caption text-admin-text-tertiary [&_svg]:size-14 [&_svg]:shrink-0">
      {icon}
      {children}
    </p>
  );
}

/** A link-styled action in the card's bottom row ("Use a recovery code", "Back to sign in"). */
export const authLinkClasses =
  'rounded-cell fga-body-default font-medium text-text-accent underline-offset-2 outline-none hover:underline focus-visible:shadow-focus-ring disabled:pointer-events-none disabled:opacity-45';
