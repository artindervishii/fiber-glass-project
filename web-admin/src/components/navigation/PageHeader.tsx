import { type ReactNode } from 'react';
import { ConnectionBanner } from '@/components/feedback/ConnectionBanner';
import { cn } from '@/lib/cn';

export interface PageHeaderProps {
  title: ReactNode;
  /** Summary line under the title ("48 active · 2 invited · 5 inactive"). */
  description?: ReactNode;
  /** Buttons on the right; one primary action per view. */
  actions?: ReactNode;
  /** Badge or meta next to the title (a status on a record page). */
  titleExtra?: ReactNode;
  className?: string;
}

/**
 * Title row at the top of every page: FGA/Heading/Page, a tertiary summary line and the page actions. The
 * "Connection problem" banner appears right under it while the backend cannot be reached, as drawn.
 */
export function PageHeader({ title, description, actions, titleExtra, className }: PageHeaderProps) {
  return (
    <>
      <header className={cn('flex flex-wrap items-start justify-between gap-12', className)}>
        <div className="flex min-w-0 flex-col gap-2">
          <div className="flex min-w-0 flex-wrap items-center gap-8">
            <h1 className="min-w-0 fga-heading-page text-text-primary">{title}</h1>
            {titleExtra}
          </div>
          {description ? <p className="fga-body-default text-admin-text-tertiary">{description}</p> : null}
        </div>
        {actions ? <div className="flex flex-wrap items-center gap-8">{actions}</div> : null}
      </header>
      <ConnectionBanner />
    </>
  );
}

/** The page body under the top bar: drawn padding 16 on phones, 20/24 on tablets and 24/32/40 on desktops. */
export function PageBody({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        'flex flex-col gap-12 p-16 tablet:gap-20 tablet:px-24 tablet:py-20',
        'desktop:px-page-padding-sides desktop:pt-page-padding-top desktop:pb-40',
        className,
      )}
    >
      {children}
    </div>
  );
}
