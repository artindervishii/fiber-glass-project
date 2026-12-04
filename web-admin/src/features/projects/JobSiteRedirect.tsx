'use client';

import type { Route } from 'next';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect } from 'react';
import { ErrorState } from '@/components/feedback/States';
import { PageBody } from '@/components/navigation/PageHeader';
import { RecordNotFound, RecordSkeleton } from '@/features/reports/parts';
import { PermissionDenied } from '@/features/shell';
import { ApiError } from '@/lib/api/errors';
import { recordRoutes } from '@/lib/routes/records';
import { useMayReadProjects } from './access';
import { useJobSite } from './api';

/** A link to a job site (search, alerts, audit) opens its project with that site selected. */
export function JobSiteRedirect({ id }: { id: string }) {
  const t = useTranslations('projects');
  const tNav = useTranslations('shell.nav');
  if (!useMayReadProjects()) {
    return (
      <PageBody>
        <PermissionDenied area={tNav('projects')}>{t('denied')}</PermissionDenied>
      </PageBody>
    );
  }
  return <Redirect id={id} />;
}

function Redirect({ id }: { id: string }) {
  const t = useTranslations('projects');
  const tNav = useTranslations('shell.nav');
  const router = useRouter();
  const query = useJobSite(id);
  const projectId = query.data?.project.id;

  useEffect(() => {
    if (projectId) {
      router.replace(`${recordRoutes.project(projectId)}?site=${encodeURIComponent(id)}` as Route);
    }
  }, [id, projectId, router]);

  if (query.isError) {
    if (query.error instanceof ApiError && query.error.code === 'NOT_FOUND') {
      return (
        <RecordNotFound
          title={t('sites.notFoundTitle')}
          body={t('sites.notFoundBody')}
          backHref={'/projects' as Route}
          backLabel={t('detail.backToList')}
        />
      );
    }
    if (query.error instanceof ApiError && query.error.status === 403) {
      return (
        <PageBody>
          <PermissionDenied area={tNav('projects')}>{t('denied')}</PermissionDenied>
        </PageBody>
      );
    }
    return (
      <PageBody>
        <ErrorState
          error={query.error}
          title={t('sites.errorTitle')}
          onRetry={() => void query.refetch()}
          retrying={query.isRefetching}
        />
      </PageBody>
    );
  }
  return <RecordSkeleton label={t('sites.opening')} />;
}
