'use client';

import { useTranslations } from 'next-intl';
import { type ReactNode } from 'react';
import { Card } from '@/components/data/Card';
import { Skeleton } from '@/components/feedback/Skeleton';
import { ErrorState } from '@/components/feedback/States';
import { type CompanySettings, useCompanySettings } from './api';

/** Grey rows in the shape of a settings card while it loads. */
export function SettingsCardSkeleton({ rows = 3 }: { rows?: number }) {
  const t = useTranslations('common');
  return (
    <Card title={<Skeleton className="h-16 w-120" />} flush aria-label={t('loading')}>
      <div className="flex flex-col divide-y divide-admin-border-default">
        {Array.from({ length: rows }, (_, index) => (
          <div key={index} className="flex items-center justify-between gap-24 px-16 py-14">
            <div className="flex flex-1 flex-col gap-6">
              <Skeleton className="h-14 w-1/3" />
              <Skeleton className="h-12 w-1/2" />
            </div>
            <Skeleton className="h-control-form w-setting-number" />
          </div>
        ))}
      </div>
    </Card>
  );
}

/** Loads the company settings once for a section and shows its loading and failed states. */
export function CompanySettingsLoader({
  header,
  children,
  cards = 2,
}: {
  /** The section's title, shown while the settings load or after they failed. */
  header: ReactNode;
  children: (settings: CompanySettings) => ReactNode;
  cards?: number;
}) {
  const t = useTranslations('settings');
  const query = useCompanySettings();
  if (query.isPending) {
    return (
      <div className="flex flex-col gap-16">
        {header}
        {Array.from({ length: cards }, (_, index) => (
          <SettingsCardSkeleton key={index} />
        ))}
      </div>
    );
  }
  if (query.isError) {
    return (
      <div className="flex flex-col gap-16">
        {header}
        <Card>
          <ErrorState
            error={query.error}
            title={t('loadFailed')}
            onRetry={() => void query.refetch()}
            retrying={query.isFetching}
          />
        </Card>
      </div>
    );
  }
  return <>{children(query.data)}</>;
}
