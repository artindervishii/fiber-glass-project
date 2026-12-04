'use client';

import { ChevronRight } from 'lucide-react';
import Link from 'next/link';
import type { Route } from 'next';
import { useTranslations } from 'next-intl';
import { Fragment } from 'react';
import { cn } from '@/lib/cn';

export interface Crumb {
  label: string;
  href?: Route;
}

/** At most three levels are drawn; longer trails keep the first and the last two. */
export function visibleCrumbs(crumbs: readonly Crumb[]): Crumb[] {
  return crumbs.length <= 3 ? [...crumbs] : [crumbs[0]!, ...crumbs.slice(-2)];
}

/** Breadcrumbs above a page title: tertiary links, small chevrons, and the current page in FGA/Body/Strong. */
export function Breadcrumbs({ crumbs, className }: { crumbs: readonly Crumb[]; className?: string }) {
  const t = useTranslations('shell');
  const shown = visibleCrumbs(crumbs);
  return (
    <nav aria-label={t('breadcrumbs')} className={cn('min-w-0', className)}>
      <ol className="flex min-w-0 items-center gap-6">
        {shown.map((crumb, index) => {
          const last = index === shown.length - 1;
          return (
            <Fragment key={`${crumb.label}-${index}`}>
              {index > 0 ? (
                <li aria-hidden className="flex shrink-0 text-text-disabled max-tablet:hidden">
                  <ChevronRight className="size-12" strokeWidth={2} />
                </li>
              ) : null}
              <li className={cn('min-w-0 truncate', last ? 'shrink' : 'shrink-0 max-tablet:hidden')}>
                {last ? (
                  <span aria-current="page" className="fga-body-strong text-text-primary">
                    {crumb.label}
                  </span>
                ) : crumb.href ? (
                  <Link
                    href={crumb.href}
                    className="rounded-cell fga-body-default text-admin-text-tertiary outline-none hover:text-text-primary hover:underline focus-visible:shadow-focus-ring"
                  >
                    {crumb.label}
                  </Link>
                ) : (
                  <span className="fga-body-default text-admin-text-tertiary">{crumb.label}</span>
                )}
              </li>
            </Fragment>
          );
        })}
      </ol>
    </nav>
  );
}
