'use client';

import { useTranslations } from 'next-intl';
import { useCallback, useMemo, useSyncExternalStore } from 'react';
import { ChoiceFilter } from '@/features/employees/ChoiceFilter';
import { SITE_REPORT_STATUSES, type SiteReportStatus, useJobSiteOptions, useProjectOptions } from './api';

/** A filter chip with the projects the account may see. */
export function ProjectFilter({
  value,
  onChange,
}: {
  value: string | undefined;
  onChange: (projectId: string | undefined) => void;
}) {
  const t = useTranslations('siteReports.filters');
  const projects = useProjectOptions();
  const options = useMemo(
    () =>
      (projects.data?.items ?? []).map((project) => ({
        value: project.id,
        label: project.name,
        hint: project.code,
      })),
    [projects.data],
  );
  return (
    <ChoiceFilter
      label={t('project')}
      value={value}
      options={options}
      onChange={onChange}
      loading={projects.isPending}
      failed={projects.isError}
    />
  );
}

/** A filter chip with the job sites of the chosen project, or of every project with the project as a hint. */
export function JobSiteFilter({
  projectId,
  value,
  onChange,
}: {
  projectId: string | undefined;
  value: string | undefined;
  onChange: (jobSiteId: string | undefined) => void;
}) {
  const t = useTranslations('siteReports.filters');
  const sites = useJobSiteOptions(projectId);
  const options = useMemo(
    () =>
      (sites.data?.items ?? []).map((site) => ({
        value: site.id,
        label: site.name,
        hint: projectId ? undefined : site.project.name,
      })),
    [projectId, sites.data],
  );
  return (
    <ChoiceFilter
      label={t('jobSite')}
      value={value}
      options={options}
      onChange={onChange}
      loading={sites.isPending}
      failed={sites.isError}
    />
  );
}

export function StatusFilter({
  value,
  onChange,
}: {
  value: SiteReportStatus | undefined;
  onChange: (status: SiteReportStatus | undefined) => void;
}) {
  const t = useTranslations('siteReports');
  const options = useMemo(
    () => SITE_REPORT_STATUSES.map((status) => ({ value: status, label: t(`status.${status}`) })),
    [t],
  );
  return (
    <ChoiceFilter
      label={t('filters.status')}
      value={value}
      options={options}
      onChange={(next) => onChange(SITE_REPORT_STATUSES.find((status) => status === next))}
    />
  );
}

/** Whether the window is at least `px` wide; the server render assumes it is. */
export function useWindowAtLeast(px: number): boolean {
  const query = `(min-width: ${px}px)`;
  const subscribe = useCallback(
    (onChange: () => void) => {
      const list = window.matchMedia(query);
      list.addEventListener('change', onChange);
      return () => list.removeEventListener('change', onChange);
    },
    [query],
  );
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => true,
  );
}
