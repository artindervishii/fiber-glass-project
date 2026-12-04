import { type ReactNode } from 'react';
import { ConnectionBanner } from '@/components/feedback/ConnectionBanner';
import { cn } from '@/lib/cn';
import { Breadcrumbs, type Crumb } from './Breadcrumbs';

export interface PageHeaderProps {
  title: ReactNode;
  /** One short line under the title ("48 active · 2 invited · 5 inactive"). */
  description?: ReactNode;
  /** Buttons on the right, `size="large"`; at most one primary. */
  actions?: ReactNode;
  /** A status or meta next to the title (on a record page). */
  titleExtra?: ReactNode;
  /**
   * The trail above the title on a page below a list ("Employees › Arben Krasniqi"), ending with this page.
   * Top-level pages have none: the sidebar already shows where they are.
   */
  breadcrumbs?: readonly Crumb[];
  className?: string;
}

/**
 * Title row at the top of every page: optional breadcrumbs, FGA/Heading/Page title, a quiet description and the
 * page actions on the right (they wrap under the title on narrow screens). The "Connection problem" banner
 * appears right under it while the backend cannot be reached.
 */
export function PageHeader({
  title,
  description,
  actions,
  titleExtra,
  breadcrumbs,
  className,
}: PageHeaderProps) {
  return (
    <>
      <header className={cn('flex flex-col gap-8', className)}>
        {breadcrumbs && breadcrumbs.length > 0 ? <Breadcrumbs crumbs={breadcrumbs} /> : null}
        <div className="flex flex-wrap items-start justify-between gap-x-24 gap-y-12">
          <div className="flex min-w-0 flex-col gap-2">
            <div className="flex min-w-0 flex-wrap items-center gap-8">
              <h1 className="min-w-0 fga-heading-page text-text-primary">{title}</h1>
              {titleExtra}
            </div>
            {description ? <p className="fga-body-default text-admin-text-tertiary">{description}</p> : null}
          </div>
          {actions ? <div className="flex flex-wrap items-center gap-8">{actions}</div> : null}
        </div>
      </header>
      <ConnectionBanner />
    </>
  );
}

export interface PageBodyProps {
  children: ReactNode;
  /** `readable` keeps forms and settings to a comfortable 960 px; `full` lets wide tables use up to 1600 px. */
  width?: 'full' | 'readable';
  className?: string;
}

/** The page under the top bar: 24 px padding (16 on phones), 24 px under the header, centred up to its width. */
export function PageBody({ children, width = 'full', className }: PageBodyProps) {
  return (
    <div
      className={cn(
        'mx-auto flex w-full min-w-0 flex-col gap-16 p-16 tablet:gap-24 tablet:px-page-padding-sides tablet:pt-page-padding-top tablet:pb-40',
        width === 'readable' ? 'max-w-readable' : 'max-w-content',
        className,
      )}
    >
      {children}
    </div>
  );
}
